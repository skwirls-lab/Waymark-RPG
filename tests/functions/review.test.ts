// Faults found by the review of December 2026, each with the test that first showed it.
import { createCharacter, sequenceRng, type Character } from '@waymark/rules';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { reserve } from '../../functions/src/ai';
import { createCampaign, joinCampaign, removeMember } from '../../functions/src/campaigns';
import { runTurn, type Session, type WardenModel } from '../../functions/src/warden/engine';
import { setAiWarden, wardenTurn } from '../../functions/src/warden/play';

let db: Firestore;
let cid: string;
let code: string;
const NOW = new Date('2026-11-25T12:00:00Z');
beforeAll(() => {
  if (getApps().length === 0) initializeApp({ projectId: 'demo-waymark' });
  db = getFirestore();
});
const sheet = (name: string, over: Partial<Character> = {}) => ({
  ...createCharacter({
    name,
    background: 'Scout',
    attributes: { str: 9, dex: 13, wil: 11 },
    hp: 4,
    coins: 10,
    items: [],
  }),
  ...over,
});
const reply = (narration: string, tools: object[] = []) =>
  JSON.stringify({ narration, tools, suggestions: ['Look', 'Ask'] });
const scripted = (...replies: string[]): WardenModel => {
  let i = 0;
  return async () => ({ text: replies[Math.min(i++, replies.length - 1)]!, cost: 0 });
};
beforeEach(async () => {
  await fetch(
    'http://127.0.0.1:8080/emulator/v1/projects/demo-waymark/databases/(default)/documents',
    { method: 'DELETE' },
  );
  const made = await createCampaign(db, 'dana', { name: 'C', displayName: 'Dana' });
  cid = made.campaignId;
  code = made.joinCode;
  await joinCampaign(db, 'sam', { code, displayName: 'Sam' });
  await joinCampaign(db, 'jo', { code, displayName: 'Jo' });
  await db.doc('entitlements/dana').set({ plan: 'ai-warden', status: 'active' });
  for (const [u, n] of [
    ['sam', 'Wren'],
    ['jo', 'Ash'],
  ])
    await db
      .doc(`characters/${u}_1`)
      .set({ ownerUid: u, slot: 1, name: n, sheet: sheet(n!), campaignId: cid, updatedAt: 1 });
  await setAiWarden(db, 'dana', { campaignId: cid, on: true });
  await db.doc(`campaigns/${cid}/shared/session`).set({ activeId: 's1' });
  await db.doc(`campaigns/${cid}/private/scene`).set({ summary: 's', dangers: ['x'] });
});
const play = (uid: string, input: object, model: WardenModel, rolls: number[] = [], now = NOW) =>
  wardenTurn(db, uid, { campaignId: cid, ...input }, model, now, sequenceRng(rolls));

