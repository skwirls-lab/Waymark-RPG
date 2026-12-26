import type { AttributeKey, Character, WardenAction } from '@waymark/rules';
import { trackSave, type CharacterDoc } from './characters';
import { getDb, getServices, useEmulators } from '../firebase';

export interface Membership {
  campaignId: string;
  name: string;
  role: 'warden' | 'player';
}
export interface Campaign {
  id: string;
  name: string;
  wardenUid: string;
  joinCode: string;
  /** Whether an AI runs this campaign. Its owner is still its Warden on record. */
  aiWarden?: boolean;
}
export interface Member {
  uid: string;
  role: 'warden' | 'player';
  displayName: string;
  /** Whether the Warden may change this player's sheet directly, or must ask first. */
  control: 'direct' | 'ask';
}
/** What every member may see of every character. */
export interface Summary {
  id: string;
  name: string;
  hp: { current: number; full: number };
  status: string;
  deprived: boolean;
  kind: 'owned' | 'warden';
  ownerUid: string | null;
}
/** A character the Warden runs for a player without a device. */
export interface WardenCharacter {
  id: string;
  name: string;
  description: string;
  notes: string;
  sheet: Character;
  undo?: { sheet: Character; text: string; at: number } | null;
  createdAt: number;
  updatedAt: number;
}

export const WARDEN_CHARACTER_IDS = ['w1', 'w2', 'w3', 'w4', 'w5', 'w6'];

type Unsubscribe = () => void;

type Fs = typeof import('firebase/firestore');
type Constraint = (fs: Fs) => import('firebase/firestore').QueryConstraint[];

/** Watches a collection, online or off, and reports each change. Refusals report an empty list. */
export function watchCollection<T>(
  path: string,
  map: (id: string, data: Record<string, unknown>) => T,
  onChange: (items: T[]) => void,
  constraints: Constraint = () => [],
): Unsubscribe {
  let stop: Unsubscribe = () => {};
  let cancelled = false;
  void (async () => {
    const [db, fs] = await Promise.all([getDb(), import('firebase/firestore')]);
    if (cancelled) return;
    stop = fs.onSnapshot(
      fs.query(fs.collection(db, path), ...constraints(fs)),
      (snapshot) =>
        onChange(snapshot.docs.map((d) => map(d.id, d.data({ serverTimestamps: 'estimate' })))),
      () => onChange([]),
    );
  })();
  return () => {
    cancelled = true;
    stop();
  };
}

/** Watches one document. Reports `null` if it does not exist or may not be read. */
export function watchDoc<T>(path: string, onChange: (value: T | null) => void): Unsubscribe {
  let stop: Unsubscribe = () => {};
  let cancelled = false;
  void (async () => {
    const [db, fs] = await Promise.all([getDb(), import('firebase/firestore')]);
    if (cancelled) return;
    stop = fs.onSnapshot(
      fs.doc(db, path),
      (snapshot) => onChange(snapshot.exists() ? (snapshot.data() as T) : null),
      () => onChange(null),
    );
  })();
  return () => {
    cancelled = true;
    stop();
  };
}

export const watchMemberships = (uid: string, onChange: (items: Membership[]) => void) =>
  watchCollection(
    `users/${uid}/memberships`,
    (id, d) => ({ ...(d as Omit<Membership, 'campaignId'>), campaignId: id }),
    onChange,
  );
export const watchMembers = (campaignId: string, onChange: (items: Member[]) => void) =>
  watchCollection(
    `campaigns/${campaignId}/members`,
    (id, d) => ({ ...(d as Omit<Member, 'uid'>), uid: id }),
    onChange,
  );
export const watchSummaries = (campaignId: string, onChange: (items: Summary[]) => void) =>
  watchCollection(
    `campaigns/${campaignId}/summaries`,
    (id, d) => ({ ...(d as Omit<Summary, 'id'>), id }),
    onChange,
  );
export const watchWardenCharacters = (
  campaignId: string,
  onChange: (items: WardenCharacter[]) => void,
) =>
  watchCollection(
    `campaigns/${campaignId}/characters`,
    (id, d) => ({ ...(d as Omit<WardenCharacter, 'id'>), id }),
    onChange,
  );

/** Reports the campaign, or `null` if it is gone or the user is no longer a member. */
export function watchCampaign(
  campaignId: string,
  onChange: (campaign: Campaign | null) => void,
): Unsubscribe {
  let stop: Unsubscribe = () => {};
  let cancelled = false;
  void (async () => {
    const [db, fs] = await Promise.all([getDb(), import('firebase/firestore')]);
    if (cancelled) return;
    stop = fs.onSnapshot(
      fs.doc(db, 'campaigns', campaignId),
      (snapshot) =>
        onChange(
          snapshot.exists()
            ? { ...(snapshot.data() as Omit<Campaign, 'id'>), id: snapshot.id }
            : null,
        ),
      () => onChange(null),
    );
  })();
  return () => {
    cancelled = true;
    stop();
  };
}

