import { limitsOf } from '@waymark/rules';
import type { Firestore } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
import { randomBytes } from 'node:crypto';

/**
 * Moving a guest's things into an account that already exists. A guest who
 * has no account simply becomes one and keeps everything; this is for
 * someone who played as a guest and then remembered they had an account.
 *
 * The guest asks for a ticket, signs in to the account, and hands the ticket
 * in. Holding it is the proof that the same person was both. It is long and
 * random, unlike the codes people read aloud, so it cannot be guessed.
 */

/** Long enough to make room in a full account and try again. */
const TICKET_MS = 7 * 24 * 60 * 60 * 1000;

export async function createTransfer(
  db: Firestore,
  uid: string,
  isGuest: boolean,
  now: number = Date.now(),
): Promise<{ ticket: string }> {
  if (!isGuest)
    throw new HttpsError('failed-precondition', 'Only a guest’s things need to be moved.');
  const ticket = randomBytes(24).toString('base64url');
  await db.doc(`transfers/${ticket}`).create({ fromUid: uid, createdAt: now });
  return { ticket };
}

export async function redeemTransfer(
  db: Firestore,
  uid: string,
  isGuest: boolean,
  input: { ticket?: unknown },
  now: number = Date.now(),
): Promise<{ characters: number; campaigns: number }> {
  if (isGuest) throw new HttpsError('failed-precondition', 'Sign in to your account first.');
  const ticket = typeof input.ticket === 'string' ? input.ticket : '';
  if (!/^[\w-]{32}$/.test(ticket))
    throw new HttpsError('not-found', 'There is nothing waiting to be moved.');
  const ref = db.doc(`transfers/${ticket}`);

  return db.runTransaction(async (tx) => {
    const found = await tx.get(ref);
    if (!found.exists || now - Number(found.get('createdAt')) > TICKET_MS)
      throw new HttpsError('not-found', 'There is nothing waiting to be moved.');
    const from = String(found.get('fromUid'));
    if (from === uid) throw new HttpsError('failed-precondition', 'These are already yours.');

    const [entitlement, theirs, mine, joined, run, alreadyRun, worlds] = await Promise.all([
      tx.get(db.doc(`entitlements/${uid}`)),
      tx.get(db.collection('characters').where('ownerUid', '==', from)),
      tx.get(db.collection('characters').where('ownerUid', '==', uid)),
      tx.get(db.collection(`users/${from}/memberships`)),
      tx.get(db.collection('campaigns').where('wardenUid', '==', from)),
      tx.get(db.collection('campaigns').where('wardenUid', '==', uid)),
      tx.get(db.collection(`users/${from}/worlds`)),
    ]);
    const limits = limitsOf(entitlement.data());
    if (theirs.size + mine.size > limits.characters)
      throw new HttpsError(
        'failed-precondition',
        'Your account has no room for another character. Delete the one it has, then try again. The guest’s character is safe for a week.',
      );
    if (run.size + alreadyRun.size > limits.campaigns)
      throw new HttpsError(
        'failed-precondition',
        'Your account already runs a campaign. Delete it, then try again. The guest’s campaign is safe for a week.',
      );
    const members = await Promise.all(
      joined.docs.map((m) =>
        Promise.all([
          tx.get(db.doc(`campaigns/${m.id}/members/${from}`)),
          tx.get(db.doc(`campaigns/${m.id}/members/${uid}`)),
        ]),
      ),
    );

    // Everything has been read and checked. From here it all happens, or none of it.
    const taken = new Set(mine.docs.map((c) => Number(c.get('slot'))));
    let slot = 1;
    for (const c of theirs.docs) {
      while (taken.has(slot)) slot++;
      taken.add(slot);
      tx.set(db.doc(`characters/${uid}_${slot}`), {
        ...c.data(),
        ownerUid: uid,
        slot,
        updatedAt: now,
      });
      tx.delete(c.ref);
    }
    joined.docs.forEach((m, i) => {
      const [old, own] = members[i]!;
      if (old.exists) {
        // Someone who joined the same campaign twice keeps their place as it was,
        // unless the guest was its Warden.
        if (!own.exists || old.get('role') === 'warden')
          tx.set(db.doc(`campaigns/${m.id}/members/${uid}`), old.data()!);
        tx.delete(old.ref);
        tx.set(db.doc(`users/${uid}/memberships/${m.id}`), m.data());
      }
      tx.delete(m.ref);
    });
    for (const campaign of run.docs) tx.update(campaign.ref, { wardenUid: uid });
    for (const world of worlds.docs) {
      tx.set(db.doc(`users/${uid}/worlds/${world.id}`), world.data());
      tx.delete(world.ref);
    }
    tx.delete(ref);
    return { characters: theirs.size, campaigns: joined.size };
  });
}
