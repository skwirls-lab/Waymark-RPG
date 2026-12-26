import {
  publicFight,
  type CustomAbility,
  type CustomAffinity,
  type CustomCreature,
  type CustomGear,
  type CustomOrigin,
  type Fight,
  type PublicFight,
} from '@waymark/rules';
import type { Adventure } from '../pages/adventures';
import { useEffect, useState } from 'react';
import { getDb } from '../firebase';
import { watchCollection, watchDoc, writeBeat, type BeatKind } from './campaigns';

/** The mission for one session or adventure. */
export interface SessionBrief {
  id: string;
  title: string;
  mission: string;
  stakes: string;
  expected: string;
}
/** The setting for the whole campaign, and a brief for each session. */
export interface Brief {
  setting: string;
  sessions: SessionBrief[];
}
export const EMPTY_BRIEF: Brief = { setting: '', sessions: [] };

/** One thing that happened. The timeline is these, in order. */
export interface Beat {
  id: string;
  at: number;
  text: string;
  milestone: boolean;
  /** Only the Warden sees it. */
  private: boolean;
  cardId: string | null;
  byUid: string;
  /** What added it: the fight tracker, a roll, a change to a sheet, or an AI-run turn. None for a story beat. */
  kind?: BeatKind | 'narration' | 'result';
  /** The session it happened in. Missing on beats from before sessions were kept. */
  sessionId?: string;
}

export const CARD_KINDS = [
  'person',
  'place',
  'creature',
  'fight',
  'puzzle',
  'faction',
  'item',
  'thread',
] as const;
export type CardKind = (typeof CARD_KINDS)[number];
export const CARD_KIND_LABEL: Record<CardKind, string> = {
  person: 'Person',
  place: 'Place',
  creature: 'Creature',
  fight: 'Fight',
  puzzle: 'Puzzle or obstacle',
  faction: 'Faction',
  item: 'Item',
  thread: 'Open thread',
};
export const CARD_STATUSES = ['planned', 'met', 'changed', 'gone'] as const;
export type CardStatus = (typeof CARD_STATUSES)[number];
export const CARD_STATUS_LABEL: Record<CardStatus, string> = {
  planned: 'Planned (hidden from players)',
  met: 'Met',
  changed: 'Changed',
  gone: 'Gone',
};
export interface Card {
  id: string;
  kind: CardKind;
  name: string;
  text: string;
  status: CardStatus;
  /** The session brief this card is part of the plan for, if any. */
  sessionId?: string | null;
  createdAt: number;
  updatedAt: number;
}

/** What only the Warden keeps about a card, beyond a private note. */
export interface CardDetails {
  /** For a creature card: which creature's numbers it uses. */
  creatureId?: string | null;
  /** For an item card: which piece of the world's gear it is. */
  gearId?: string | null;
  /** For a fight card: who is in it. */
  enemies?: { creatureId: string; count: number }[];
}

/** A world's own Origins, Affinities, Abilities and gear. */
export type { Combatant, Fight } from '@waymark/rules';

export interface Content {
  origins: CustomOrigin[];
  affinities: CustomAffinity[];
  abilities: CustomAbility[];
  gear: CustomGear[];
}
export const EMPTY_CONTENT: Content = { origins: [], affinities: [], abilities: [], gear: [] };

/** A set of custom content, saved to reuse in other campaigns. */
export interface World {
  id: string;
  name: string;
  content: Content;
  creatures: CustomCreature[];
  updatedAt: number;
}

const newId = () => crypto.randomUUID().slice(0, 12);
export const contentId = () => `x-${newId()}`;

async function tools() {
  const [db, fs] = await Promise.all([getDb(), import('firebase/firestore')]);
  return { db, fs };
}

/** Puts a ready adventure into a campaign: its plan, and its cards, all still hidden from players. */
export async function loadAdventure(
  campaignId: string,
  brief: Brief,
  adventure: Adventure,
): Promise<void> {
  const plan = newId();
  await saveBrief(campaignId, {
    setting: brief.setting,
    sessions: [
      ...brief.sessions,
      {
        id: plan,
        title: adventure.title,
        mission: adventure.mission,
        stakes: adventure.stakes,
        expected: adventure.expected,
      },
    ],
  });
  await Promise.all(
    adventure.cards.map((c) =>
      saveCard(
        campaignId,
        { kind: c.kind, name: c.name, text: c.text, status: 'planned', sessionId: plan },
        c.secret,
        { creatureId: c.creatureId ?? null, enemies: c.enemies ?? [] },
      ),
    ),
  );
}

