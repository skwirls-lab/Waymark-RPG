import { createCharacter, sequenceRng, type Character } from '@waymark/rules';
import { describe, expect, it } from 'vitest';
import {
  attackOptions,
  parseReply,
  runTurn,
  saidBefore,
  type Pending,
  type Session,
  type WardenModel,
} from '../../functions/src/warden/engine';

// The AI Warden runs Abilities, the order of a fight, rest and the rest by the rulebook.
// No emulator and no model: the engine is plain code, and the model is a script.

const hero = (name: string, over: Partial<Character> = {}): Character => ({
  ...createCharacter({
    name,
    background: 'Scout',
    attributes: { str: 9, dex: 13, wil: 11 },
    hp: 4,
    coins: 0,
    primaryAffinity: 'energy',
    abilities: ['bolt', 'sweep'],
    items: [
      { id: `${name}-axe`, name: 'Axe', kind: 'weapon', slots: 1, place: 'hand', damage: 8 },
      { id: `${name}-rope`, name: 'Rope', kind: 'tool', slots: 1, place: 'pack' },
    ],
  }),
  ...over,
});
const session = (over: Partial<Session> = {}): Session => ({
  brief: { setting: '', mission: '' },
  party: { wren: hero('Wren') },
  cards: [],
  beats: [],
  scene: { summary: '', dangers: [] },
  fight: null,
  creatures: [],
  exchanges: [],
  pending: null,
  ...over,
});
type Tool = { name: string; args: object };
const reply = (tools: Tool[] = [], narration = 'So it goes.') =>
  JSON.stringify({ narration, tools, suggestions: ['Look', 'Ask'] });
const scripted = (...replies: string[]): WardenModel => {
  let i = 0;
  return async () => ({ text: replies[Math.min(i++, replies.length - 1)]!, cost: 0 });
};
const tool = (name: string, args: object = {}): Tool => ({ name, args });
const act = (s: Session, tools: Tool[], rolls: number[] = [], then: Tool[] = []) =>
  runTurn(
    s,
    { type: 'say', characterId: 'wren', who: 'Wren', text: 'go' },
    scripted(reply(tools), reply(then), reply()),
    sequenceRng(rolls),
  );
const roll = (s: Session, value: number, tools: Tool[] = [], rolls: number[] = []) =>
  runTurn(s, { type: 'roll', value }, scripted(reply(tools), reply()), sequenceRng(rolls));
const told = (t: Awaited<ReturnType<typeof runTurn>>) =>
  t.events.flatMap((e) => (e.kind === 'result' ? [e.text] : []));

/** A fight with `n` wolves. Every character passed the opening save, so the party acts. */
async function fighting(over: Partial<Session> = {}, n = 1): Promise<Session> {
  const t = await act(
    session(over),
    [tool('start_fight', { enemies: [{ creature: 'Wolf', count: n }], surprise: 'party' })],
    [101, 102, 103, 104],
  );
  expect(t.session.pending).toBeNull();
  return t.session;
}

