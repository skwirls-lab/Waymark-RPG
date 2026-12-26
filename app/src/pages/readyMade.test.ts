import { armorValue, data, freeSlots } from '@waymark/rules';
import { ADVENTURES } from './adventures';
import { buildCharacter, stepComplete } from './draft';
import { READY_MADE, draftOf } from './readyMade';
import { STORIES } from './stories';

describe('ready-made characters', () => {
  it.each(READY_MADE.map((r) => [r.draft.name, r] as const))(
    '%s is finished, legal, and could have been rolled',
    (_name, ready) => {
      const draft = draftOf(ready);
      for (let step = 0; step < 6; step++) expect(stepComplete(draft, step)).toBe(true);
      for (const score of [draft.str!, draft.dex!, draft.wil!]) {
        expect(score).toBeGreaterThanOrEqual(3);
        expect(score).toBeLessThanOrEqual(18);
      }
      expect(draft.hp).toBeLessThanOrEqual(6);
      expect(draft.coins).toBeLessThanOrEqual(18);
      const own = data.affinities.find((a) => a.id === draft.affinity)?.abilities ?? [];
      for (const ability of draft.abilities) expect(own.map((a) => a.id)).toContain(ability);
      const sheet = buildCharacter(draft);
      expect(freeSlots(sheet)).toBeGreaterThan(0);
      expect(armorValue(sheet)).toBeLessThanOrEqual(3);
      expect(sheet.hp.current).toBe(draft.hp);
    },
  );
});

describe('ready adventures', () => {
  it('each fits what the app can store, and uses creatures that exist', () => {
    const creatures = data.creatures.map((c) => c.id);
    for (const a of ADVENTURES) {
      expect(STORIES.map((s) => s.title)).toContain(a.title);
      expect(a.cards.length).toBeGreaterThanOrEqual(5);
      for (const c of a.cards) {
        expect(c.name.length).toBeLessThanOrEqual(80);
        // The in-app Warden is shown 300 letters of a card and 400 of its secret.
        expect(c.text.length, c.name).toBeLessThanOrEqual(300);
        expect(c.secret.length, c.name).toBeLessThanOrEqual(400);
        for (const id of [c.creatureId, ...(c.enemies ?? []).map((e) => e.creatureId)])
          if (id) expect(creatures).toContain(id);
      }
    }
  });
  it('every beginning is short enough for the in-app Warden to be shown whole', () => {
    for (const s of STORIES) expect(s.setting.length).toBeLessThanOrEqual(1500);
  });
});