/** Replaces one of the campaign's single documents. */
async function put(campaignId: string, path: string, value: object): Promise<void> {
  const { db, fs } = await tools();
  // Firestore refuses `undefined`; a round trip through JSON drops it.
  await fs.setDoc(fs.doc(db, `campaigns/${campaignId}/${path}`), JSON.parse(JSON.stringify(value)));
}

export const saveBrief = (campaignId: string, brief: Brief) =>
  put(campaignId, 'shared/brief', brief);
export const saveContent = (campaignId: string, content: Content) =>
  put(campaignId, 'shared/content', content);
export const saveNotes = (campaignId: string, text: string) =>
  put(campaignId, 'private/notes', { text });
export const saveCreatures = (campaignId: string, list: CustomCreature[]) =>
  put(campaignId, 'private/creatures', { list });
/** Saves the fight twice: whole for the Warden, and without the enemies' numbers for everyone. */
export async function saveFight(campaignId: string, fight: Fight | null): Promise<void> {
  const { db, fs } = await tools();
  const batch = fs.writeBatch(db);
  const clean = (value: object) => JSON.parse(JSON.stringify(value)) as object;
  batch.set(fs.doc(db, `campaigns/${campaignId}/private/fight`), clean({ fight }));
  batch.set(
    fs.doc(db, `campaigns/${campaignId}/shared/fight`),
    clean({ fight: publicFight(fight) }),
  );
  await batch.commit();
}

/** Adds a story beat to the timeline, inside the session being played. */
export const addBeat = (
  campaignId: string,
  byUid: string,
  beat: Pick<Beat, 'text' | 'milestone' | 'private' | 'cardId'> & { kind?: BeatKind },
): Promise<void> => writeBeat(campaignId, byUid, beat);

/** One sitting of play, from "start" to "end". A campaign is made of these. */
export interface PlaySession {
  id: string;
  number: number;
  startedAt: number;
  endedAt: number | null;
  /** Who ran it. */
  wardenKind: 'human' | 'ai';
  /** The players who were in the campaign when it started. */
  players: string[];
  summary: string;
}

/** Starts a session and makes it the one being played. */
export async function startSession(
  campaignId: string,
  session: Pick<PlaySession, 'number' | 'wardenKind' | 'players'>,
): Promise<void> {
  const { db, fs } = await tools();
  const id = newId();
  const batch = fs.writeBatch(db);
  batch.set(fs.doc(db, `campaigns/${campaignId}/sessions/${id}`), {
    ...session,
    startedAt: Date.now(),
    endedAt: null,
    summary: '',
  });
  batch.set(fs.doc(db, `campaigns/${campaignId}/shared/session`), { activeId: id });
  await batch.commit();
}

/** Ends the session being played. */
export async function endSession(campaignId: string, session: PlaySession): Promise<void> {
  const { db, fs } = await tools();
  const batch = fs.writeBatch(db);
  const { id, ...rest } = session;
  batch.set(fs.doc(db, `campaigns/${campaignId}/sessions/${id}`), { ...rest, endedAt: Date.now() });
  batch.set(fs.doc(db, `campaigns/${campaignId}/shared/session`), { activeId: null });
  await batch.commit();
}

export async function saveSessionSummary(
  campaignId: string,
  session: PlaySession,
  summary: string,
): Promise<void> {
  const { db, fs } = await tools();
  const { id, ...rest } = session;
  await fs.setDoc(fs.doc(db, `campaigns/${campaignId}/sessions/${id}`), {
    ...rest,
    summary: summary.slice(0, 4000),
  });
}

/** Every session of the campaign, oldest first, and which one is being played now. */
export function useSessions(campaignId: string): {
  sessions: PlaySession[];
  active: PlaySession | null;
  /** False until the first answer has arrived. */
  loaded: boolean;
} {
  const [sessions, setSessions] = useState<PlaySession[]>([]);
  const [activeId, setActiveId] = useState<string | null>();
  useEffect(
    () =>
      watchCollection<PlaySession>(
        `campaigns/${campaignId}/sessions`,
        (id, d) => ({ ...(d as Omit<PlaySession, 'id'>), id }),
        (items) => setSessions(items.sort((a, b) => a.number - b.number)),
      ),
    [campaignId],
  );
  useEffect(
    () =>
      watchDoc<{ activeId?: string | null }>(`campaigns/${campaignId}/shared/session`, (found) =>
        setActiveId(found?.activeId ?? null),
      ),
    [campaignId],
  );
  return {
    sessions,
    active: sessions.find((s) => s.id === activeId) ?? null,
    loaded: activeId !== undefined,
  };
}

