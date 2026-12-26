import {
  BANDS,
  TURN_LABEL,
  abilityLimit,
  abilityOf,
  addEnemies,
  applyDoomedReward,
  applyScar,
  applyWardenAction,
  armorValue,
  attackDie,
  awardTier,
  catchCorruption,
  checkSave,
  corruptionDailySave,
  damageEnemy,
  data,
  enemyStrengthSave,
  freeSlots,
  moraleWillpower,
  nextTurn,
  nightRest,
  reactionFor,
  resolveMorale,
  resolveStrengthSave,
  restAtHaven,
  restoreAttribute,
  scarNeeds,
  setBand,
  setEarly,
  shortRest,
  stabilize,
  startFight,
  status,
  syncParty,
  useAbility,
  weekRest,
  RulesError,
  type AttributeKey,
  type Character,
  type CreatureStats,
  type Die,
  type Fight,
  type Rng,
  type WardenAction,
} from '@waymark/rules';
import { INSTRUCTIONS } from './instructions';

/**
 * The AI Warden's engine. The model tells the story and asks for things to
 * happen; everything that changes the game happens here, through the rules
 * library. This file knows nothing about the database or the network: it
 * takes a session and a turn, and returns the new session and what happened.
 * That is what makes the rule "the model cannot change state any other way"
 * something a test can prove.
 */

export interface Message {
  role: 'system' | 'user' | 'assistant';
  content: string;
}
export type WardenModel = (messages: Message[]) => Promise<{ text: string; cost?: number }>;

export interface CardInfo {
  id: string;
  kind: string;
  name: string;
  text: string;
  /** What only the Warden knows. */
  notes: string;
  status: 'planned' | 'met' | 'changed' | 'gone';
}

/** A roll the game is waiting on a player for. */
export interface Pending {
  kind: 'save' | 'strength-save' | 'damage' | 'initiative' | 'ability' | 'corruption';
  characterId: string;
  sides: 20 | 4 | 6 | 8 | 10 | 12;
  /** Shown to the player before they roll: what it is for, and what is at stake. */
  label: string;
  attribute?: AttributeKey;
  enemyId?: string;
  /** What the damage comes from, if not a weapon: an Ability that has already worked. */
  source?: string;
  abilityId?: string;
  /** In a corrupted place two rolls are made and the worse counts. This is the first of them. */
  corrupted?: boolean;
  firstRoll?: number;
  /** What to put down if the Fatigue has nowhere to go. */
  dropItemIds?: string[];
}

export interface Exchange {
  who: string;
  text: string;
}

export interface Session {
  brief: { setting: string; mission: string };
  party: Record<string, Character>;
  cards: CardInfo[];
  /** Recent story beats, oldest first. */
  beats: string[];
  scene: { summary: string; dangers: string[] };
  fight: Fight | null;
  /** Creatures the Warden may put in a fight, beyond the rulebook's own. */
  creatures: (CreatureStats & { damage: number[]; dex?: number })[];
  /** The last few things said, oldest first. */
  exchanges: Exchange[];
  pending: Pending | null;
  /** Rolls that must follow the pending one, such as a second character's Strength save. */
  queued?: Pending[];
  /** Who has already acted in this part of the round, by combatant id. */
  acted?: string[];
}

/** One change the rules made to a sheet, kept so it can be made again on a newer copy. */
export interface SheetChange {
  characterId: string;
  apply: (sheet: Character) => Character;
}

export type Event =
  | { kind: 'narration'; text: string; suggestions: string[] }
  | { kind: 'result'; text: string }
  | { kind: 'ask-roll'; pending: Pending }
  | { kind: 'beat'; text: string; milestone: boolean }
  | { kind: 'reveal-card'; cardId: string }
  | { kind: 'propose-card'; card: { kind: string; name: string; text: string } };

export type TurnInput =
  | { type: 'say'; characterId: string | null; who: string; text: string }
  | { type: 'roll'; value: number }
  /** Nobody has said anything yet: the Warden opens the scene. */
  | { type: 'open' };

export interface TurnResult {
  session: Session;
  events: Event[];
  /** Every change to a sheet, in order. `session.party` already has them. */
  changes: SheetChange[];
  cost: number;
  modelCalls: number;
}

interface ToolCall {
  name: string;
  args: Record<string, unknown>;
}
interface Reply {
  narration: string;
  tools: ToolCall[];
  suggestions: string[];
}

const MAX_STEPS = 3;
const MAX_TOOLS = 8;
const KEEP_EXCHANGES = 8;
const DICE = [4, 6, 8, 10, 12];
const ATTRIBUTES: Record<string, AttributeKey> = {
  str: 'str',
  strength: 'str',
  dex: 'dex',
  dexterity: 'dex',
  wil: 'wil',
  willpower: 'wil',
};
const NAMES: Record<AttributeKey, string> = { str: 'Strength', dex: 'Dexterity', wil: 'Willpower' };

const clip = (value: unknown, max: number): string =>
  typeof value === 'string' ? value.replace(/[<>]/g, '').trim().slice(0, max) : '';

/** The dice in an attack's description, for each way of making it: "sword (d8) or bow (d6)" is two ways. */
export function attackOptions(attack: string): { text: string; dice: Die[]; blast: boolean }[] {
  return attack.split(/\s+or\s+/i).map((text) => {
    const dice = [...text.matchAll(/d(\d+)/g)]
      .map((m) => Number(m[1]))
      .filter((d): d is Die => DICE.includes(d));
    return { text, dice: dice.length ? dice : [6], blast: /blast/i.test(text) };
  });
}

/** Whether a character can do anything at all just now. */
const canAct = (c: Character): boolean =>
  status(c) === 'ok' && !c.conditions.includes('unconscious');
/** What stops a character from acting, in a word. */
const conditionOf = (c: Character): string =>
  status(c) !== 'ok'
    ? status(c)
    : c.conditions.includes('unconscious')
      ? 'unconscious'
      : c.deprived
        ? 'deprived'
        : 'fine';

/** Whose turn it is in a fight, and who has not acted yet. */
function waitingToAct(session: Session): { side: 'party' | 'enemy'; ids: string[] } {
  const fight = session.fight!;
  const acted = new Set(session.acted ?? []);
  if (fight.turn === 'enemies') {
    return {
      side: 'enemy',
      ids: fight.combatants
        .filter((c) => c.side === 'enemy' && !c.down && !acted.has(c.id))
        .map((c) => c.id),
    };
  }
  return {
    side: 'party',
    ids: fight.combatants
      .filter((c) => {
        const sheet = session.party[c.id];
        if (c.side !== 'party' || !sheet || !canAct(sheet) || acted.has(c.id)) return false;
        return fight.turn === 'players' || (fight.turn === 'early') === c.early;
      })
      .map((c) => c.id),
  };
}

/** Cuts a line at a word, never through one. */
function shorten(text: string, max: number): string {
  if (text.length <= max) return text;
  return `${text.slice(0, max).replace(/\s+\S*$/, '')}…`;
}

