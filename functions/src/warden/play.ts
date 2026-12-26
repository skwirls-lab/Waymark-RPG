import {
  RulesError,
  limitsOf,
  publicFight,
  randomRng,
  type Character,
  type Fight,
  type Rng,
} from '@waymark/rules';
import { Timestamp, type Firestore } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
import { isSheet } from '../campaigns';
import {
  Refused,
  asFightCreature,
  runTurn,
  type CardInfo,
  type Event,
  type Pending,
  type Session,
  type SheetChange,
  type TurnInput,
  type WardenModel,
} from './engine';

/**
 * Connects the AI Warden's engine to a campaign. It loads the session from
 * the database, hands it to the engine, and stores what the engine says
 * happened. It writes nothing of its own invention: every write below comes
 * from the engine's returned session or one of its events.
 */

export type WardenModelCall = WardenModel;

/** Turns a month on the AI Warden plan: about twenty hours of play. */
export const WARDEN_TURNS_PER_MONTH = 1000;
const OFF = 'The in-app Warden is not switched on yet.';
/** Longer than the function may run (two minutes), so a slow turn never loses its place. */
const BUSY_MS = 130_000;
/** How much of a long campaign the model is shown each turn. */
const RECENT_LINES = 100;
const MOST_BEATS = 30;
const MOST_CARDS = 40;

const clip = (value: unknown, max: number): string =>
  typeof value === 'string' ? value.trim().slice(0, max) : '';

interface Loaded {
  session: Session;
  /** Where each character's sheet is stored. */
  paths: Record<string, string>;
}

async function load(db: Firestore, campaignId: string): Promise<Loaded> {
  const campaign = db.doc(`campaigns/${campaignId}`);
  const [brief, owned, run, cards, notes, recent, milestones, sittings, scene, fight, creatures] =
    await Promise.all([
      campaign.collection('shared').doc('brief').get(),
      db.collection('characters').where('campaignId', '==', campaignId).get(),
      campaign.collection('characters').get(),
      campaign.collection('cards').get(),
      campaign.collection('cardNotes').get(),
      campaign.collection('beats').orderBy('at', 'desc').limit(RECENT_LINES).get(),
      campaign.collection('beats').where('milestone', '==', true).get(),
      campaign.collection('sessions').orderBy('number', 'desc').limit(5).get(),
      campaign.collection('private').doc('scene').get(),
      campaign.collection('private').doc('fight').get(),
      campaign.collection('private').doc('creatures').get(),
    ]);
  const party: Record<string, Character> = {};
  const paths: Record<string, string> = {};
  for (const c of [...owned.docs, ...run.docs]) {
    if (!isSheet(c.get('sheet'))) continue;
    party[c.id] = c.get('sheet') as Character;
    paths[c.id] = c.ref.path;
  }
  const secret = Object.fromEntries(notes.docs.map((n) => [n.id, clip(n.get('text'), 400)]));
  const sessions = (brief.get('sessions') ?? []) as { mission?: string; stakes?: string }[];
  const latest = sessions.at(-1);
  // The model's long memory: summaries of earlier sessions, every milestone, and
  // the latest story beats. Talk, rolls and sheet changes are left out, because
  // the last things said are sent separately and would crowd the story out.
  const beats = new Map(
    [...milestones.docs, ...recent.docs.filter((b) => !b.get('kind'))].map((b) => [b.id, b]),
  );
  const told = [...beats.values()]
    .sort((a, b) => a.get('at').toMillis() - b.get('at').toMillis())
    .slice(-MOST_BEATS)
    .map((b) => clip(b.get('text'), 300));
  const summaries = [...sittings.docs]
    .reverse()
    .filter((s) => s.get('summary'))
    .map((s) => `Session ${s.get('number')}: ${clip(s.get('summary'), 700)}`);
  const pending = (scene.get('pending') as Pending | null | undefined) ?? null;
  return {
    paths,
    session: {
      brief: {
        setting: clip(brief.get('setting'), 1500),
        mission: clip([latest?.mission, latest?.stakes].filter(Boolean).join(' '), 600),
      },
      party,
      cards: [...cards.docs]
        .sort((a, b) => Number(b.get('updatedAt') ?? 0) - Number(a.get('updatedAt') ?? 0))
        .slice(0, MOST_CARDS)
        .map((c): CardInfo => ({
          id: c.id,
          kind: String(c.get('kind')),
          name: clip(c.get('name'), 80),
          text: clip(c.get('text'), 300),
          notes: secret[c.id] ?? '',
          status: c.get('status'),
        })),
      beats: [...summaries, ...told],
      scene: {
        summary: clip(scene.get('summary'), 600),
        dangers: Array.isArray(scene.get('dangers')) ? scene.get('dangers') : [],
      },
      fight: (fight.get('fight') as Fight | null | undefined) ?? null,
      creatures: ((creatures.get('list') ?? []) as Parameters<typeof asFightCreature>[0][]).map(
        asFightCreature,
      ),
      exchanges: Array.isArray(scene.get('exchanges')) ? scene.get('exchanges') : [],
      // A roll owed by a character who has since left would block the story for good.
      pending: pending && party[pending.characterId] ? pending : null,
      queued: Array.isArray(scene.get('queued')) ? scene.get('queued') : [],
      acted: Array.isArray(scene.get('acted')) ? scene.get('acted') : [],
    },
  };
}