export async function updateBeat(
  campaignId: string,
  id: string,
  patch: Partial<Pick<Beat, 'text' | 'milestone' | 'private'>>,
): Promise<void> {
  const { db, fs } = await tools();
  await fs.updateDoc(fs.doc(db, `campaigns/${campaignId}/beats/${id}`), patch);
}
export async function deleteBeat(campaignId: string, id: string): Promise<void> {
  const { db, fs } = await tools();
  await fs.deleteDoc(fs.doc(db, `campaigns/${campaignId}/beats/${id}`));
}

/** Saves a card and, separately, what only the Warden knows about it. */
export async function saveCard(
  campaignId: string,
  card: Omit<Card, 'id' | 'createdAt' | 'updatedAt'> & { id?: string; createdAt?: number },
  notes: string,
  details: CardDetails = {},
): Promise<void> {
  const { db, fs } = await tools();
  const id = card.id ?? newId();
  const now = Date.now();
  const batch = fs.writeBatch(db);
  batch.set(fs.doc(db, `campaigns/${campaignId}/cards/${id}`), {
    kind: card.kind,
    name: card.name,
    text: card.text,
    status: card.status,
    sessionId: card.sessionId ?? null,
    createdAt: card.createdAt ?? now,
    updatedAt: now,
  });
  batch.set(fs.doc(db, `campaigns/${campaignId}/cardNotes/${id}`), {
    text: notes,
    creatureId: details.creatureId ?? null,
    gearId: details.gearId ?? null,
    enemies: details.enemies ?? [],
  });
  await batch.commit();
}
export async function setCardStatus(campaignId: string, id: string, status: CardStatus) {
  const { db, fs } = await tools();
  await fs.updateDoc(fs.doc(db, `campaigns/${campaignId}/cards/${id}`), {
    status,
    updatedAt: Date.now(),
  });
}
export async function deleteCard(campaignId: string, id: string): Promise<void> {
  const { db, fs } = await tools();
  const batch = fs.writeBatch(db);
  batch.delete(fs.doc(db, `campaigns/${campaignId}/cards/${id}`));
  batch.delete(fs.doc(db, `campaigns/${campaignId}/cardNotes/${id}`));
  await batch.commit();
}

/** Saves a world, new or existing, and returns its id. */
export async function saveWorld(
  uid: string,
  world: Omit<World, 'id' | 'updatedAt'> & { id?: string },
): Promise<string> {
  const { db, fs } = await tools();
  const { id = newId(), ...rest } = world;
  await fs.setDoc(
    fs.doc(db, `users/${uid}/worlds/${id}`),
    JSON.parse(JSON.stringify({ ...rest, updatedAt: Date.now() })),
  );
  return id;
}
export async function deleteWorld(uid: string, id: string): Promise<void> {
  const { db, fs } = await tools();
  await fs.deleteDoc(fs.doc(db, `users/${uid}/worlds/${id}`));
}

const millis = (value: unknown): number =>
  typeof (value as { toMillis?: unknown } | null)?.toMillis === 'function'
    ? (value as { toMillis: () => number }).toMillis()
    : Date.now();

/** Oldest first; beats stamped in the same millisecond keep one fixed order everywhere. */
export const inOrder = (beats: Beat[]): Beat[] =>
  [...beats].sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));

