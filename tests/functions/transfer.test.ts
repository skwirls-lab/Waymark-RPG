import { createCharacter } from '@waymark/rules';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createCampaign,
  createHandover,
  joinCampaign,
  redeemHandover,
} from '../../functions/src/campaigns';
import { createTransfer, redeemTransfer } from '../../functions/src/transfer';

let db: Firestore;
beforeAll(() => {
  if (getApps().length === 0) initializeApp({ projectId: 'demo-waymark' });
  db = getFirestore();
});
beforeEach(() =>
  fetch('http://127.0.0.1:8080/emulator/v1/projects/demo-waymark/databases/(default)/documents', {
    method: 'DELETE',
  }),
);
const sheet = createCharacter({
  name: 'Wren',
  background: 'Scout',
  attributes: { str: 9, dex: 13, wil: 11 },
  hp: 4,
  coins: 1,
  items: [],
});
const character = (uid: string, campaignId: string | null = null) =>
  db.doc(`characters/${uid}_1`).set({
    ownerUid: uid,
    slot: 1,
    name: 'Wren',
    sheet,
    campaignId,
    createdAt: 1,
    updatedAt: 1,
  });
const exists = async (path: string) => (await db.doc(path).get()).exists;

describe('moving a guest’s things into an account that already exists', () => {
  it('brings the character, the campaigns joined and run, and the worlds', async () => {
    const other = await createCampaign(db, 'dana', { name: 'Hers', displayName: 'Dana' });
    await joinCampaign(db, 'guest', { code: other.joinCode, displayName: 'Sam' });
    const own = await createCampaign(db, 'guest', { name: 'Mine', displayName: 'Sam' });
    await character('guest', other.campaignId);
    await db.doc('users/guest/worlds/w').set({ name: 'Reeds' });

    const { ticket } = await createTransfer(db, 'guest', true);
    expect(await redeemTransfer(db, 'sam', false, { ticket })).toEqual({
      characters: 1,
      campaigns: 2,
    });
    const moved = await db.doc('characters/sam_1').get();
    expect(moved.data()).toMatchObject({
      ownerUid: 'sam',
      name: 'Wren',
      campaignId: other.campaignId,
    });
    expect(await exists('characters/guest_1')).toBe(false);
    expect(await exists(`campaigns/${other.campaignId}/members/sam`)).toBe(true);
    expect(await exists(`campaigns/${other.campaignId}/members/guest`)).toBe(false);
    expect((await db.doc(`campaigns/${own.campaignId}`).get()).get('wardenUid')).toBe('sam');
    expect((await db.doc(`campaigns/${own.campaignId}/members/sam`).get()).get('role')).toBe(
      'warden',
    );
    expect(await exists('users/sam/worlds/w')).toBe(true);
    expect((await db.collection('users/guest/memberships').get()).size).toBe(0);

    // A ticket works once, and the campaign counts towards the free plan's one.
    await expect(redeemTransfer(db, 'sam', false, { ticket })).rejects.toThrow('nothing waiting');
    await expect(
      createCampaign(db, 'sam', { name: 'Another', displayName: 'Sam' }),
    ).rejects.toThrow('A free account can run one campaign');
  });

  it('with no room it moves nothing, and can be tried again once there is', async () => {
    await character('guest');
    await character('sam');
    const { ticket } = await createTransfer(db, 'guest', true);
    await expect(redeemTransfer(db, 'sam', false, { ticket })).rejects.toThrow('no room');
    expect(await exists('characters/guest_1')).toBe(true);
    await db.doc('characters/sam_1').delete();
    expect((await redeemTransfer(db, 'sam', false, { ticket })).characters).toBe(1);
  });

  it('refuses a made-up ticket, an old one, an account’s, and a guest taking them in', async () => {
    await expect(createTransfer(db, 'sam', false)).rejects.toThrow('Only a guest');
    await expect(redeemTransfer(db, 'sam', false, { ticket: 'x' })).rejects.toThrow('nothing');
    await expect(redeemTransfer(db, 'sam', false, { ticket: 'a/b' })).rejects.toThrow('nothing');
    const { ticket } = await createTransfer(db, 'guest', true);
    await expect(redeemTransfer(db, 'other', true, { ticket })).rejects.toThrow('Sign in');
    const later = Date.now() + 8 * 24 * 60 * 60 * 1000;
    await expect(redeemTransfer(db, 'sam', false, { ticket }, later)).rejects.toThrow('nothing');
  });
});

describe('a hand-over code', () => {
  it('stops working after a week', async () => {
    const { campaignId } = await createCampaign(db, 'dana', { name: 'C', displayName: 'Dana' });
    await db.doc(`campaigns/${campaignId}/characters/w1`).set({ name: 'Pip', sheet });
    const { code } = await createHandover(db, 'dana', { campaignId, characterId: 'w1' });
    const input = { code, displayName: 'Jo' };
    const day = 24 * 60 * 60 * 1000;
    await expect(redeemHandover(db, 'jo', input, Date.now() + 8 * day)).rejects.toThrow(
      'more than a week old',
    );
    await redeemHandover(db, 'jo', input, Date.now() + 6 * day);
  });
});