/** Stores a finished turn: the changed sheets, the fight, the scene, and each event. */
async function store(
  db: Firestore,
  campaignId: string,
  before: Loaded,
  after: Session,
  events: Event[],
  changes: SheetChange[],
  said: { who: string; uid: string; text: string } | null,
  now: number,
  sessionId: string,
): Promise<void> {
  const campaign = db.doc(`campaigns/${campaignId}`);
  // The sheets as they are now, not as they were when the model began to think:
  // a player may have used their sheet meanwhile, or left the campaign. Each
  // change is made again on the latest copy, so nobody's change is lost.
  const touched = [...new Set(changes.map((c) => c.characterId))];
  await db.runTransaction(async (batch) => {
    const latest = await Promise.all(touched.map((id) => batch.get(db.doc(before.paths[id]!))));
    const revealed = events.flatMap((e) => (e.kind === 'reveal-card' ? [e.cardId] : []));
    const cardsNow = await Promise.all(
      revealed.map((id) => batch.get(campaign.collection('cards').doc(id))),
    );
    let order = 0;
    /**
     * Each line of the turn is kept twice: in `turns`, which the play screen
     * reads, and on the campaign's timeline, which is the record of everything.
     * Lines of one turn are a millisecond apart, so they keep their order.
     */
    const turn = (data: { kind: string; who: string; text: string; uid?: string }) => {
      const n = order++;
      batch.set(campaign.collection('turns').doc(), { at: now, order: n, ...data });
      batch.set(campaign.collection('beats').doc(), {
        at: Timestamp.fromMillis(now + n),
        text: (data.kind === 'player' ? `${data.who}: ${data.text}` : data.text).slice(0, 2000),
        milestone: false,
        private: false,
        cardId: null,
        byUid: data.uid ?? 'ai-warden',
        kind: data.kind === 'player' ? 'said' : data.kind,
        sessionId,
      });
    };

    touched.forEach((id, i) => {
      const doc = latest[i]!;
      if (!doc.exists || !isSheet(doc.get('sheet'))) return;
      const was = doc.get('sheet') as Character;
      let sheet = was;
      for (const change of changes.filter((c) => c.characterId === id)) {
        try {
          sheet = change.apply(sheet);
        } catch (problem) {
          // For example, an item to be taken that the player has just put down.
          if (!(problem instanceof RulesError)) throw problem;
        }
      }
      batch.update(doc.ref, {
        sheet,
        name: sheet.name,
        undo: { sheet: was, text: 'The Warden changed this.', at: now },
        // Later than the change it was built on, or a player's screen would keep its own copy.
        updatedAt: Math.max(Date.now(), Number(doc.get('updatedAt') ?? 0) + 1),
      });
    });
    batch.set(campaign.collection('private').doc('fight'), { fight: after.fight });
    batch.set(campaign.collection('shared').doc('fight'), { fight: publicFight(after.fight) });
    batch.set(campaign.collection('private').doc('scene'), {
      summary: after.scene.summary,
      dangers: after.scene.dangers,
      exchanges: after.exchanges,
      pending: after.pending,
      queued: after.queued ?? [],
      acted: after.acted ?? [],
      busyUntil: 0,
    });
    if (said) turn({ kind: 'player', who: said.who, uid: said.uid, text: said.text });

    let suggestions: string[] = [];
    for (const event of events) {
      switch (event.kind) {
        case 'narration':
          suggestions = event.suggestions;
          turn({ kind: 'narration', who: 'The Warden', text: event.text });
          break;
        case 'result':
          turn({ kind: 'result', who: 'The rules', text: event.text });
          break;
        case 'beat':
          batch.set(campaign.collection('beats').doc(), {
            at: Timestamp.fromMillis(now + order++),
            text: event.text,
            milestone: event.milestone,
            private: false,
            cardId: null,
            byUid: 'ai-warden',
            sessionId,
          });
          break;
        case 'reveal-card':
          if (cardsNow.some((c) => c.id === event.cardId && c.exists)) {
            batch.update(campaign.collection('cards').doc(event.cardId), {
              status: 'met',
              updatedAt: now,
            });
          }
          break;
        case 'propose-card':
          // Proposed cards start hidden, for the campaign's owner to look over.
          batch.set(campaign.collection('cards').doc(), {
            kind: event.card.kind,
            name: event.card.name,
            text: event.card.text,
            status: 'planned',
            createdAt: now,
            updatedAt: now,
          });
          break;
        case 'ask-roll':
          break;
      }
    }
    // What every player needs to see to take their turn.
    batch.set(campaign.collection('shared').doc('play'), {
      pending: after.pending,
      suggestions,
      updatedAt: now,
    });
  });
}