describe('AI Warden turns and the people around them', () => {
  it('AI help does not reset the AI Warden month count', async () => {
    await db.doc('usage/dana').set({ wardenMonth: '2026-11', warden: 999 });
    await reserve(db, 'dana', NOW);
    expect((await db.doc('usage/dana').get()).get('warden')).toBe(999);
  });
  it('a sheet change made while the AI thinks is kept', async () => {
    let calls = 0;
    const slow: WardenModel = async () => {
      const s = (await db.doc('characters/jo_1').get()).get('sheet');
      await db.doc('characters/jo_1').update({ sheet: { ...s, coins: 77 } });
      return {
        text: calls++
          ? reply('Go on.')
          : reply('Ow.', [{ name: 'add_fatigue', args: { character: 'Ash' } }]),
      };
    };
    await play('jo', { text: 'go' }, slow);
    const after = (await db.doc('characters/jo_1').get()).get('sheet');
    expect({ coins: after.coins, fatigue: after.fatigue }).toEqual({ coins: 77, fatigue: 1 });
  });
  it('a character that leaves while the AI thinks does not lose the whole turn', async () => {
    let calls = 0;
    const slow: WardenModel = async () => {
      await db.doc('characters/jo_1').delete();
      return {
        text: calls++
          ? reply('Go on.')
          : reply('Ow.', [{ name: 'add_fatigue', args: { character: 'Ash' } }]),
      };
    };
    await play('sam', { text: 'go' }, slow);
    expect((await db.collection(`campaigns/${cid}/turns`).get()).size).toBeGreaterThan(0);
  });
  it('two players speaking at the same moment: every turn that is accepted is remembered', async () => {
    for (let round = 0; round < 5; round++) {
      const at = new Date(NOW.getTime() + round * 1000);
      const say = (uid: string, text: string) =>
        play(uid, { text }, scripted(reply('Noted.')), [], at);
      const settled = await Promise.allSettled([
        say('jo', `I light torch ${round}.`),
        say('sam', `I open door ${round}.`),
      ]);
      const accepted = settled.filter((r) => r.status === 'fulfilled').length;
      expect(accepted).toBeGreaterThan(0);
      const said = (
        (await db.doc(`campaigns/${cid}/private/scene`).get()).get('exchanges') as {
          text: string;
        }[]
      ).filter((e) => e.text.endsWith(` ${round}.`));
      expect(said).toHaveLength(accepted);
    }
  }, 60_000);
  it('a roll owed by a character who has left does not block the story', async () => {
    const pending = {
      kind: 'save',
      characterId: 'gone_1',
      attribute: 'dex',
      sides: 20,
      label: 'l',
    };
    await db.doc(`campaigns/${cid}/private/scene`).set({ pending }, { merge: true });
    await play('sam', { text: 'We go on.' }, scripted(reply('You do.')));
    expect((await db.doc(`campaigns/${cid}/shared/play`).get()).get('pending')).toBeNull();
  });
  it('the scene is opened once a session, however many people press the button', async () => {
    await play('sam', { open: true }, scripted(reply('Dusk.')));
    await expect(play('jo', { open: true }, scripted(reply('Dawn.')))).rejects.toThrow(
      'already begun',
    );
  });
  it('the fight is stored whole for the Warden and without numbers for the players', async () => {
    const start = reply('Wolves!', [
      {
        name: 'start_fight',
        args: { enemies: [{ creature: 'Wolf', count: 1 }], surprise: 'party' },
      },
    ]);
    await play('sam', { text: 'go' }, scripted(start, reply('They circle.')), [5]);
    const seen = (await db.doc(`campaigns/${cid}/shared/fight`).get()).get('fight');
    expect(seen).toMatchObject({ round: 1, turn: 'early' });
    expect(JSON.stringify(seen)).not.toMatch(/hp|armor|str/);
    expect((await db.doc(`campaigns/${cid}/private/fight`).get()).get('fight').round).toBe(1);
  });
  it('summaries of earlier sessions reach the model', async () => {
    await db
      .doc(`campaigns/${cid}/sessions/s0`)
      .set({ number: 1, summary: 'They swore to find the bell.' });
    let seen = '';
    await play('sam', { text: 'hm' }, async (m) => {
      seen = m[1]!.content;
      return { text: reply('Hm.') };
    });
    expect(seen).toContain('Session 1: They swore to find the bell.');
  });
  it('handing over mid-session records the session as run by the AI', async () => {
    await db.doc(`campaigns/${cid}/sessions/s1`).set({ number: 1, wardenKind: 'human' });
    await setAiWarden(db, 'dana', { campaignId: cid, on: true });
    expect((await db.doc(`campaigns/${cid}/sessions/s1`).get()).get('wardenKind')).toBe('ai');
  });
  it('a failed turn does not cost the owner a turn', async () => {
    await expect(
      play('sam', { text: 'x' }, async () => {
        throw new Error('net');
      }),
    ).rejects.toThrow();
    expect((await db.doc('usage/dana').get()).get('warden') ?? 0).toBe(0);
  });
  it('an impossible roll does not cost a turn', async () => {
    await db.doc(`campaigns/${cid}/private/scene`).set(
      {
        pending: { kind: 'save', characterId: 'sam_1', attribute: 'dex', sides: 20, label: 'l' },
      },
      { merge: true },
    );
    await expect(play('sam', { roll: 99 }, scripted(reply('x')))).rejects.toThrow();
    expect((await db.doc('usage/dana').get()).get('warden') ?? 0).toBe(0);
  });
  it('real story beats still reach the model after several turns of talk', async () => {
    await db.collection(`campaigns/${cid}/beats`).add({
      text: 'Marrow betrayed them.',
      milestone: true,
      private: false,
      at: new Date(NOW.getTime() - 1e6),
    });
    for (let i = 0; i < 10; i++)
      await play(
        'sam',
        { text: `talk ${i}` },
        scripted(reply('Mm.')),
        [],
        new Date(NOW.getTime() + i * 1000),
      );
    let seen = '';
    await play(
      'sam',
      { text: 'who betrayed us?' },
      async (m) => {
        seen = m[1]!.content;
        return { text: reply('Hm.') };
      },
      [],
      new Date(NOW.getTime() + 60_000),
    );
    expect(seen).toContain('Marrow betrayed them.');
  });
  it('a removed member cannot walk back in with the same code', async () => {
    await removeMember(db, 'dana', { campaignId: cid, memberUid: 'jo' });
    await expect(joinCampaign(db, 'jo', { code, displayName: 'Jo' })).rejects.toThrow();
    const fresh = (await db.doc(`campaigns/${cid}`).get()).get('joinCode') as string;
    expect(fresh).not.toBe(code);
    await joinCampaign(db, 'ann', { code: fresh, displayName: 'Ann' });
  });
});