const sentencesOf = (text: string): string[] =>
  text
    .split(/(?<=[.!?]["”]?)\s+/)
    .map((s) =>
      s
        .toLowerCase()
        .replace(/[^a-z0-9 ]/g, '')
        .trim(),
    )
    .filter((s) => s.split(' ').length >= 4);

/**
 * Whether a telling is mostly one the players have already heard. A model
 * shown its own last answer sometimes gives it again, word for word, just
 * when a player has said the thing that matters.
 */
export function saidBefore(narration: string, exchanges: Exchange[]): boolean {
  const told = new Set(
    exchanges.filter((e) => e.who === 'Warden').flatMap((e) => sentencesOf(e.text)),
  );
  const now = sentencesOf(narration);
  return now.length > 0 && now.filter((s) => told.has(s)).length / now.length >= 0.5;
}

/** Reads the model's reply. Anything that is not the agreed shape is refused. */
export function parseReply(text: string): Reply | null {
  const trimmed = text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```$/, '')
    .trim();
  let raw: unknown;
  try {
    raw = JSON.parse(trimmed);
  } catch {
    return null;
  }
  const r = raw as { narration?: unknown; tools?: unknown; suggestions?: unknown };
  if (!r || typeof r.narration !== 'string') return null;
  const tools = Array.isArray(r.tools) ? r.tools : [];
  const calls: ToolCall[] = [];
  for (const t of tools.slice(0, MAX_TOOLS)) {
    const call = t as { name?: unknown; args?: unknown };
    if (typeof call?.name !== 'string') return null;
    calls.push({
      name: call.name,
      args: (call.args && typeof call.args === 'object' ? call.args : {}) as Record<
        string,
        unknown
      >,
    });
  }
  const suggestions = Array.isArray(r.suggestions)
    ? r.suggestions
        .map((s) => shorten(clip(s, 300), 90))
        .filter(Boolean)
        .slice(0, 4)
    : [];
  return { narration: clip(r.narration, 1800), tools: calls, suggestions };
}

/** What the model is shown of the game: enough to tell the story, and nothing it could not act on. */
export function describeSession(session: Session): Record<string, unknown> {
  return {
    brief: session.brief,
    party: Object.entries(session.party).map(([id, c]) => ({
      id,
      name: c.name,
      hp: `${c.hp.current} of ${c.hp.full}`,
      strength: `${c.attributes.str.current} of ${c.attributes.str.full}`,
      dexterity: `${c.attributes.dex.current} of ${c.attributes.dex.full}`,
      willpower: `${c.attributes.wil.current} of ${c.attributes.wil.full}`,
      armor: armorValue(c),
      condition: conditionOf(c),
      tier: c.tier,
      fatigue: c.fatigue + c.taintedFatigue,
      freeSlots: Math.max(0, freeSlots(c)),
      ...(c.corruption.afflicted ? { corruption: 'afflicted' } : {}),
      abilities: c.abilities.map((ability) => {
        const known = abilityOf(c, ability);
        return known ? `${known.name}: ${known.text}` : ability;
      }),
      carrying: c.items.map((i) => i.name),
    })),
    scene: session.scene,
    fight: session.fight
      ? {
          round: session.fight.round,
          turn: TURN_LABEL[session.fight.turn],
          stillToAct: waitingToAct(session).ids.map(
            (id) => session.fight!.combatants.find((c) => c.id === id)!.name,
          ),
          distances: Object.fromEntries(
            session.fight.combatants.filter((c) => !c.down).map((c) => [c.name, c.band]),
          ),
          enemies: session.fight.combatants
            .filter((c) => c.side === 'enemy')
            .map((e) => ({
              id: e.id,
              name: e.name,
              hp: e.hp,
              strength: e.str,
              armor: e.armor,
              attack: e.attack,
              down: e.down,
            })),
        }
      : null,
    creatures: [...data.creatures.map((c) => c.name), ...session.creatures.map((c) => c.name)],
    cards: session.cards.map((c) => ({
      id: c.id,
      kind: c.kind,
      name: c.name,
      status: c.status,
      text: c.text,
      secret: c.notes,
    })),
    recentBeats: session.beats.slice(-15),
    conversation: session.exchanges,
  };
}

/** Numbers written as digits in the text. */
const numbersIn = (text: string): string[] => text.match(/\d+/g) ?? [];

/**
 * Narration may state a number only if the rules produced it this turn, or
 * it was already in what the model was shown. Returns the numbers that have
 * no such source.
 */
export function inventedNumbers(narration: string, sources: string[]): string[] {
  const known = new Set(sources.flatMap(numbersIn));
  return numbersIn(narration).filter((n) => !known.has(n));
}

class Refused extends Error {}

/** Runs the model's tool requests through the rules. This is the only code that changes a session. */
class Table {
  results: string[] = [];
  events: Event[] = [];
  changes: SheetChange[] = [];
  /** Characters who failed a save at the start of this turn: they were warned, and it went badly. */
  private warned = new Set<string>();
  private harmed = new Set<string>();
  /** Characters whose Ability has just worked, so its effect may now be applied. */
  private power = new Set<string>();
  private dangersAtStart: number;

  constructor(
    public session: Session,
    private rng: Rng,
  ) {
    this.dangersAtStart = session.scene.dangers.length;
  }

  private say(text: string) {
    this.results.push(text);
    this.events.push({ kind: 'result', text });
  }

  private character(ref: unknown): [string, Character] {
    const key = clip(ref, 80).toLowerCase();
    const found = Object.entries(this.session.party).find(
      ([id, c]) => id.toLowerCase() === key || c.name.toLowerCase() === key,
    );
    if (!found) throw new Refused(`There is no character "${clip(ref, 40)}" in the party.`);
    return found;
  }

  private enemy(given: unknown) {
    // The model sometimes writes {"name": "Bandit 1"} where the name alone was asked for.
    const ref = given && typeof given === 'object' ? (given as { name?: unknown }).name : given;
    const key = clip(ref, 80).toLowerCase();
    const found = this.session.fight?.combatants.find(
      (c) => c.side === 'enemy' && (c.id.toLowerCase() === key || c.name.toLowerCase() === key),
    );
    if (!found) throw new Refused(`There is no enemy "${clip(ref, 40)}" in this fight.`);
    return found;
  }

  private ask(pending: Pending) {
    // One roll at a time: another that must be made waits its turn, and is never dropped.
    if (this.session.pending) {
      this.session.queued = [...(this.session.queued ?? []), pending];
      return;
    }
    this.session.pending = pending;
    this.events.push({ kind: 'ask-roll', pending });
  }

  /** Asks for the next roll that was waiting, if its character can still make it. */
  askNext() {
    while (!this.session.pending && this.session.queued?.length) {
      const [next, ...rest] = this.session.queued;
      this.session.queued = rest;
      const c = this.session.party[next!.characterId];
      if (c && status(c) !== 'dead') this.ask(next!);
    }
  }

  /** Changes a sheet, and remembers how, so the change can be made again on a newer copy. */
  private change(characterId: string, apply: (sheet: Character) => Character) {
    this.session.party[characterId] = apply(this.session.party[characterId]!);
    this.changes.push({ characterId, apply });
  }

  /** Applies one of the Warden's ordinary actions, and tells the table what it did. */
  private act(characterId: string, action: WardenAction) {
    const r = applyWardenAction(this.session.party[characterId]!, action);
    this.change(characterId, (sheet) => applyWardenAction(sheet, action).character);
    return r;
  }

  private mustBeAlive(c: Character) {
    if (['dead', 'lost'].includes(status(c))) throw new Refused(`${c.name} is dead or lost.`);
  }

  /** Adds dice up here: nobody's word is taken for a total. */
  private sum(count: number, sides: number): number {
    return Array.from({ length: count }, () => this.rng(sides)).reduce((a, b) => a + b, 0);
  }

  /** The die the model named, if the game has it. */
  private die(value: unknown): Die {
    // "d6" and "1d6" mean the same as 6.
    const die = Number(String(value).trim().replace(/^1?d/i, ''));
    if (!DICE.includes(die))
      throw new Refused('"die" must be 4, 6, 8, 10 or 12. The app rolls it.');
    return die as Die;
  }

  private rolled(dice: Die[], modifier: unknown): number {
    const changed = modifier === 'impaired' || modifier === 'enhanced';
    const used = changed ? [attackDie(dice[0]!, modifier)] : dice;
    return Math.max(...used.map((d) => this.rng(d)));
  }

  /** Every enemy still standing that the model named: one, several, or "all". */
  private enemies(ref: unknown) {
    if (ref === 'all')
      return (this.session.fight?.combatants ?? []).filter((c) => c.side === 'enemy' && !c.down);
    const found = (Array.isArray(ref) ? ref.slice(0, 12) : [ref]).map((one) => this.enemy(one));
    const standing = found.filter((e) => !e.down);
    if (standing.length === 0) throw new Refused(`${found[0]?.name ?? 'That enemy'} is down.`);
    return standing;
  }

  /** The characters the model named, or the whole party. The dead are left out. */
  private characters(ref: unknown): string[] {
    const ids =
      ref === undefined || ref === 'all'
        ? Object.keys(this.session.party)
        : (Array.isArray(ref) ? ref : [ref]).map((one) => this.character(one)[0]);
    return [...new Set(ids)].filter(
      (id) => !['dead', 'lost'].includes(status(this.session.party[id]!)),
    );
  }

  /** Damage to an enemy, its Strength save, and a word if morale is due. */
  private strike(enemyId: string, amount: number, lead: string) {
    const hit = damageEnemy(this.session.fight!, enemyId, amount);
    this.session.fight = hit.fight;
    this.say(`${lead}${hit.text}`);
    if (hit.fight.combatants.find((e) => e.id === enemyId)!.saveDue) {
      // Enemies' dice are the Warden's, so the app rolls them.
      const save = enemyStrengthSave(hit.fight, enemyId, this.rng(20));
      this.session.fight = save.fight;
      this.say(save.text);
    }
    if (this.session.fight!.combatants.every((c) => c.side !== 'enemy' || c.down)) {
      this.endFight('Every enemy is down. The fight is over.');
      return;
    }
    if (this.session.fight?.morale)
      this.results.push(`Morale is due: ${this.session.fight.morale} Use check_morale.`);
  }

  private endFight(text: string) {
    const s = this.session;
    s.fight = null;
    s.acted = [];
    s.queued = (s.queued ?? []).filter((p) => p.kind !== 'initiative');
    if (s.pending?.kind === 'initiative') s.pending = null;
    this.say(text);
  }

  // ---- Whose turn it is ----

  /** Moves the round on, past anybody who has nobody to act. */
  private advance() {
    const s = this.session;
    for (let i = 0; i < 4; i++) {
      s.fight = nextTurn(s.fight!);
      s.acted = [];
      if (waitingToAct(s).ids.length > 0) break;
    }
    this.sayTurn();
  }

  private sayTurn() {
    const fight = this.session.fight!;
    this.say(
      fight.turn === 'enemies'
        ? `Round ${fight.round}. The enemies act.`
        : `Round ${fight.round}. ${waitingToAct(this.session)
            .ids.map((id) => this.session.party[id]!.name)
            .join(' and ')} can act.`,
    );
  }

  /** Notes that someone has acted, and moves on once their whole side has. */
  private hasActed(ids: string[]) {
    const s = this.session;
    if (!s.fight) return;
    s.acted = [...new Set([...(s.acted ?? []), ...ids])];
    const everyEnemyDown = s.fight.combatants.every((c) => c.side !== 'enemy' || c.down);
    if (!everyEnemyDown && !s.pending && waitingToAct(s).ids.length === 0) this.advance();
  }

  /** Refuses an action out of turn, so that nobody acts twice while others wait. */
  private mustHaveTurn(id: string, name: string) {
    const s = this.session;
    if (!s.fight) return;
    const waiting = waitingToAct(s);
    if (waiting.ids.includes(id)) return;
    const names = waiting.ids.map((w) => s.fight!.combatants.find((c) => c.id === w)!.name);
    throw new Refused(
      `It is not ${name}'s turn. ${TURN_LABEL[s.fight.turn]} act now; still to act: ${names.join(', ') || 'nobody'}. When they are done or do nothing, call next_turn.`,
    );
  }

  /** After the opening saves: those who passed go first, then the enemies. */
  private openRound() {
    const s = this.session;
    if (!s.fight || s.fight.round !== 1 || s.fight.turn !== 'early') return;
    this.results.push('Nobody has struck a blow yet, whatever they said they would do.');
    if (waitingToAct(s).ids.length === 0) this.advance();
    else this.sayTurn();
  }

  /** Damage to a character, and whatever follows from it. */
  hurt(id: string, amount: number, why: string) {
    const r = this.act(id, { type: 'damage', amount });
    this.say(`${why ? `${why}: ` : ''}${r.text}`);
    if (r.followUps.includes('scar')) this.scar(id);
    if (r.followUps.includes('strength-save')) {
      const c = this.session.party[id]!;
      this.ask({
        kind: 'strength-save',
        characterId: id,
        sides: 20,
        label: `${c.name} has lost Strength. Roll ${c.attributes.str.current} or less to stay up.`,
      });
    }
  }

  /** HP reached exactly 0: a Scar. The table and its dice are rolled here. */
  private scar(id: string) {
    const roll = this.rng(12);
    const needs = scarNeeds(roll);
    const rolls = {
      ...(needs.d6 ? { d6: this.rng(6) } : {}),
      ...(needs.total ? { total: this.sum(needs.total.count, needs.total.sides) } : {}),
      ...(needs.d20 ? { d20: this.rng(20) } : {}),
    };
    this.change(id, (sheet) => applyScar(sheet, roll, rolls));
    const c = this.session.party[id]!;
    const entry = data.scars[roll - 1]!;
    this.say(`${c.name} is at 0 HP and takes a Scar: ${entry.name}. ${entry.text}`);
  }

  run(call: ToolCall): void {
    const a = call.args;
    const s = this.session;
    switch (call.name) {
      case 'call_for_save': {
        const [id, c] = this.character(a.character);
        const attribute = ATTRIBUTES[clip(a.attribute, 12).toLowerCase()];
        const why = clip(a.why, 200);
        if (!attribute) throw new Refused('A save is against Strength, Dexterity or Willpower.');
        if (!why)
          throw new Refused('Say what the save is for and what happens on a failure, in "why".');
        if (s.pending)
          throw new Refused('One roll at a time: wait for the roll already asked for.');
        this.mustBeAlive(c);
        if (!canAct(c))
          throw new Refused(
            `${c.name} cannot act: ${conditionOf(c)}. Someone must help them first. Say so kindly.`,
          );
        this.ask({
          kind: 'save',
          characterId: id,
          attribute,
          sides: 20,
          label: `${c.name}: ${NAMES[attribute]} save. ${why} Roll ${c.attributes[attribute].current} or less.`,
        });
        this.results.push(`Waiting for ${c.name}'s ${NAMES[attribute]} save.`);
        return;
      }
      case 'deal_damage': {
        const [id, c] = this.character(a.character);
        const die = this.die(a.die);
        if (this.harmed.has(id)) throw new Refused(`${c.name} has already been harmed this turn.`);
        this.mustBeAlive(c);
        // A save decides whether harm comes at all, so harm cannot arrive before the roll.
        if (s.pending?.kind === 'save' && s.pending.characterId === id)
          throw new Refused(`Wait for ${c.name}'s save. What follows depends on the roll.`);
        // No harm without a warning: outside a fight, a danger must have been
        // described before this turn, or a save against it failed.
        if (!s.fight && this.dangersAtStart === 0 && !this.warned.has(id)) {
          throw new Refused(
            'No harm without a warning. Describe the danger, record it with update_scene, and let the players choose. Or call for a save first.',
          );
        }
        this.harmed.add(id);
        this.hurt(id, this.rng(die), clip(a.why, 120));
        return;
      }
      case 'enemy_attack': {
        const attackers = this.enemies(a.enemies ?? a.enemy);
        const fight = s.fight!;
        if (fight.turn !== 'enemies') {
          const waiting = waitingToAct(s).ids.map((id) => s.party[id]!.name);
          throw new Refused(
            `It is the players' turn: ${waiting.join(' and ')} may still act. When they have, call next_turn, then have the enemies attack.`,
          );
        }
        const again = attackers.find((e) => s.acted?.includes(e.id));
        if (again) throw new Refused(`${again.name} has already acted this round.`);
        const wanted = clip(a.attack, 40).toLowerCase();
        const chosen = attackers.map((e) => {
          const options = attackOptions(e.attack);
          return (
            options.find((o) => wanted && o.text.toLowerCase().includes(wanted)) ?? options[0]!
          );
        });
        const everyone = a.character === 'all';
        if (everyone && !chosen.every((o) => o.blast))
          throw new Refused('Only a Blast attack hits everyone. Name one character.');
        const targets = everyone ? this.characters('all') : [this.character(a.character)[0]];
        for (const id of targets) {
          const c = s.party[id]!;
          this.mustBeAlive(c);
          if (this.harmed.has(id))
            throw new Refused(
              `${c.name} has already been harmed this turn. Name every attacker in one call: they roll together and the highest counts.`,
            );
        }
        const names = attackers.map((e) => e.name).join(' and ');
        for (const id of targets) {
          this.harmed.add(id);
          this.hurt(
            id,
            this.rolled(
              chosen.flatMap((o) => o.dice),
              a.modifier,
            ),
            `${names} ${attackers.length > 1 ? 'attack' : 'attacks'} ${s.party[id]!.name}`,
          );
        }
        this.hasActed(attackers.map((e) => e.id));
        return;
      }
      case 'player_attack': {
        const [id, c] = this.character(a.character);
        const enemy = this.enemy(a.enemy);
        if (!canAct(c)) throw new Refused(`${c.name} is in no state to attack.`);
        if (enemy.down) throw new Refused(`${enemy.name} is already down.`);
        if (s.pending)
          throw new Refused('One roll at a time: wait for the roll already asked for.');
        this.mustHaveTurn(id, c.name);
        const named = clip(a.weapon, 40).toLowerCase();
        const weapons = c.items.filter((i) => i.kind === 'weapon' && i.damage);
        const weapon =
          weapons.find((i) => named && i.name.toLowerCase() === named) ??
          weapons.sort(
            (x, y) =>
              (x.place === 'hand' ? -1 : 0) - (y.place === 'hand' ? -1 : 0) ||
              y.damage! - x.damage!,
          )[0];
        const modifier =
          a.modifier === 'impaired' || a.modifier === 'enhanced' ? a.modifier : 'normal';
        const sides = attackDie(weapon?.damage ?? 4, modifier);
        this.ask({
          kind: 'damage',
          characterId: id,
          enemyId: enemy.id,
          sides,
          label: `${c.name} attacks ${enemy.name} with ${weapon?.name ?? 'bare hands'}${modifier === 'normal' ? '' : `, ${modifier}`}. Roll d${sides} for damage.`,
        });
        this.results.push(`Waiting for ${c.name}'s damage roll.`);
        return;
      }
      case 'restore_hp': {
        const [id] = this.character(a.character);
        // Second Wind and the like: an Ability that has just worked may do it at any time.
        if (this.power.size === 0) {
          if (s.fight) throw new Refused('Nobody rests in the middle of a fight. End it first.');
          throw new Refused('HP comes back with rest. Use the rest tool.');
        }
        const r = this.act(id, { type: 'heal', hp: true });
        this.say(r.text);
        return;
      }
      case 'use_ability': {
        const [id, c] = this.character(a.character);
        const wanted = clip(a.ability, 60).toLowerCase();
        const abilityId = c.abilities.find(
          (x) => x.toLowerCase() === wanted || abilityOf(c, x)?.name.toLowerCase() === wanted,
        );
        if (!abilityId)
          throw new Refused(`${c.name} does not have the Ability "${clip(a.ability, 40)}".`);
        const name = abilityOf(c, abilityId)?.name ?? abilityId;
        if (!canAct(c)) throw new Refused(`${c.name} is in no state to use an Ability.`);
        if (s.pending)
          throw new Refused('One roll at a time: wait for the roll already asked for.');
        this.mustHaveTurn(id, c.name);
        const droppable = c.items.filter((i) => i.slots > 0);
        const dropName = clip(a.drop, 40).toLowerCase();
        const drop = droppable.find((i) => i.name.toLowerCase() === dropName);
        if (freeSlots(c) < 1 && droppable.length > 0 && !drop) {
          throw new Refused(
            `${c.name} has no free slot, and an Ability adds 1 Fatigue. Ask which item they put down, then call this again with "drop": the item's name.`,
          );
        }
        // A misfire may add a second Fatigue. If that needs room too, the last thing in the pack goes.
        const spare = [...droppable].reverse().find((i) => i !== drop && i.place === 'pack');
        const ask: Pending = {
          kind: 'ability',
          characterId: id,
          sides: 20,
          abilityId,
          corrupted: a.corrupted_place === true,
          dropItemIds: [drop, spare ?? droppable.find((i) => i !== drop)].flatMap((i) =>
            i ? [i.id] : [],
          ),
          label: `${c.name} uses ${name} in danger: Willpower save. Fail, and it misfires. Roll ${c.attributes.wil.current} or less.`,
        };
        // A fight is always danger, and so is being deprived, whatever the model says.
        if (s.fight || c.deprived || a.danger === true) {
          this.ask(ask);
          this.results.push(`Waiting for ${c.name}'s Willpower save.`);
        } else this.unleash(ask, []);
        return;
      }
      case 'harm_enemy': {
        if (!s.fight) throw new Refused('There is no fight.');
        const targets = this.enemies(a.enemies ?? a.enemy);
        const die = this.die(a.die);
        const why = clip(a.why, 80) || 'The blow lands';
        if (a.by !== undefined && targets.length === 1 && !s.pending) {
          const [id, c] = this.character(a.by);
          if (!this.power.has(id))
            throw new Refused(
              `${c.name} attacks with player_attack, or with an Ability that worked.`,
            );
          this.ask({
            kind: 'damage',
            characterId: id,
            enemyId: targets[0]!.id,
            sides: die,
            source: why,
            label: `${c.name}: ${why}. Roll d${die} for damage to ${targets[0]!.name}.`,
          });
          this.results.push(`Waiting for ${c.name}'s damage roll.`);
          return;
        }
        for (const e of targets) this.strike(e.id, this.rng(die), `${why}: `);
        return;
      }
      case 'enemy_save': {
        const e = this.enemy(a.enemy);
        const attribute = ATTRIBUTES[clip(a.attribute, 12).toLowerCase()];
        if (attribute !== 'str' && attribute !== 'wil' && attribute !== 'dex')
          throw new Refused('A save is against Strength, Dexterity or Willpower.');
        const dex = [...data.creatures, ...s.creatures].find((c) => e.name.startsWith(c.name)) as
          { dex?: number } | undefined;
        const score = attribute === 'dex' ? (dex?.dex ?? 10) : e[attribute];
        const passed = checkSave(score, this.rng(20));
        this.say(`${e.name} makes a ${NAMES[attribute]} save: ${passed ? 'passed' : 'failed'}.`);
        return;
      }
      case 'restore_attribute': {
        if (this.power.size === 0)
          throw new Refused(
            'Lost points come back with a week of rest, or an Ability that worked.',
          );
        const [id, c] = this.character(a.character);
        const attribute = ATTRIBUTES[clip(a.attribute, 12).toLowerCase()];
        if (!attribute) throw new Refused('Name Strength, Dexterity or Willpower.');
        const amount = this.rng(this.die(a.die));
        this.change(id, (sheet) => restoreAttribute(sheet, attribute, amount));
        this.say(
          `${c.name} gets back up to ${amount} ${NAMES[attribute]}: now ${s.party[id]!.attributes[attribute].current} of ${c.attributes[attribute].full}.`,
        );
        return;
      }
      case 'rest': {
        if (s.fight) throw new Refused('Nobody rests in the middle of a fight. End it first.');
        if (s.pending) throw new Refused('Wait for the roll already asked for.');
        const kind = ['short', 'night', 'week'].find((k) => clip(a.kind, 20).includes(k)) ?? '';
        const haven = a.haven === true;
        const inCorruptedPlace = a.corrupted_place === true;
        const how = (sheet: Character): Character => {
          if (kind === 'short') return shortRest(sheet, { inCorruptedPlace });
          const slept =
            kind === 'week'
              ? weekRest(sheet)
              : nightRest(sheet, { safe: a.safe !== false, inCorruptedPlace });
          return haven ? restAtHaven(slept) : slept;
        };
        if (!kind) throw new Refused('"kind" must be short, night or week.');
        for (const id of this.characters(a.character)) {
          // A new day: lasting corruption gnaws, unless a haven is about to cure it.
          if (kind !== 'short' && !haven && s.party[id]!.corruption.afflicted) {
            this.ask({
              kind: 'corruption',
              characterId: id,
              sides: 20,
              label: `${s.party[id]!.name}: daily Willpower save against corruption. Three failures burn something away for good. Roll ${s.party[id]!.attributes.wil.current} or less.`,
            });
          }
          this.change(id, how);
          const c = s.party[id]!;
          this.say(
            `${c.name} rests. HP ${c.hp.current} of ${c.hp.full}, Fatigue ${c.fatigue + c.taintedFatigue}.${c.deprived ? ' Still deprived, so nothing comes back until the need is met.' : ''}`,
          );
        }
        return;
      }
      case 'stabilize': {
        const [id, c] = this.character(a.character);
        if (!c.critical) throw new Refused(`${c.name} does not have critical damage.`);
        this.change(id, stabilize);
        this.say(`${c.name} is tended to and out of danger. They need rest.`);
        return;
      }
      case 'set_deprived': {
        for (const id of this.characters(a.character))
          this.say(this.act(id, { type: 'deprived', value: a.value !== false }).text);
        return;
      }
      case 'catch_corruption': {
        const [id, c] = this.character(a.character);
        if (c.corruption.afflicted) throw new Refused(`${c.name} is already afflicted.`);
        if (!this.harmed.has(id) && !this.warned.has(id))
          throw new Refused('Lasting corruption follows harm from something corrupted.');
        this.change(id, catchCorruption);
        this.say(
          `${c.name} has caught lasting corruption: a Willpower save each day, until a haven cures it.`,
        );
        return;
      }
      case 'award_tier': {
        if (!this.events.some((e) => e.kind === 'beat' && e.milestone))
          throw new Refused(
            'A Tier marks a great turning point. First record it with add_beat, milestone true, in the same reply.',
          );
        for (const id of this.characters(a.character)) {
          if (
            this.events.some(
              (e) => e.kind === 'result' && e.text.startsWith(`${s.party[id]!.name} rose`),
            )
          )
            throw new Refused('One Tier at a time.');
          this.change(id, awardTier);
          const c = s.party[id]!;
          const room = abilityLimit(c.tier) - c.abilities.length;
          this.say(
            `${c.name} rose to Tier ${c.tier}.${c.primaryAffinity && room > 0 ? ' They may learn a new Ability on their sheet.' : ''}`,
          );
        }
        return;
      }
      case 'next_turn': {
        if (!s.fight) throw new Refused('There is no fight.');
        if (s.pending) throw new Refused('Wait for the roll already asked for.');
        this.advance();
        return;
      }
      case 'move': {
        if (!s.fight) throw new Refused('Distances are kept only in a fight.');
        const who = clip(a.who, 80).toLowerCase();
        const found = s.fight.combatants.find(
          (c) => c.id.toLowerCase() === who || c.name.toLowerCase() === who,
        );
        const band = BANDS.find((b) => b.value === clip(a.band, 10).toLowerCase());
        if (!found || !band)
          throw new Refused('Name someone in the fight, and close, near, far or distant.');
        s.fight = setBand(s.fight, found.id, band.value);
        this.results.push(`${found.name} is now ${band.label}.`);
        return;
      }
      case 'add_fatigue': {
        const [id] = this.character(a.character);
        const r = this.act(id, { type: 'fatigue', count: 1 });
        this.say(r.text);
        return;
      }
      case 'give_item': {
        const [id] = this.character(a.character);
        const name = clip(a.name, 40);
        if (!name) throw new Refused('The item needs a name.');
        const r = this.act(id, {
          type: 'give-item',
          item: {
            id: `item-${this.rng(1_000_000_000)}`,
            name,
            kind: 'tool',
            slots: a.bulky === true ? 2 : 1,
            place: 'pack',
          },
        });
        this.say(r.text);
        return;
      }
      case 'take_item': {
        const [id, c] = this.character(a.character);
        const item = c.items.find((i) => i.name.toLowerCase() === clip(a.name, 40).toLowerCase());
        if (!item) throw new Refused(`${c.name} is not carrying "${clip(a.name, 40)}".`);
        const r = this.act(id, { type: 'take-item', itemId: item.id });
        this.say(r.text);
        return;
      }
      case 'start_fight': {
        if (s.fight) throw new Refused('A fight is already under way.');
        const wanted = Array.isArray(a.enemies) ? a.enemies.slice(0, 4) : [];
        let fight = startFight(Object.entries(s.party).map(([id, c]) => ({ id, name: c.name })));
        for (const w of wanted as { creature?: unknown; count?: unknown }[]) {
          const name = clip(w?.creature, 40).toLowerCase();
          const known =
            s.creatures.find((c) => c.name.toLowerCase() === name) ??
            data.creatures.find((c) => c.name.toLowerCase() === name);
          if (!known)
            throw new Refused(
              `There is no creature called "${clip(w?.creature, 40)}". Use one from "creatures".`,
            );
          const count = Math.max(1, Math.min(6, Math.floor(Number(w?.count) || 1)));
          fight = addEnemies(
            fight,
            { ...known, attack: known.attack ?? 'attack (d6)' },
            count,
            () => `e${this.rng(1_000_000_000)}`,
          );
        }
        if (fight.combatants.every((c) => c.side !== 'enemy'))
          throw new Refused('A fight needs at least one enemy.');
        s.fight = fight;
        this.say(
          `A fight begins: ${fight.combatants
            .filter((c) => c.side === 'enemy')
            .map((c) => c.name)
            .join(', ')}.`,
        );
        s.acted = [];
        // Complete surprise settles who goes first, with no roll. Otherwise every
        // player makes a Dexterity save to act before the enemies.
        const able = Object.keys(s.party).filter((id) => canAct(s.party[id]!));
        if (a.surprise === 'party') {
          for (const id of able) s.fight = setEarly(s.fight, id, true);
          this.openRound();
        } else if (a.surprise === 'enemies') this.openRound();
        else {
          for (const id of able)
            this.ask({
              kind: 'initiative',
              characterId: id,
              sides: 20,
              label: `A fight begins. ${s.party[id]!.name}: Dexterity save, to act before the enemies. Roll ${s.party[id]!.attributes.dex.current} or less.`,
            });
        }
        return;
      }
      case 'check_morale': {
        if (!s.fight) throw new Refused('There is no fight.');
        if (!s.fight.morale) throw new Refused('Morale is not due. The enemies fight on.');
        const r = resolveMorale(s.fight, this.rng(20));
        s.fight = r.fight;
        this.say(`Morale check for the enemies (Willpower ${moraleWillpower(r.fight)}): ${r.text}`);
        if (/lose their nerve/.test(r.text))
          this.results.push(
            'They will not fight on. Unless the players press the attack, call end_fight now.',
          );
        return;
      }
      case 'end_fight': {
        if (!s.fight) throw new Refused('There is no fight.');
        this.endFight('The fight is over.');
        return;
      }
      case 'roll_reaction': {
        const total = this.rng(6) + this.rng(6);
        const reaction = data.reactions.find((r) => r.id === reactionFor(total))!;
        this.say(`Reaction roll: ${reaction.name}. ${reaction.text}`);
        return;
      }
      case 'add_beat': {
        const text = clip(a.text, 300);
        if (!text) throw new Refused('A beat needs text.');
        s.beats = [...s.beats, text].slice(-40);
        this.events.push({ kind: 'beat', text, milestone: a.milestone === true });
        this.results.push('Recorded on the timeline.');
        return;
      }
      case 'reveal_card': {
        const key = clip(a.card, 80).toLowerCase();
        const card = s.cards.find(
          (c) => c.id.toLowerCase() === key || c.name.toLowerCase() === key,
        );
        if (!card) throw new Refused(`There is no card "${clip(a.card, 40)}".`);
        if (card.status === 'planned') {
          card.status = 'met';
          this.events.push({ kind: 'reveal-card', cardId: card.id });
        }
        this.results.push(`${card.name} is now known to the players.`);
        return;
      }
      case 'propose_card': {
        const kind = clip(a.kind, 12);
        const name = clip(a.name, 60);
        if (!['person', 'place', 'creature', 'faction', 'item', 'thread'].includes(kind) || !name) {
          throw new Refused(
            'A card needs a kind (person, place, creature, faction, item or thread) and a name.',
          );
        }
        this.events.push({ kind: 'propose-card', card: { kind, name, text: clip(a.text, 400) } });
        this.results.push(`A card for ${name} has been proposed.`);
        return;
      }
      case 'update_scene': {
        const dangers = Array.isArray(a.dangers)
          ? a.dangers
              .map((d) => clip(d, 120))
              .filter(Boolean)
              .slice(0, 6)
          : s.scene.dangers;
        s.scene = { summary: clip(a.summary, 600) || s.scene.summary, dangers };
        this.results.push('Scene updated.');
        return;
      }
      default:
        throw new Refused(`There is no tool called "${clip(call.name, 40)}".`);
    }
  }

  /** An Ability is used: it costs Fatigue, and in danger it may misfire. */
  private unleash(p: Pending, saveRolls: number[]) {
    const c = this.session.party[p.characterId]!;
    const ability = abilityOf(c, p.abilityId!);
    const name = ability?.name ?? p.abilityId!;
    const input = {
      abilityId: p.abilityId!,
      inDanger: saveRolls.length > 0,
      inCorruptedPlace: p.corrupted,
      saveRolls,
      // Rolled whether or not they turn out to be needed.
      misfireRoll: this.rng(6),
      backlashDamage: this.rng(6),
      dropItemIds: p.dropItemIds,
    };
    const r = useAbility(c, input);
    this.change(p.characterId, (sheet) => useAbility(sheet, input).character);
    const now = this.session.party[p.characterId]!;
    const gone = c.items.filter((i) => !now.items.some((x) => x.id === i.id)).map((i) => i.name);
    const cost = `${gone.length ? ` ${gone.join(' and ')} put down to make room.` : ''} Fatigue ${now.fatigue + now.taintedFatigue}.`;
    if (r.misfire) {
      const entry = data.misfires.find((m) => m.id === r.misfire)!;
      this.say(
        `${name} misfires: ${entry.name}. ${entry.text}${r.misfire === 'backlash' ? ` ${input.backlashDamage} damage. HP ${now.hp.current}, Strength ${now.attributes.str.current}.` : ''}${cost}`,
      );
    } else this.say(`${name} works.${cost}`);
    if (r.worked) {
      this.power.add(p.characterId);
      this.results.push(
        `Now apply what ${name} does ("${ability?.text ?? ''}") with harm_enemy, enemy_save, restore_attribute or restore_hp if it needs one, and narrate it.${r.canStretch ? ' It was used in safety, so with time it may be stretched further.' : ''}`,
      );
    }
    if (status(now) === 'dead') this.say(`${now.name} has died.`);
    else if (now.attributes.str.current < c.attributes.str.current)
      this.ask({
        kind: 'strength-save',
        characterId: p.characterId,
        sides: 20,
        label: `${now.name} has lost Strength. Roll ${now.attributes.str.current} or less to stay up.`,
      });
    this.acting = p.characterId;
  }
  /** Whoever used an Ability this turn. Their action is over once its effect has been applied. */
  private acting: string | null = null;

  /** Runs a request, turning any refusal into a result the model can read. */
  attempt(call: ToolCall): void {
    try {
      this.run(call);
    } catch (problem) {
      if (problem instanceof Refused || problem instanceof RulesError) {
        this.results.push(`REFUSED ${call.name}: ${problem.message}`);
      } else throw problem;
    }
  }

  /** A player's roll for whatever the game was waiting on. */
  resolve(value: number): void {
    const p = this.session.pending;
    if (!p) throw new Refused('No roll is being waited for.');
    if (!Number.isInteger(value) || value < 1 || value > p.sides) {
      throw new Refused(`That roll must be between 1 and ${p.sides}.`);
    }
    this.session.pending = null;
    const c = this.session.party[p.characterId];
    if (!c) throw new Refused('That character is no longer here.');
    if (p.kind === 'save') {
      const passed = checkSave(c.attributes[p.attribute!].current, value);
      this.say(
        `${c.name} rolled ${value} for a ${NAMES[p.attribute!]} save against ${c.attributes[p.attribute!].current}: ${passed ? 'passed' : 'failed'}.`,
      );
      // Only a failure opens the way to harm: whoever passed avoided it.
      if (!passed) this.warned.add(p.characterId);
      // A stunt or a dash in a fight is that character's turn, as an attack would be.
      if (this.session.fight && waitingToAct(this.session).ids.includes(p.characterId))
        this.hasActed([p.characterId]);
    } else if (p.kind === 'initiative') {
      const passed = checkSave(c.attributes.dex.current, value);
      if (this.session.fight)
        this.session.fight = setEarly(this.session.fight, p.characterId, passed);
      this.say(
        `${c.name} rolled ${value} for a Dexterity save against ${c.attributes.dex.current}: ${passed ? 'they act before the enemies' : 'they act after the enemies'}.`,
      );
      if (!this.session.queued?.some((q) => q.kind === 'initiative')) this.openRound();
    } else if (p.kind === 'ability') {
      if (p.corrupted && p.firstRoll === undefined) {
        this.ask({
          ...p,
          firstRoll: value,
          label: `A second roll for ${c.name}: this place is corrupted, so the worse of the two counts. Roll ${c.attributes.wil.current} or less.`,
        });
        return;
      }
      const rolls = p.corrupted ? [p.firstRoll!, value] : [value];
      this.say(
        `${c.name} rolled ${rolls.join(' and ')} for a Willpower save against ${c.attributes.wil.current}.`,
      );
      this.unleash(p, rolls);
    } else if (p.kind === 'corruption') {
      const excess =
        c.corruption.failedSaves === 2 && c.tier > 1
          ? Math.max(0, c.abilities.length - abilityLimit(c.tier - 1))
          : 0;
      const input = {
        d20: value,
        willpowerLoss: this.rng(4),
        // The newest Abilities go first.
        forget: excess > 0 ? c.abilities.slice(-excess) : undefined,
      };
      const r = corruptionDailySave(c, input);
      this.change(p.characterId, (sheet) => corruptionDailySave(sheet, input).character);
      const now = r.character;
      this.say(
        `${c.name} rolled ${value} against corruption: ${
          r.saved
            ? 'held back for today'
            : now.lost
              ? 'it has taken them'
              : r.burned === 'tier'
                ? `three failures, and a Tier is burned away. Now Tier ${now.tier}`
                : r.burned === 'willpower'
                  ? `three failures, and Willpower is burned away. Now ${now.attributes.wil.full}`
                  : `it spreads, ${now.corruption.failedSaves} of 3 failed saves`
        }.`,
      );
    } else if (p.kind === 'strength-save') {
      const r = resolveStrengthSave(c, value);
      this.change(p.characterId, (sheet) => resolveStrengthSave(sheet, value).character);
      this.say(
        `${c.name} rolled ${value} for a Strength save against ${c.attributes.str.current}: ${
          r.dead
            ? 'failed, and they were Doomed. They have died.'
            : r.success
              ? 'passed. Wounded, but still up.'
              : 'failed. Critical damage: they collapse and need help within the hour.'
        }`,
      );
      if (r.doomedRewardDue) {
        const total = this.rng(6) + this.rng(6) + this.rng(6);
        this.change(p.characterId, (sheet) => applyDoomedReward(sheet, total));
        const now = this.session.party[p.characterId]!;
        this.say(
          `${c.name} cheated their doom: 3d6 comes to ${total}, so their full HP is ${now.hp.full}.`,
        );
      }
    } else {
      const fight = this.session.fight;
      const enemy = fight?.combatants.find((e) => e.id === p.enemyId);
      if (!fight || !enemy) {
        this.say(`${c.name} rolled ${value}, but that enemy is gone.`);
        return;
      }
      this.strike(enemy.id, value, `${c.name} rolled ${value} damage. `);
      this.hasActed([p.characterId]);
    }
  }

  /** Moves the round on if everyone whose turn it is has acted and no roll is owed. */
  moveOn(): void {
    const s = this.session;
    if (!s.fight || s.pending || waitingToAct(s).ids.length > 0) return;
    const enemyStands = s.fight.combatants.some((c) => c.side === 'enemy' && !c.down);
    if (enemyStands && Object.values(s.party).some(canAct)) this.advance();
  }

  /** The end of one of the model's replies: whoever used an Ability has now acted. */
  settle(): void {
    if (this.acting && !this.session.pending) {
      this.hasActed([this.acting]);
      this.acting = null;
    }
  }
}

const PLAIN = 'The Warden pauses to gather the threads.';

/** What the Warden is asked for when a session begins and nobody has spoken yet. */
const OPENING = `Nobody has spoken yet. Open the scene.
If "conversation" and "recentBeats" are empty, this is the very start of the story: say where the characters in "party" are and what is happening around them, drawing on "brief". If the brief is empty, invent a simple, inviting situation that fits the characters, with something to be curious about and no immediate harm.
If there are recent beats, this is a new sitting of a story already under way: recap in two sentences where things stand, then carry on.
Either way, end by making plain what the characters could do next. Call update_scene with a summary of the scene. Call no other tool.`;

/**
 * Plays one turn: a player's words, or the roll the game was waiting for.
 * The model is asked at most three times. A turn that ends waiting for a
 * roll stops there, and the next turn carries on from the roll.
 */
export async function runTurn(
  before: Session,
  input: TurnInput,
  model: WardenModel,
  rng: Rng,
): Promise<TurnResult> {
  const session: Session = structuredClone(before);
  if (session.fight)
    session.fight = syncParty(
      session.fight,
      Object.entries(session.party).map(([id, c]) => ({ id, name: c.name })),
    );
  const table = new Table(session, rng);
  let cost = 0;
  let modelCalls = 0;

  if (input.type === 'roll') {
    table.resolve(input.value);
    table.askNext();
    table.moveOn();
  } else if (input.type === 'open') {
    if (session.pending) throw new Refused('The game is waiting for a roll first.');
  } else {
    if (session.pending) throw new Refused('The game is waiting for a roll first.');
    const text = clip(input.text, 500);
    if (!text) throw new Refused('Say what your character does.');
    session.exchanges.push({ who: clip(input.who, 60) || 'A player', text });
  }

  const shown = JSON.stringify(describeSession(session));
  const messages: Message[] = [
    { role: 'system', content: INSTRUCTIONS },
    {
      role: 'user',
      content: `DATA:\n${shown}\n\n${
        input.type === 'roll'
          ? `RESULTS so far this turn:\n${table.results.join('\n')}\nNarrate the outcome and carry on.`
          : input.type === 'open'
            ? OPENING
            : session.fight?.turn === 'enemies'
              ? `It is the enemies' turn in the fight, and they have not finished. Have them act first, then answer the last thing said in "conversation".`
              : 'Answer the last thing said in "conversation".'
      }`,
    },
  ];
  let narration = '';
  let suggestions: string[] = [];

  for (let step = 1; step <= MAX_STEPS && !session.pending; step++) {
    let reply: Reply | null = null;
    for (let attempt = 1; attempt <= 2 && !reply; attempt++) {
      const answer = await model(messages);
      modelCalls++;
      cost += answer.cost ?? 0;
      reply = parseReply(answer.text);
      if (!reply)
        messages.push({
          role: 'system',
          content:
            'That reply was not the JSON object described. Reply again with exactly that object.',
        });
    }
    if (!reply) {
      narration = narration || PLAIN;
      break;
    }
    const seenBefore = table.results.length;
    const happenedBefore = table.events.length;
    for (const call of reply.tools) table.attempt(call);
    table.settle();
    const fresh = table.results.slice(seenBefore);
    // Record-keeping (a beat, a scene note, a card) needs no second telling. Only
    // something the players must hear about does: a result, a refusal, a roll asked for.
    const newsworthy =
      table.events.slice(happenedBefore).some((e) => e.kind === 'result') ||
      fresh.some((line) => line.startsWith('REFUSED') || line.startsWith('Morale is due'));

    // A number in the narration must come from the rules or from what the model was shown.
    const invented = inventedNumbers(reply.narration, [shown, ...table.results]);
    // Nor may it be what the players were told a moment ago.
    const stale = saidBefore(reply.narration, session.exchanges);
    const told = invented.length === 0 && !(stale && step < MAX_STEPS) ? reply.narration : '';
    // Each telling replaces the one before it: the players have heard neither yet, and
    // two tellings of the same moment read like a stutter.
    if (told) narration = told;
    suggestions = reply.suggestions;

    // Enemies who attack only in the telling have not attacked. If it is still their turn
    // and nobody has acted, the model is asked once to make it happen.
    const idle =
      step === 1 &&
      !session.pending &&
      session.fight?.turn === 'enemies' &&
      (session.acted ?? []).length === 0;
    if (invented.length === 0 && !stale && !newsworthy && !idle) break;
    messages.push({ role: 'assistant', content: JSON.stringify(reply) });
    messages.push({
      role: 'user',
      content:
        (fresh.length ? `RESULTS:\n${fresh.join('\n')}\n` : '') +
        (invented.length
          ? `Your narration stated ${invented.join(', ')}, which the rules did not produce. Narrate again using only numbers from RESULTS or DATA, or none.`
          : stale
            ? 'The players have already heard that, word for word. Answer the last thing said in "conversation", and say what is new or how it changes things. Call no tool you have already called.'
            : idle
              ? "It is the enemies' turn and none of them has acted. Telling it does nothing: call enemy_attack for each of them, or next_turn if they truly do nothing. Then give the whole telling once."
              : session.pending
                ? ''
                : 'The players have not heard your last narration. Give it again as one telling, from what was just done to where things now stand, with these results in it. Call no tool unless something new must happen.'),
    });
  }

  // Whatever the model did, the players are told plainly what the rules decided.
  // Between two rolls there is nothing to tell yet: the results speak for themselves.
  const silent = !narration && input.type === 'roll' && modelCalls === 0;
  if (!narration)
    narration = table.results.filter((r) => !r.startsWith('REFUSED')).join(' ') || PLAIN;
  if (!silent) session.exchanges.push({ who: 'Warden', text: narration });
  session.exchanges = session.exchanges.slice(-KEEP_EXCHANGES);
  const told: Event = {
    kind: 'narration',
    text: narration,
    suggestions: session.pending ? [] : suggestions,
  };
  const happened = table.events.filter((e) => e.kind !== 'ask-roll');
  const asks = table.events.filter((e) => e.kind === 'ask-roll');
  // After a roll, the players see its result before the story moves on.
  const events: Event[] = silent
    ? [...happened, ...asks]
    : input.type === 'roll'
      ? [...happened, told, ...asks]
      : [told, ...happened, ...asks];
  return { session, events, changes: table.changes, cost, modelCalls };
}

export { Refused };
/** For a creature made in the workshop, the numbers a fight needs. */
export const asFightCreature = (c: {
  name: string;
  hp: number;
  armor: number;
  str: number;
  dex?: number;
  wil: number;
  attack: string | null;
  damage: number[];
}) => ({
  name: c.name,
  hp: c.hp,
  armor: c.armor,
  str: c.str,
  dex: c.dex ?? 10,
  wil: c.wil,
  attack: c.attack ?? 'attack (d6)',
  damage: c.damage,
});