/** Lets the next turn in after one that failed, and gives the turn back to the owner. */
async function abandon(
  db: Firestore,
  campaignId: string,
  ownerUid: string,
  now: Date,
): Promise<void> {
  await db.doc(`campaigns/${campaignId}/private/scene`).set({ busyUntil: 0 }, { merge: true });
  const usage = db.doc(`usage/${ownerUid}`);
  await db.runTransaction(async (tx) => {
    const record = await tx.get(usage);
    if (record.get('wardenMonth') === now.toISOString().slice(0, 7)) {
      tx.update(usage, { warden: Math.max(0, Number(record.get('warden') ?? 0) - 1) });
    }
  });
}

/** One request at a time for each campaign, and a count against the owner's month. */
async function begin(
  db: Firestore,
  campaignId: string,
  ownerUid: string,
  now: Date,
): Promise<void> {
  const scene = db.doc(`campaigns/${campaignId}/private/scene`);
  const usage = db.doc(`usage/${ownerUid}`);
  const month = now.toISOString().slice(0, 7);
  await db.runTransaction(async (tx) => {
    const [state, record, entitlement] = await Promise.all([
      tx.get(scene),
      tx.get(usage),
      tx.get(db.doc(`entitlements/${ownerUid}`)),
    ]);
    if (!limitsOf(entitlement.data()).aiWarden) {
      throw new HttpsError(
        'failed-precondition',
        "This campaign's host needs the In-app Warden plan.",
      );
    }
    if (Number(state.get('busyUntil') ?? 0) > now.getTime()) {
      throw new HttpsError(
        'aborted',
        'The Warden is answering someone else. Try again in a moment.',
      );
    }
    const used = record.get('wardenMonth') === month ? Number(record.get('warden') ?? 0) : 0;
    if (used >= WARDEN_TURNS_PER_MONTH) {
      throw new HttpsError(
        'resource-exhausted',
        "This month's play time with the in-app Warden is used up. It renews on the 1st.",
      );
    }
    tx.set(scene, { busyUntil: now.getTime() + BUSY_MS }, { merge: true });
    tx.set(usage, { wardenMonth: month, warden: used + 1 }, { merge: true });
  });
}