const session = (over: Partial<Session> = {}): Session => ({
  brief: { setting: '', mission: '' },
  party: { wren: sheet('Wren') },
  cards: [],
  beats: [],
  scene: { summary: '', dangers: [] },
  fight: null,
  creatures: [],
  exchanges: [],
  pending: null,
  ...over,
});
const say = { type: 'say' as const, characterId: 'wren', who: 'Wren', text: 'go' };
describe('AI Warden: harm, dying and doom', () => {
  it('calling for a save and harming in one reply does not harm before the roll', async () => {
    const m = scripted(
      reply('Crack.', [
        { name: 'call_for_save', args: { character: 'Wren', attribute: 'dex', why: 'fall' } },
        { name: 'deal_damage', args: { character: 'Wren', die: 6, why: 'The fall' } },
      ]),
    );
    const t = await runTurn(session(), say, m, sequenceRng([3]));
    expect(t.session.party.wren!.hp.current).toBe(4);
  });
  it('passing the save does not still allow the harm', async () => {
    const pending = {
      kind: 'save' as const,
      characterId: 'wren',
      attribute: 'dex' as const,
      sides: 20 as const,
      label: '',
    };
    const m = scripted(
      reply('Anyway.', [
        { name: 'deal_damage', args: { character: 'Wren', die: 6, why: 'The fall' } },
      ]),
      reply('ok'),
    );
    const t = await runTurn(session({ pending }), { type: 'roll', value: 2 }, m, sequenceRng([3]));
    expect(t.session.party.wren!.hp.current).toBe(4);
  });
  it('two characters losing Strength in one turn both get their save', async () => {
    const m = scripted(
      reply('Boom.', [
        { name: 'deal_damage', args: { character: 'Wren', die: 12, why: 'fire' } },
        { name: 'deal_damage', args: { character: 'Ash', die: 12, why: 'fire' } },
      ]),
    );
    let t = await runTurn(
      session({
        party: { wren: sheet('Wren'), ash: sheet('Ash') },
        scene: { summary: '', dangers: ['fire'] },
      }),
      say,
      m,
      sequenceRng([8, 8]),
    );
    expect(t.session.pending?.characterId).toBe('wren');
    t = await runTurn(
      t.session,
      { type: 'roll', value: 2 },
      scripted(reply('ok')),
      sequenceRng([]),
    );
    expect(t.session.pending?.characterId).toBe('ash');
  });
  it('a Doomed character who passes gets the 3d6 HP', async () => {
    const s = sheet('Wren', { doomed: true });
    s.hp.current = 0;
    s.attributes.str.current = 5;
    const pending = {
      kind: 'strength-save' as const,
      characterId: 'wren',
      sides: 20 as const,
      label: '',
    };
    const t = await runTurn(
      session({ party: { wren: s }, pending }),
      { type: 'roll', value: 2 },
      scripted(reply('ok')),
      sequenceRng([6, 6, 6]),
    );
    expect(t.session.party.wren!.hp.full).toBe(18);
  });
  it('rest is refused mid-fight', async () => {
    const s = sheet('Wren');
    s.hp.current = 1;
    const m = scripted(
      reply('x', [
        { name: 'start_fight', args: { enemies: [{ creature: 'Wolf', count: 1 }] } },
        { name: 'restore_hp', args: { character: 'Wren' } },
      ]),
      reply('ok'),
    );
    const t = await runTurn(session({ party: { wren: s } }), say, m, sequenceRng([1, 2, 3]));
    expect(t.session.fight).not.toBeNull();
    expect(t.session.party.wren!.hp.current).toBe(1);
  });
  it('a dead character cannot attack', async () => {
    const s = sheet('Wren');
    s.attributes.str.current = 0;
    const m = scripted(
      reply('x', [
        { name: 'start_fight', args: { enemies: [{ creature: 'Wolf', count: 1 }] } },
        { name: 'player_attack', args: { character: 'Wren', enemy: 'Wolf' } },
      ]),
      reply('ok'),
    );
    const t = await runTurn(session({ party: { wren: s } }), say, m, sequenceRng([1, 2, 3]));
    expect(t.session.pending).toBeNull();
  });
});
