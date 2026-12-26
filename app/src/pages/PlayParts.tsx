import {
  BANDS,
  TURN_LABEL,
  abilityOf,
  armorValue,
  freeSlots,
  status,
  type Character,
} from '@waymark/rules';
import { Link } from 'react-router-dom';
import type { PublicFight } from '../data/play';

const TROUBLE: Record<string, string> = {
  dead: 'Dead',
  lost: 'Lost to corruption',
  critical: 'Critical damage: needs help within the hour',
  paralyzed: 'Paralyzed',
  delirious: 'Delirious',
};

/** What is wrong with a character, in words, or nothing. */
export function troubles(sheet: Character): string[] {
  const state = status(sheet);
  return [
    state === 'ok' ? '' : (TROUBLE[state] ?? state),
    sheet.conditions.includes('unconscious') ? 'Passed out' : '',
    sheet.deprived ? 'Deprived' : '',
    sheet.doomed ? 'Doomed' : '',
    sheet.corruption.afflicted ? 'Corrupted' : '',
  ].filter(Boolean);
}

/**
 * Your own character, beside the story: what a player needs to decide what
 * to do. The whole sheet is one tap away.
 */
export function MyCharacter({
  id,
  sheet,
  onUse,
}: {
  id: string;
  sheet: Character;
  /** Called with words to act on, such as "I use Bolt". */
  onUse?: (words: string) => void;
}) {
  const wrong = troubles(sheet);
  const fatigue = sheet.fatigue + sheet.taintedFatigue;
  const free = Math.max(0, freeSlots(sheet));
  return (
    <section className="my-character" aria-label={`${sheet.name}, your character`}>
      <div className="my-head">
        <strong>{sheet.name}</strong>
        <Link to={`/c/${id}`}>Full sheet</Link>
      </div>
      <dl className="numbers">
        {(
          [
            ['HP', `${sheet.hp.current}/${sheet.hp.full}`],
            ['Armor', String(armorValue(sheet))],
            ['STR', `${sheet.attributes.str.current}`],
            ['DEX', `${sheet.attributes.dex.current}`],
            ['WIL', `${sheet.attributes.wil.current}`],
            ['Fatigue', String(fatigue)],
          ] as const
        ).map(([name, value]) => (
          <div key={name} className={name === 'HP' && sheet.hp.current === 0 ? 'low' : undefined}>
            <dt>{name}</dt>
            <dd data-testid={`mine-${name.toLowerCase()}`}>{value}</dd>
          </div>
        ))}
      </dl>
      {wrong.length > 0 && <p className="tag warn">{wrong.join(' · ')}</p>}
      {sheet.abilities.length > 0 && (
        <div className="button-row" role="group" aria-label="Your Abilities">
          {sheet.abilities.map((ability) => {
            const known = abilityOf(sheet, ability);
            const name = known?.name ?? ability;
            return (
              <button
                key={ability}
                type="button"
                className="button small"
                title={known?.text}
                disabled={!onUse}
                onClick={() => onUse?.(`I use ${name} `)}
              >
                {name}
              </button>
            );
          })}
        </div>
      )}
      <details>
        <summary>
          Carrying {sheet.items.length} {sheet.items.length === 1 ? 'thing' : 'things'}, {free}{' '}
          {free === 1 ? 'slot' : 'slots'} free
        </summary>
        <ul className="gear">
          {sheet.items.map((item) => (
            <li key={item.id}>
              {item.name}
              {item.damage ? ` (d${item.damage})` : ''}
              {item.armor ? ` (${item.armor} Armor)` : ''}
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}

/**
 * A fight at a glance: whose turn it is, and who is Close, Near, Far or
 * Distant. No map, and no numbers the players should not know.
 */
export function FightStrip({ fight, mine }: { fight: PublicFight; mine?: string }) {
  const at = BANDS.map((band) => ({
    ...band,
    who: fight.combatants.filter((c) => c.band === band.value),
  })).filter((band) => band.who.length > 0);
  return (
    <section className="fight-strip" aria-label="The fight">
      <p className="turn">
        <span className="eyebrow">Round {fight.round}</span>
        <strong>{TURN_LABEL[fight.turn]}</strong>
      </p>
      <dl>
        {at.map((band) => (
          <div key={band.value}>
            <dt>{band.label}</dt>
            <dd>
              {band.who.map((c) => (
                <span
                  key={c.id}
                  className={`chip ${c.side}${c.down ? ' down' : ''}${c.id === mine ? ' mine' : ''}`}
                >
                  {c.name}
                  {c.down && <span className="sr-only"> (down)</span>}
                </span>
              ))}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