describe('Abilities', () => {
  it('in safety it works, costs 1 Fatigue, and needs no roll', async () => {
    const t = await act(
      session(),
      [tool('use_ability', { character: 'Wren', ability: 'Bolt' })],
      [1, 1],
    );
    expect(t.session.pending).toBeNull();
    expect(t.session.party.wren!.fatigue).toBe(1);
    expect(told(t)[0]).toBe('Bolt works. Fatigue 1.');
  });
  it('in a fight it needs a Willpower save, whatever the model says about danger', async () => {
    const t = await act(await fighting(), [
      tool('use_ability', { character: 'Wren', ability: 'bolt', danger: false }),
    ]);
    expect(t.session.pending).toMatchObject({ kind: 'ability', characterId: 'wren', sides: 20 });
    expect(t.session.party.wren!.fatigue).toBe(0);
  });
  it('once it works, the player rolls its damage; then the enemies have their turn', async () => {
    const asked = await act(await fighting(), [
      tool('use_ability', { character: 'Wren', ability: 'Bolt' }),
    ]);
    const worked = await roll(
      asked.session,
      5,
      [tool('harm_enemy', { enemies: ['Wolf'], die: 8, by: 'Wren', why: 'Bolt' })],
      [1, 1],
    );
    expect(worked.session.pending).toMatchObject({ kind: 'damage', sides: 8, source: 'Bolt' });
    expect(worked.session.party.wren!.fatigue).toBe(1);
    const hit = await roll(worked.session, 2);
    expect(told(hit)[0]).toMatch(/^Wren rolled 2 damage\. Wolf takes 2/);
    expect(hit.session.fight!.turn).toBe('enemies');
  });
  it('a failed save misfires: nothing it would have done may be applied', async () => {
    const asked = await act(await fighting(), [
      tool('use_ability', { character: 'Wren', ability: 'Bolt' }),
    ]);
    const before = asked.session.fight!.combatants.find((c) => c.side === 'enemy')!.hp;
    const t = await roll(
      asked.session,
      18,
      [tool('harm_enemy', { enemies: ['Wolf'], die: 8, by: 'Wren', why: 'Bolt' })],
      [3, 2],
    );
    expect(told(t)[1]).toMatch(
      /^Bolt misfires: Backlash\. .* 2 damage\. HP 2, Strength 9\. Fatigue 1\./,
    );
    expect(t.session.fight!.combatants.find((c) => c.side === 'enemy')!.hp).toBe(before);
  });
  it('a Blackout works, and then the character is unconscious until they have rested', async () => {
    const asked = await act(session(), [
      tool('use_ability', { character: 'Wren', ability: 'Bolt', danger: true }),
    ]);
    const t = await roll(asked.session, 18, [], [6, 1]);
    expect(t.session.party.wren!.conditions).toContain('unconscious');
    const refused = await act(t.session, [
      tool('use_ability', { character: 'Wren', ability: 'Bolt' }),
    ]);
    expect(refused.session.party.wren!.fatigue).toBe(1);
    const rested = await act(t.session, [tool('rest', { kind: 'short' })]);
    expect(rested.session.party.wren!.conditions).toEqual([]);
  });
  it('a corrupted place takes two rolls, the worse counts, and the Fatigue is tainted', async () => {
    const asked = await act(session(), [
      tool('use_ability', {
        character: 'Wren',
        ability: 'Bolt',
        danger: true,
        corrupted_place: true,
      }),
    ]);
    const first = await roll(asked.session, 3);
    expect(first.session.pending).toMatchObject({ kind: 'ability', firstRoll: 3 });
    const second = await roll(first.session, 19, [], [1, 1]);
    expect(told(second).join(' ')).toContain('Bolt misfires: Fizzle');
    expect(second.session.party.wren!.taintedFatigue).toBe(1);
  });
  it('with no free slot the player chooses what to put down', async () => {
    const full = session({ party: { wren: hero('Wren', { fatigue: 6 }) } });
    const refused = await act(full, [tool('use_ability', { character: 'Wren', ability: 'Bolt' })]);
    expect(refused.session.party.wren!.fatigue).toBe(6);
    const t = await act(
      full,
      [tool('use_ability', { character: 'Wren', ability: 'Bolt', drop: 'Rope' })],
      [1, 1],
    );
    expect(t.session.party.wren!.items.map((i) => i.name)).not.toContain('Rope');
    expect(told(t)[0]).toContain('Rope put down to make room');
  });
  it('an Ability the character does not have is refused', async () => {
    const t = await act(session(), [tool('use_ability', { character: 'Wren', ability: 'Vanish' })]);
    expect(told(t)).toEqual([]);
  });
  it('healing effects need an Ability that has just worked', async () => {
    const hurt = hero('Wren');
    hurt.hp.current = 1;
    hurt.attributes.str.current = 4;
    const tools = [
      tool('restore_attribute', { character: 'Wren', attribute: 'strength', die: '1d6' }),
      tool('restore_hp', { character: 'Wren' }),
    ];
    const s = session({ party: { wren: hurt } });
    expect((await act(s, tools)).session.party.wren).toEqual(hurt);
    const used = await act(
      s,
      [tool('use_ability', { character: 'Wren', ability: 'Bolt' }), ...tools],
      [1, 1, 3],
    );
    expect(used.session.party.wren!.attributes.str.current).toBe(7);
    expect(used.session.party.wren!.hp.current).toBe(4);
  });
});