export function saveWardenCharacter(campaignId: string, character: WardenCharacter): Promise<void> {
  const { id, ...data } = character;
  // Tracked so that a change made straight after waits for this to land.
  return trackSave(
    `campaigns/${campaignId}/characters/${id}`,
    (async () => {
      const [db, fs] = await Promise.all([getDb(), import('firebase/firestore')]);
      await fs.setDoc(fs.doc(db, 'campaigns', campaignId, 'characters', id), {
        ...data,
        updatedAt: Date.now(),
      });
    })(),
  );
}

/** Saves only the notes, so a change to the sheet at the same moment is kept. */
export function saveWardenNotes(
  campaignId: string,
  id: string,
  notes: string,
  updatedAt: number,
): Promise<void> {
  return trackSave(
    `campaigns/${campaignId}/characters/${id}`,
    (async () => {
      const [db, fs] = await Promise.all([getDb(), import('firebase/firestore')]);
      await fs.updateDoc(fs.doc(db, 'campaigns', campaignId, 'characters', id), {
        notes,
        updatedAt,
      });
    })(),
  );
}

export async function deleteWardenCharacter(campaignId: string, id: string): Promise<void> {
  const [db, fs] = await Promise.all([getDb(), import('firebase/firestore')]);
  await fs.deleteDoc(fs.doc(db, 'campaigns', campaignId, 'characters', id));
}

export async function setMyControl(
  campaignId: string,
  uid: string,
  control: Member['control'],
): Promise<void> {
  const [db, fs] = await Promise.all([getDb(), import('firebase/firestore')]);
  await fs.updateDoc(fs.doc(db, 'campaigns', campaignId, 'members', uid), { control });
}

/** Calls one of the campaign Cloud Functions. Throws an Error whose message is fit to show. */
export async function call<T>(name: string, data: Record<string, unknown>): Promise<T> {
  const [{ app }, fn] = await Promise.all([getServices(), import('firebase/functions')]);
  const functions = fn.getFunctions(app, 'us-central1');
  if (useEmulators) fn.connectFunctionsEmulator(functions, '127.0.0.1', 5001);
  try {
    // As long as the slowest function may take: the library's own limit is 70 seconds,
    // and an AI Warden's turn can run to two minutes.
    return (await fn.httpsCallable(functions, name, { timeout: 130_000 })(data)).data as T;
  } catch (problem) {
    const error = problem as { code?: string; message?: string };
    const known =
      error.code && error.code !== 'functions/internal' && error.code !== 'functions/unavailable';
    throw new Error(
      known && error.message
        ? // The library adds the HTTP status to some messages, as in "… [429]".
          error.message.replace(/\s*\[\d{3}\]$/, '')
        : 'That did not work. Check your connection and try again.',
    );
  }
}

export const createCampaign = (name: string, displayName: string) =>
  call<{ campaignId: string; joinCode: string }>('createCampaign', { name, displayName });
export const joinCampaign = (code: string, displayName: string) =>
  call<{ campaignId: string }>('joinCampaign', { code, displayName });
export const leaveCampaign = (campaignId: string) => call<void>('leaveCampaign', { campaignId });
export const removeMember = (campaignId: string, memberUid: string) =>
  call<void>('removeMember', { campaignId, memberUid });
export const deleteCampaign = (campaignId: string) => call<void>('deleteCampaign', { campaignId });
export const createHandover = (campaignId: string, characterId: string) =>
  call<{ code: string }>('createHandover', { campaignId, characterId });
export const redeemHandover = (code: string, displayName: string) =>
  call<{ characterId: string; campaignId: string }>('redeemHandover', { code, displayName });

/** Something the Warden asks of a player: to accept a change, or to make a roll. */
export interface CampaignRequest {
  id: string;
  fromUid: string;
  toUid: string;
  characterId: string;
  kind: 'change' | 'save' | 'scar' | 'strength-save';
  /** What is being asked, in words. */
  text: string;
  action?: WardenAction;
  attribute?: AttributeKey;
  status: 'pending' | 'accepted' | 'declined' | 'done';
  result?: string;
  createdAt: number;
}

export interface LogEntry {
  id: string;
  at: number;
  byUid: string;
  byName: string;
  text: string;
}

export interface Presence {
  uid: string;
  at: number;
  displayName: string;
}

/** For the Warden: the full sheet of every player's character in the campaign. */
export const watchCampaignCharacters = (
  campaignId: string,
  onChange: (items: CharacterDoc[]) => void,
) =>
  watchCollection(
    'characters',
    (id, d) => ({ ...(d as Omit<CharacterDoc, 'id'>), id }),
    onChange,
    (fs) => [fs.where('campaignId', '==', campaignId)],
  );