export async function wardenTurn(
  db: Firestore,
  uid: string,
  input: { campaignId?: unknown; text?: unknown; roll?: unknown; open?: unknown },
  model: WardenModel | null,
  now: Date = new Date(),
  rng: Rng = randomRng,
): Promise<{ ok: true }> {
  const campaignId = clip(input.campaignId, 200);
  if (!campaignId || campaignId.includes('/'))
    throw new HttpsError('invalid-argument', 'Choose a campaign first.');
  const [campaign, member] = await Promise.all([
    db.doc(`campaigns/${campaignId}`).get(),
    db.doc(`campaigns/${campaignId}/members/${uid}`).get(),
  ]);
  if (!campaign.exists || !member.exists)
    throw new HttpsError('permission-denied', 'You are not in that campaign.');
  if (campaign.get('aiWarden') !== true)
    throw new HttpsError('failed-precondition', 'This campaign is not run by the in-app Warden.');
  if (!model) throw new HttpsError('failed-precondition', OFF);
  // The story moves only during a session, which the campaign's owner starts.
  const playing = await db.doc(`campaigns/${campaignId}/shared/session`).get();
  const sessionId = playing.get('activeId') as string | null | undefined;
  if (!sessionId) {
    throw new HttpsError(
      'failed-precondition',
      "No session is being played. The campaign's host starts one.",
    );
  }

  const ownerUid = String(campaign.get('wardenUid'));
  const isOwner = ownerUid === uid;
  const who = clip(member.get('displayName'), 40) || 'A player';
  const text = clip(input.text, 500);
  if (input.roll === undefined && input.open !== true && !text)
    throw new HttpsError('invalid-argument', 'Say what your character does.');

  // The turn is taken before anything is read. Reading first would let two
  // players start from the same moment, and the second overwrite the first.
  await begin(db, campaignId, ownerUid, now);
  try {
    const loaded = await load(db, campaignId);
    const mine = Object.keys(loaded.session.party).filter((id) => id.startsWith(`${uid}_`));
    let turnInput: TurnInput;
    let said: { who: string; uid: string; text: string } | null = null;
    if (input.roll !== undefined) {
      const pending = loaded.session.pending;
      if (!pending) throw new HttpsError('failed-precondition', 'No roll is being waited for.');
      // A player rolls for their own character. The owner may roll for a character with no player.
      if (!mine.includes(pending.characterId) && !isOwner) {
        throw new HttpsError('permission-denied', 'That roll belongs to another player.');
      }
      turnInput = { type: 'roll', value: Number(input.roll) };
    } else if (input.open === true) {
      // The scene is opened once a session. After that the players speak first.
      const begun = await db
        .collection(`campaigns/${campaignId}/beats`)
        .where('sessionId', '==', sessionId)
        .where('kind', '==', 'narration')
        .limit(1)
        .get();
      if (!begun.empty) throw new HttpsError('failed-precondition', 'The story has already begun.');
      turnInput = { type: 'open' };
    } else {
      const character = mine[0] ? loaded.session.party[mine[0]]!.name : who;
      said = { who: character, uid, text };
      turnInput = { type: 'say', characterId: mine[0] ?? null, who: character, text };
    }
    const result = await runTurn(loaded.session, turnInput, model, rng);
    await store(
      db,
      campaignId,
      loaded,
      result.session,
      result.events,
      result.changes,
      said,
      now.getTime(),
      sessionId,
    );
  } catch (problem) {
    await abandon(db, campaignId, ownerUid, now);
    if (problem instanceof Refused) throw new HttpsError('failed-precondition', problem.message);
    throw problem;
  }
  return { ok: true };
}

