import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

// Faults found by the review of December 2026, each with the test that first showed it.
let env: RulesTestEnvironment;
beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-waymark-review',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  });
});
afterAll(() => env.cleanup());
const as = (uid: string) => env.authenticatedContext(uid).firestore();
const wren = { ownerUid: 'sam', slot: 1, name: 'Wren', sheet: {}, createdAt: 1, updatedAt: 1 };

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (c) => {
    const d = c.firestore();
    await setDoc(doc(d, 'campaigns/k'), { wardenUid: 'dana', name: 'x' });
    for (const uid of ['dana', 'sam']) await setDoc(doc(d, `campaigns/k/members/${uid}`), {});
    await setDoc(doc(d, 'campaigns/k/shared/session'), { activeId: 's1' });
    await setDoc(doc(d, 'characters/sam_1'), wren);
    const line = {
      milestone: false,
      private: false,
      cardId: null,
      sessionId: 's1',
      at: new Date(),
    };
    await setDoc(doc(d, 'campaigns/k/beats/player'), {
      ...line,
      text: 'a',
      kind: 'roll',
      byUid: 'sam',
    });
    await setDoc(doc(d, 'campaigns/k/beats/ai'), {
      ...line,
      text: 'a',
      kind: 'narration',
      byUid: 'ai-warden',
    });
  });
});

describe('the Warden and lines on the timeline that someone else wrote', () => {
  it('any line can be marked as a milestone or hidden, a player line or an AI line', async () => {
    for (const id of ['player', 'ai']) {
      const line = doc(as('dana'), `campaigns/k/beats/${id}`);
      await assertSucceeds(updateDoc(line, { milestone: true }));
      await assertSucceeds(updateDoc(line, { private: true }));
    }
  });
  it("the AI Warden's words can be corrected; a player's cannot, and nothing can be re-signed", async () => {
    await assertSucceeds(updateDoc(doc(as('dana'), 'campaigns/k/beats/ai'), { text: 'b' }));
    const theirs = doc(as('dana'), 'campaigns/k/beats/player');
    await assertFails(updateDoc(theirs, { text: 'b' }));
    await assertFails(updateDoc(theirs, { byUid: 'dana' }));
    await assertFails(updateDoc(theirs, { kind: 'change' }));
  });
  it('a player still cannot change any line', async () => {
    await assertFails(updateDoc(doc(as('sam'), 'campaigns/k/beats/player'), { milestone: true }));
  });
});

describe('players on the timeline, and the fight everyone can see', () => {
  const said = (over: object = {}) => ({
    text: 'Wren: I hold up the lantern.',
    milestone: false,
    private: false,
    cardId: null,
    kind: 'said',
    byUid: 'sam',
    sessionId: 's1',
    at: serverTimestamp(),
    ...over,
  });
  it('a member may say what their character does, in the open and under their own name', async () => {
    await assertSucceeds(addDoc(collection(as('sam'), 'campaigns/k/beats'), said()));
    for (const wrong of [
      { byUid: 'dana' },
      { private: true },
      { milestone: true },
      { kind: 'narration' },
      { sessionId: 's9' },
    ])
      await assertFails(addDoc(collection(as('sam'), 'campaigns/k/beats'), said(wrong)));
    await assertFails(addDoc(collection(as('jo'), 'campaigns/k/beats'), said({ byUid: 'jo' })));
  });
  it('members read the public fight; only the Warden writes it', async () => {
    await assertSucceeds(setDoc(doc(as('dana'), 'campaigns/k/shared/fight'), { fight: null }));
    await assertSucceeds(getDoc(doc(as('sam'), 'campaigns/k/shared/fight')));
    await assertFails(setDoc(doc(as('sam'), 'campaigns/k/shared/fight'), { fight: null }));
    await assertFails(getDoc(doc(as('sam'), 'campaigns/k/private/fight')));
  });
});

describe('a character that exists', () => {
  it('cannot be replaced by a new one saved over it', async () => {
    const mine = doc(as('sam'), 'characters/sam_1');
    await assertFails(setDoc(mine, { ...wren, name: 'Impostor', createdAt: 2, updatedAt: 2 }));
    await assertSucceeds(setDoc(mine, { ...wren, notes: 'x', updatedAt: 2 }));
  });
});