describe('the order of a fight', () => {
  const two = { party: { wren: hero('Wren'), ash: hero('Ash') } };
  it('every player makes a Dexterity save; those who pass act first', async () => {
    const opened = await act(
      session(two),
      [tool('start_fight', { enemies: [{ creature: 'Wolf', count: 1 }] })],
      [101],
    );
    expect(opened.session.pending).toMatchObject({ kind: 'initiative', characterId: 'wren' });
    const first = await roll(opened.session, 5);
    expect(first.session.pending).toMatchObject({ kind: 'initiative', characterId: 'ash' });
    const second = await roll(first.session, 19);
    expect(told(second)).toContain('Round 1. Wren can act.');
    const out = await act(second.session, [
      tool('player_attack', { character: 'Ash', enemy: 'Wolf' }),
    ]);
    expect(out.session.pending).toBeNull();
  });
  it('if nobody passes, the enemies begin', async () => {
    const opened = await act(
      session(),
      [tool('start_fight', { enemies: [{ creature: 'Wolf', count: 1 }] })],
      [101],
    );
    const t = await roll(opened.session, 20);
    expect(told(t).at(-1)).toBe('Round 1. The enemies act.');
  });
  it('the round moves on by itself once everyone has acted, and enemies act once each', async () => {
    const start = await fighting({}, 2);
    const asked = await act(start, [tool('player_attack', { character: 'Wren', enemy: 'Wolf 1' })]);
    const attack = tool('enemy_attack', { enemies: ['Wolf 1', 'Wolf 2'], character: 'Wren' });
    const t = await roll(asked.session, 1, [attack, attack], [1, 2]);
    // Both roll, the higher counts, and nobody attacks twice.
    expect(t.session.party.wren!.hp.current).toBe(2);
    expect(t.session.fight).toMatchObject({ round: 2, turn: 'players' });
    expect(told(t).at(-1)).toBe('Round 2. Wren can act.');
  });
  it('enemies cannot attack in the players turn', async () => {
    const t = await act(await fighting(), [
      tool('enemy_attack', { enemies: ['Wolf'], character: 'Wren' }),
    ]);
    expect(t.session.party.wren!.hp.current).toBe(4);
  });
  it('a Strength save owed in the middle of a round does not stall the fight', async () => {
    const t = await act(
      await fighting(),
      [tool('next_turn'), tool('enemy_attack', { enemies: ['Wolf'], character: 'Wren' })],
      [6],
    );
    expect(t.session.pending).toMatchObject({ kind: 'strength-save' });
    const saved = await roll(t.session, 2);
    expect(saved.session.fight).toMatchObject({ round: 2, turn: 'players' });
  });
  it('enemies who attack only in the telling are made to attack', async () => {
    const start = await fighting();
    const asked = await act(start, [tool('player_attack', { character: 'Wren', enemy: 'Wolf' })]);
    const t = await runTurn(
      asked.session,
      { type: 'roll', value: 1 },
      scripted(
        reply([], 'The wolf springs at you.'),
        reply([tool('enemy_attack', { enemies: [{ name: 'Wolf' }], character: 'Wren' })]),
        reply([], 'Its teeth find your sleeve.'),
      ),
      sequenceRng([2]),
    );
    expect(t.session.party.wren!.hp.current).toBe(2);
    expect(t.session.fight).toMatchObject({ round: 2, turn: 'players' });
  });
  it('a character with critical damage cannot act until someone tends them', async () => {
    const down = { party: { wren: hero('Wren', { critical: true }), ash: hero('Ash') } };
    const t = await act(session(down), [
      tool('call_for_save', { character: 'Wren', attribute: 'dex', why: 'To crawl away.' }),
    ]);
    expect(t.session.pending).toBeNull();
  });
  it('only a Blast hits everyone, and it rolls for each', async () => {
    const drake = {
      name: 'Drake',
      hp: 5,
      armor: 0,
      str: 10,
      dex: 10,
      wil: 10,
      attack: 'fire (d6, blast)',
      damage: [6],
    };
    const t = await act(
      session({ ...two, creatures: [drake] }),
      [
        tool('start_fight', { enemies: [{ creature: 'Drake', count: 1 }], surprise: 'enemies' }),
        tool('enemy_attack', { enemies: ['Drake'], character: 'all' }),
      ],
      [101, 1, 2],
    );
    expect(t.session.party.wren!.hp.current).toBe(3);
    expect(t.session.party.ash!.hp.current).toBe(2);
    const wolves = await fighting(two);
    const no = await act(wolves, [
      tool('next_turn'),
      tool('enemy_attack', { enemies: ['Wolf'], character: 'all' }),
    ]);
    expect(no.session.party.wren!.hp.current).toBe(4);
  });
  it('when the last enemy falls the fight is over, with no more to roll', async () => {
    const asked = await act(await fighting(), [
      tool('player_attack', { character: 'Wren', enemy: 'Wolf', modifier: 'enhanced' }),
    ]);
    const enemy = asked.session.fight!.combatants.find((c) => c.side === 'enemy')!;
    enemy.str = 1;
    const t = await roll(asked.session, 12, [tool('check_morale')]);
    expect(t.session.fight).toBeNull();
    expect(told(t).at(-1)).toBe('Every enemy is down. The fight is over.');
  });
  it('a stunt that needs a save uses up the turn', async () => {
    const asked = await act(await fighting(), [
      tool('call_for_save', { character: 'Wren', attribute: 'strength', why: 'To shove it.' }),
    ]);
    const t = await roll(asked.session, 2);
    expect(t.session.fight!.turn).toBe('enemies');
  });
  it('impaired attacks roll a d4 and enhanced ones a d12', async () => {
    for (const [modifier, sides] of [
      ['impaired', 4],
      ['enhanced', 12],
    ] as const) {
      const t = await act(await fighting(), [
        tool('player_attack', { character: 'Wren', enemy: 'Wolf', modifier }),
      ]);
      expect(t.session.pending).toMatchObject({ sides });
    }
  });
  it('reads every way a creature can attack', () => {
    expect(attackOptions('sword (d8) or bow (d6)').map((o) => o.dice)).toEqual([[8], [6]]);
    expect(attackOptions('claws (d8+d8: roll both, use the higher)')[0]!.dice).toEqual([8, 8]);
    expect(attackOptions('fire (d6, blast)')[0]!.blast).toBe(true);
  });
});