/** The campaign's owner hands the campaign to the AI Warden, or takes it back. */
export async function setAiWarden(
  db: Firestore,
  uid: string,
  input: { campaignId?: unknown; on?: unknown },
): Promise<{ aiWarden: boolean }> {
  const campaignId = clip(input.campaignId, 200);
  if (!campaignId || campaignId.includes('/'))
    throw new HttpsError('invalid-argument', 'Choose a campaign first.');
  const campaign = db.doc(`campaigns/${campaignId}`);
  const doc = await campaign.get();
  if (!doc.exists || doc.get('wardenUid') !== uid) {
    throw new HttpsError('permission-denied', "Only the campaign's owner can do that.");
  }
  const on = input.on === true;
  if (on && !limitsOf((await db.doc(`entitlements/${uid}`).get()).data()).aiWarden) {
    throw new HttpsError('failed-precondition', 'The in-app Warden needs the In-app Warden plan.');
  }
  await campaign.update({ aiWarden: on });
  // A session already under way is recorded as run by whoever is now running it.
  const activeId = (await campaign.collection('shared').doc('session').get()).get('activeId');
  if (typeof activeId === 'string' && activeId) {
    const session = campaign.collection('sessions').doc(activeId);
    if ((await session.get()).exists) await session.update({ wardenKind: on ? 'ai' : 'human' });
  }
  return { aiWarden: on };
}

/**
 * A stand-in for the model with fixed behavior, used by the local emulator so
 * the app can be tested end to end without a real model.
 */
export const fixtureWarden: WardenModel = async (messages) => {
  const last = messages.at(-1)!.content;
  const shown = messages[1]!.content;
  const data = JSON.parse(shown.slice(shown.indexOf('{'), shown.lastIndexOf('}') + 1)) as {
    conversation: { who: string; text: string }[];
    party: { id: string; name: string }[];
  };
  const speaker = [...data.conversation].reverse().find((c) => c.who !== 'Warden');
  const said = speaker?.text ?? '';
  // Whoever spoke last is the one who acts.
  const hero = data.party.find((p) => p.name === speaker?.who) ?? data.party[0];
  const reply = (narration: string, tools: object[] = []) => ({
    text: JSON.stringify({
      narration,
      tools,
      suggestions: ['Ask the ferryman a question', 'Look for another way across'],
    }),
    cost: 0,
  });
  if (last.includes('Open the scene')) {
    return reply(
      `Dusk at the gorge. ${hero?.name ?? 'You'} stands where the rope bridge begins, and a ferry lantern swings below.`,
      [
        {
          name: 'update_scene',
          args: { summary: 'At the gorge at dusk, by the rope bridge.', dangers: [] },
        },
      ],
    );
  }
  if (last.includes('RESULTS')) {
    return reply(
      /passed/.test(last)
        ? 'You land on the far side, heart pounding.'
        : 'The Warden describes what follows.',
    );
  }
  if (/jump/i.test(said) && hero) {
    return reply('The gap is wide, and the rock on the far side is slick.', [
      {
        name: 'call_for_save',
        args: {
          character: hero.id,
          attribute: 'dexterity',
          why: 'To clear the gap. Fail, and you fall short.',
        },
      },
    ]);
  }
  if (/wolf/i.test(said)) {
    return reply('A wolf steps out of the reeds, and you have seen it first.', [
      {
        name: 'start_fight',
        args: { enemies: [{ creature: 'Wolf', count: 1 }], surprise: 'party' },
      },
    ]);
  }
  if (/swing|attack/i.test(said) && hero) {
    return reply('You swing.', [
      { name: 'player_attack', args: { character: hero.id, enemy: 'Wolf' } },
    ]);
  }
  const ability = /I use (\w+)/.exec(said)?.[1];
  if (ability && hero) {
    return reply('You reach for the gift.', [
      { name: 'use_ability', args: { character: hero.id, ability } },
    ]);
  }
  return reply(`The ferryman looks up. "${said.slice(0, 60)}?" he repeats, and shrugs.`);
};