/** The Warden sees every request; a player sees those addressed to them. */
export const watchRequests = (
  campaignId: string,
  toUid: string | null,
  onChange: (items: CampaignRequest[]) => void,
) =>
  watchCollection(
    `campaigns/${campaignId}/requests`,
    (id, d) => ({ ...(d as Omit<CampaignRequest, 'id'>), id }),
    (items) => onChange(items.sort((a, b) => a.createdAt - b.createdAt)),
    (fs) => (toUid ? [fs.where('toUid', '==', toUid)] : []),
  );

export const watchLog = (campaignId: string, onChange: (items: LogEntry[]) => void) =>
  watchCollection(
    `campaigns/${campaignId}/log`,
    (id, d) => ({ ...(d as Omit<LogEntry, 'id'>), id }),
    onChange,
    (fs) => [fs.orderBy('at', 'desc'), fs.limit(40)],
  );

export const watchPresence = (campaignId: string, onChange: (items: Presence[]) => void) =>
  watchCollection(
    `campaigns/${campaignId}/presence`,
    (id, d) => ({ ...(d as Omit<Presence, 'uid'>), uid: id }),
    onChange,
  );

/** What a player is asked when a fight begins. The fight tracker knows its answers by this text. */
export const OPENING_SAVE = 'A fight begins. Make a Dexterity save to act before the enemies';

export async function createRequest(
  campaignId: string,
  request: Omit<CampaignRequest, 'id' | 'status' | 'createdAt'>,
): Promise<void> {
  const [db, fs] = await Promise.all([getDb(), import('firebase/firestore')]);
  await fs.addDoc(fs.collection(db, 'campaigns', campaignId, 'requests'), {
    ...request,
    status: 'pending',
    createdAt: Date.now(),
  });
}

export async function answerRequest(
  campaignId: string,
  id: string,
  status: 'accepted' | 'declined' | 'done',
  result = '',
): Promise<void> {
  const [db, fs] = await Promise.all([getDb(), import('firebase/firestore')]);
  await fs.updateDoc(fs.doc(db, 'campaigns', campaignId, 'requests', id), {
    status,
    result,
    answeredAt: Date.now(),
  });
}

export async function clearRequest(campaignId: string, id: string): Promise<void> {
  const [db, fs] = await Promise.all([getDb(), import('firebase/firestore')]);
  await fs.deleteDoc(fs.doc(db, 'campaigns', campaignId, 'requests', id));
}

/** Thrown when something is to be recorded and no session is being played. */
export class NoSession extends Error {
  constructor() {
    super('Start a session first. Everything on the timeline happens during one.');
  }
}

/** What kind of line it is. A plain story beat has no kind. */
export type BeatKind = 'fight' | 'roll' | 'change' | 'said';

/**
 * Adds a line to the campaign's timeline, inside the session being played.
 * Between sessions nothing is recorded, and this throws `NoSession`.
 */
export async function writeBeat(
  campaignId: string,
  byUid: string,
  beat: {
    text: string;
    milestone?: boolean;
    private?: boolean;
    cardId?: string | null;
    kind?: BeatKind;
  },
): Promise<void> {
  const [db, fs] = await Promise.all([getDb(), import('firebase/firestore')]);
  const session = await fs.getDoc(fs.doc(db, 'campaigns', campaignId, 'shared', 'session'));
  const sessionId = session.get('activeId') as string | null | undefined;
  if (!sessionId) throw new NoSession();
  await fs.addDoc(fs.collection(db, 'campaigns', campaignId, 'beats'), {
    text: beat.text.slice(0, 2000),
    milestone: beat.milestone ?? false,
    private: beat.private ?? false,
    cardId: beat.cardId ?? null,
    ...(beat.kind ? { kind: beat.kind } : {}),
    byUid,
    sessionId,
    at: fs.serverTimestamp(),
  });
}

/**
 * Notes a roll or a change to a sheet on the timeline. Never throws: between
 * sessions, or offline, the action itself still happens and simply goes
 * unrecorded.
 */
export async function addLog(
  campaignId: string,
  byUid: string,
  _byName: string,
  text: string,
  kind: BeatKind = 'change',
): Promise<void> {
  try {
    await writeBeat(campaignId, byUid, { text: text.slice(0, 500), kind });
  } catch {
    // Between sessions, offline, or no longer a member.
  }
}

export async function markPresent(
  campaignId: string,
  uid: string,
  displayName: string,
): Promise<void> {
  try {
    const [db, fs] = await Promise.all([getDb(), import('firebase/firestore')]);
    await fs.setDoc(fs.doc(db, 'campaigns', campaignId, 'presence', uid), {
      at: Date.now(),
      displayName,
    });
  } catch {
    // Presence is a nicety.
  }
}
