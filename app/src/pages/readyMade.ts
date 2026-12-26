import { emptyDraft, type Draft } from './draft';

/**
 * Characters ready to play, for someone who wants to start in a minute. Each
 * is an ordinary draft with every step filled in from rolls the dice could
 * have made, so any of it can still be changed.
 */
export interface ReadyMade {
  about: string;
  draft: Omit<Draft, 'step' | 'swap' | 'genre'>;
}

export const READY_MADE: readonly ReadyMade[] = [
  {
    about: 'Quick, restless, and never where you last looked. Leaps gaps and outruns trouble.',
    draft: {
      name: 'Tamsin',
      background: 'Courier',
      description: 'Always mid-stride. Knows every short cut, and most of the people on them.',
      str: 9,
      dex: 14,
      wil: 10,
      hp: 4,
      originId: null,
      gift: 'awake',
      affinity: 'motion',
      abilities: ['leap', 'rush'],
      coins: 9,
      kitWeapon: 1,
      kitArmor: 3,
      kitTools: 1,
    },
  },
  {
    about: 'Big, steady, and slow to anger. Hits hard and gets back up.',
    draft: {
      name: 'Bram',
      background: 'Blacksmith',
      description: 'Forearms like oak roots and a soft spot for stray animals.',
      str: 15,
      dex: 8,
      wil: 10,
      hp: 6,
      originId: null,
      gift: 'awake',
      affinity: 'prowess',
      abilities: ['mighty-blow', 'second-wind'],
      coins: 7,
      kitWeapon: 6,
      kitArmor: 4,
      kitTools: 2,
    },
  },
  {
    about: 'Calm hands in a crisis. Mends wounds and draws out poison.',
    draft: {
      name: 'Isolde',
      background: 'Healer',
      description: 'Has seen worse, says so, and is usually right.',
      str: 9,
      dex: 10,
      wil: 14,
      hp: 3,
      originId: null,
      gift: 'awake',
      affinity: 'mending',
      abilities: ['mend', 'cleanse'],
      coins: 11,
      kitWeapon: 1,
      kitArmor: 1,
      kitTools: 4,
    },
  },
  {
    about: 'Light-fingered and lighter-footed. Slips out of sight and leaves a false trail.',
    draft: {
      name: 'Corin',
      background: 'Former thief',
      description: 'Swears it is all in the past. Checks where the exits are anyway.',
      str: 8,
      dex: 15,
      wil: 11,
      hp: 4,
      originId: null,
      gift: 'awake',
      affinity: 'shadow',
      abilities: ['vanish', 'mirage'],
      coins: 13,
      kitWeapon: 1,
      kitArmor: 3,
      kitTools: 3,
    },
  },
  {
    about: 'Curious to a fault. Reads the past in objects and senses what is hidden.',
    draft: {
      name: 'Odette',
      background: 'Scholar',
      description: 'Pockets full of notes. Asks the question nobody else wanted to.',
      str: 8,
      dex: 11,
      wil: 15,
      hp: 3,
      originId: null,
      gift: 'awake',
      affinity: 'insight',
      abilities: ['sense', 'read'],
      coins: 12,
      kitWeapon: 3,
      kitArmor: 1,
      kitTools: 6,
    },
  },
  {
    about: 'No special gift: just patience, a good eye, and more room for gear.',
    draft: {
      name: 'Hale',
      background: 'Hunter',
      description: 'Speaks rarely. When Hale points, everyone looks.',
      str: 13,
      dex: 13,
      wil: 9,
      hp: 5,
      originId: null,
      gift: 'none',
      affinity: null,
      abilities: [],
      coins: 8,
      kitWeapon: 5,
      kitArmor: 4,
      kitTools: 5,
    },
  },
];

/** The draft for a ready-made character, open at the last step. */
export const draftOf = (ready: ReadyMade, source?: string): Draft => ({
  ...emptyDraft(),
  ...ready.draft,
  ...(source ? { source } : {}),
  step: 5,
});