function useDoc<T>(path: string | null, empty: T): T {
  const [value, setValue] = useState<T>(empty);
  useEffect(() => {
    if (!path) {
      setValue(empty);
      return;
    }
    return watchDoc<T>(path, (found) => setValue(found ?? empty));
    // `empty` is a constant at every call site.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path]);
  return value;
}

/** The brief, as every member sees it. */
export const useBrief = (campaignId: string): Brief => {
  const brief = useDoc<Partial<Brief>>(`campaigns/${campaignId}/shared/brief`, EMPTY_BRIEF);
  return { ...EMPTY_BRIEF, ...brief };
};
/** The campaign's own Origins, Affinities, Abilities and gear. `null` campaign: none. */
export const useContent = (campaignId: string | null | undefined): Content => {
  const content = useDoc<Partial<Content>>(
    campaignId ? `campaigns/${campaignId}/shared/content` : null,
    EMPTY_CONTENT,
  );
  return { ...EMPTY_CONTENT, ...content };
};
const NO_NOTES = { text: '' };
const NO_CREATURES = { list: [] as CustomCreature[] };
const NO_FIGHT = { fight: null as Fight | null };
/** Warden only. */
export const useNotes = (campaignId: string, enabled: boolean): string =>
  useDoc(enabled ? `campaigns/${campaignId}/private/notes` : null, NO_NOTES).text;
/** Warden only. */
export const useCreatures = (campaignId: string, enabled: boolean): CustomCreature[] =>
  useDoc(enabled ? `campaigns/${campaignId}/private/creatures` : null, NO_CREATURES).list;
/** Warden only. */
export const useFight = (campaignId: string, enabled: boolean): Fight | null =>
  useDoc(enabled ? `campaigns/${campaignId}/private/fight` : null, NO_FIGHT).fight;

/**
 * One session's lines of the timeline, oldest first. Players get only the
 * ones that are not private. A long campaign has thousands of lines, so they
 * are only ever loaded a session at a time. `undefined` until the first answer.
 */
export function useSessionBeats(
  campaignId: string,
  sessionId: string | null,
  isWarden: boolean,
): Beat[] | undefined {
  const [beats, setBeats] = useState<Beat[]>();
  useEffect(() => {
    setBeats(undefined);
    if (!sessionId) return;
    return watchCollection<Beat>(
      `campaigns/${campaignId}/beats`,
      (id, d) => ({ ...(d as Omit<Beat, 'id' | 'at'>), id, at: millis(d.at) }),
      (items) => setBeats(inOrder(items)),
      (fs) => [
        fs.where('sessionId', '==', sessionId),
        ...(isWarden ? [] : [fs.where('private', '==', false)]),
      ],
    );
  }, [campaignId, sessionId, isWarden]);
  return beats;
}

/** Every turning point of the campaign that the players may see, oldest first. */
export function useMilestones(campaignId: string): Beat[] {
  const [beats, setBeats] = useState<Beat[]>([]);
  useEffect(
    () =>
      watchCollection<Beat>(
        `campaigns/${campaignId}/beats`,
        (id, d) => ({ ...(d as Omit<Beat, 'id' | 'at'>), id, at: millis(d.at) }),
        (items) => setBeats(inOrder(items)),
        (fs) => [fs.where('milestone', '==', true), fs.where('private', '==', false)],
      ),
    [campaignId],
  );
  return beats;
}

/** The fight under way, as everyone may see it, or `null`. */
export const usePublicFight = (campaignId: string): PublicFight | null =>
  useDoc(`campaigns/${campaignId}/shared/fight`, NO_PUBLIC_FIGHT).fight;
const NO_PUBLIC_FIGHT = { fight: null as PublicFight | null };

/** Cards by name. Players get only those the Warden has revealed. */
export function useCards(campaignId: string, isWarden: boolean): Card[] {
  const [cards, setCards] = useState<Card[]>([]);
  useEffect(
    () =>
      watchCollection<Card>(
        `campaigns/${campaignId}/cards`,
        (id, d) => ({ ...(d as Omit<Card, 'id'>), id }),
        (items) => setCards(items.sort((a, b) => a.name.localeCompare(b.name))),
        (fs) => (isWarden ? [] : [fs.where('status', 'in', ['met', 'changed', 'gone'])]),
      ),
    [campaignId, isWarden],
  );
  return cards;
}

/** Warden only: the private note on each card, by card id. */
export function useCardNotes(campaignId: string, enabled: boolean): Record<string, string> {
  const [notes, setNotes] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!enabled) {
      setNotes({});
      return;
    }
    return watchCollection<[string, string]>(
      `campaigns/${campaignId}/cardNotes`,
      (id, d) => [id, String(d.text ?? '')],
      (items) => setNotes(Object.fromEntries(items)),
    );
  }, [campaignId, enabled]);
  return notes;
}

/** Warden only: the creature or enemies behind each card, by card id. */
export function useCardDetails(campaignId: string, enabled: boolean): Record<string, CardDetails> {
  const [details, setDetails] = useState<Record<string, CardDetails>>({});
  useEffect(() => {
    if (!enabled) {
      setDetails({});
      return;
    }
    return watchCollection<[string, CardDetails]>(
      `campaigns/${campaignId}/cardNotes`,
      (id, d) => [
        id,
        {
          creatureId: (d.creatureId as string | null | undefined) ?? null,
          gearId: (d.gearId as string | null | undefined) ?? null,
          enemies: Array.isArray(d.enemies) ? (d.enemies as CardDetails['enemies']) : [],
        },
      ],
      (items) => setDetails(Object.fromEntries(items)),
    );
  }, [campaignId, enabled]);
  return details;
}

export function useWorlds(uid: string, enabled: boolean): World[] {
  const [worlds, setWorlds] = useState<World[]>([]);
  useEffect(() => {
    if (!enabled) {
      setWorlds([]);
      return;
    }
    return watchCollection<World>(
      `users/${uid}/worlds`,
      (id, d) => ({ ...(d as Omit<World, 'id'>), id }),
      (items) => setWorlds(items.sort((a, b) => a.name.localeCompare(b.name))),
    );
  }, [uid, enabled]);
  return worlds;
}
