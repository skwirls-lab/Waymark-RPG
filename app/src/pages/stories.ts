/**
 * Beginnings for a story with the in-app Warden: a place, a trouble, and a
 * reason to act. The Warden invents the rest. Each is a start and not a
 * plot, so nobody's choices are decided for them.
 */
export interface StoryIdea {
  /** The kind of world, as in `ideas.ts`. */
  kind: string;
  title: string;
  setting: string;
}

export const STORIES: readonly StoryIdea[] = [
  {
    kind: 'Fantasy',
    title: 'The Rope Bridge',
    setting:
      'A green valley was flooded a lifetime ago, and its villages now stand on stilts. A ferry guild controls every crossing. The village of Low Harrow has fever, and the medicine must reach it by nightfall tomorrow. The quick way is an old rope bridge that nobody has used since spring.',
  },
  {
    kind: 'Modern day',
    title: 'The Late Shift',
    setting:
      'A small seaside town, out of season. For three nights running, everyone who worked the late shift at the old cannery has gone home and remembered nothing of it. Tonight the company is short of staff, pays double, and asks no questions.',
  },
  {
    kind: 'Science fiction',
    title: 'Quiet Station',
    setting:
      'A salvage crew picks up a call from Station Kestrel, at the far edge of the charts. The station has been silent for eleven days. Its lights are on, its docking clamps still work, and somebody inside has just asked for a cup of tea.',
  },
  {
    kind: 'After the end of the world',
    title: 'The Last Well',
    setting:
      'Forty years after the grids failed, the walled farm of Tallow has the only clean well for fifty miles. Last week the water turned sweet, and people who drink it have begun to share the same dream. The elders want to know where the water comes from.',
  },
  {
    kind: 'Western',
    title: 'The Noon Train',
    setting:
      'The railway reached Providence Gulch a month ago. Today the noon train rolled in on time with its brakes set, its stove warm, and nobody aboard. The strongbox is still locked. The next train is due at six.',
  },
  {
    kind: 'Horror and mystery',
    title: 'The House on Fell Lane',
    setting:
      'It is 1926. An old professor has left a house to people who never met. The will says they must spend one night in it together to inherit. The housekeeper has laid one place too many at dinner, and will not say for whom. Eerie and tense, but never gory.',
  },
  {
    kind: 'Pirates and the high seas',
    title: 'Half a Map',
    setting:
      'In the harbour of Saint Orla, a dying navigator hands over half of a chart and a warning about her brother, who has the other half and a faster ship. The tide turns in two hours. Every captain in port has heard there is a crew for hire.',
  },
  {
    kind: 'Superheroes',
    title: 'Blackout',
    setting:
      'The city of Meridian has heroes, but they are all at a ceremony across the river when every light goes out and the bridges rise. The people left on this side include a few whose gifts nobody knows about yet. Something is walking down Fourth Street.',
  },
  {
    kind: 'Steam and clockwork',
    title: 'The Missing Hour',
    setting:
      'Every clock in the great city of Brasswater runs from one engine beneath the cathedral. This morning the whole city lost an hour, and something was built in it. The Clockmakers’ Guild will pay well for people it can deny ever having met.',
  },
  {
    kind: 'Myths and legends',
    title: 'The Unlit Fire',
    setting:
      'Each midwinter the hearth fire of the high temple is lit by a spark carried down the mountain. This year the runner has not come back, and the nights are growing longer. The gods are said to be watching, and one of them is said to be cheating.',
  },
];