describe('the telling', () => {
  const heard = 'He lifts his lantern and studies you. "Two coins a head," he says at last.';
  const after = session({
    exchanges: [
      { who: 'Wren', text: 'What does it cost?' },
      { who: 'Warden', text: heard },
    ],
  });
  it('is not one the players have just heard: it is sent back for something new', async () => {
    const t = await runTurn(
      after,
      { type: 'say', characterId: 'wren', who: 'Wren', text: 'Did you cut the ropes?' },
      scripted(reply([], heard), reply([], 'The lantern dips. He does not say no.')),
      sequenceRng([]),
    );
    expect(t.events[0]).toMatchObject({ text: 'The lantern dips. He does not say no.' });
    expect(t.modelCalls).toBe(2);
  });
  it('may repeat a phrase: only a telling that is mostly old is sent back', () => {
    expect(saidBefore(heard, after.exchanges)).toBe(true);
    expect(
      saidBefore(
        'He lifts his lantern and studies you. His hand is shaking now. "My granddaughter lives there."',
        after.exchanges,
      ),
    ).toBe(false);
  });
  it('comes with suggestions that are never cut through a word', () => {
    const long =
      'Ask the ferryman what the crossing costs and how long the ferry takes to reach the far side of the river';
    const [cut] = parseReply(
      JSON.stringify({ narration: 'x', tools: [], suggestions: [long] }),
    )!.suggestions;
    expect(cut!.length).toBeLessThanOrEqual(91);
    expect(long).toContain(cut!.replace('…', ' '));
  });
});

describe('rest and recovery', () => {
  const worn = () => {
    const c = hero('Wren', { fatigue: 2 });
    c.hp.current = 1;
    c.attributes.str.current = 5;
    return c;
  };
  it('a short rest returns HP, a safe night clears Fatigue, a week restores attributes', async () => {
    const after = async (args: object) =>
      (await act(session({ party: { wren: worn() } }), [tool('rest', args)])).session.party.wren!;
    const short = await after({ kind: 'short' });
    expect([short.hp.current, short.fatigue, short.attributes.str.current]).toEqual([4, 2, 5]);
    const night = await after({ kind: 'night' });
    expect([night.hp.current, night.fatigue, night.attributes.str.current]).toEqual([4, 0, 5]);
    const unsafe = await after({ kind: 'night', safe: false });
    expect(unsafe.fatigue).toBe(2);
    const week = await after({ kind: 'week' });
    expect(week.attributes.str.current).toBe(9);
  });
  it('there is no resting in a fight', async () => {
    const t = await act(await fighting({ party: { wren: worn() } }), [
      tool('rest', { kind: 'short' }),
    ]);
    expect(t.session.party.wren!.hp.current).toBe(1);
  });
  it('an afflicted character makes the daily save at the end of a night', async () => {
    const c = hero('Wren', { corruption: { afflicted: true, failedSaves: 0 } });
    const t = await act(session({ party: { wren: c } }), [tool('rest', { kind: 'night' })]);
    const pending = t.session.pending as Pending;
    expect(pending.kind).toBe('corruption');
    const failed = await roll(t.session, 20, [], [1]);
    expect(failed.session.party.wren!.corruption.failedSaves).toBe(1);
    const haven = await act(session({ party: { wren: c } }), [
      tool('rest', { kind: 'night', haven: true }),
    ]);
    expect(haven.session.pending).toBeNull();
    expect(haven.session.party.wren!.corruption.afflicted).toBe(false);
  });
  it('someone with critical damage can be tended', async () => {
    const t = await act(session({ party: { wren: hero('Wren', { critical: true }) } }), [
      tool('stabilize', { character: 'Wren' }),
    ]);
    expect(t.session.party.wren!.critical).toBe(false);
  });
  it('a Tier needs a milestone in the same reply', async () => {
    const award = tool('award_tier', { character: 'Wren' });
    expect((await act(session(), [award])).session.party.wren!.tier).toBe(1);
    const t = await act(session(), [
      tool('add_beat', { text: 'The bell rang at last.', milestone: true }),
      award,
      award,
    ]);
    expect(t.session.party.wren!.tier).toBe(2);
  });
});
