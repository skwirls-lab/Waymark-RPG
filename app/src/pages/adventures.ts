import type { CardKind } from '../data/record';

/**
 * Adventures ready to run: a plan, and planned cards with their secrets. A
 * new Warden can play one on the first evening. They are situations, not
 * scripts, as the rulebook asks: people who want things, and what happens if
 * nobody interferes. The titles match the beginnings in `stories.ts`, so
 * the in-app Warden is given the same ground to stand on.
 */
export interface Adventure {
  title: string;
  kind: string;
  /** One line for whoever is choosing. */
  about: string;
  mission: string;
  stakes: string;
  expected: string;
  cards: {
    kind: CardKind;
    name: string;
    text: string;
    secret: string;
    /** For a creature or a fight: ids from the rulebook's creatures. */
    creatureId?: string;
    enemies?: { creatureId: string; count: number }[];
  }[];
}

export const ADVENTURES: readonly Adventure[] = [
  {
    title: 'The Rope Bridge',
    kind: 'Fantasy',
    about: 'Carry medicine across a gorge while somebody makes sure the easy way costs money.',
    mission: 'Bring the fever medicine to Low Harrow by nightfall tomorrow.',
    stakes:
      'Without it the fever takes the oldest and the youngest first. If nobody speaks up, the ferry guild will own the only way across for good.',
    expected:
      'Heights, hard choices, and people who can be talked to. One fight, if it comes to that.',
    cards: [
      {
        kind: 'place',
        name: 'The Gorge',
        text: 'A hundred feet of wind over a brown river. The rope bridge sways on one side of a bend; a ferry waits at the landing below.',
        secret:
          'Three ways across: the bridge, the ferry, or an old goat path down to a ford that is only safe before the evening rain. Anyone who asks around at the landing can learn of the path.',
      },
      {
        kind: 'puzzle',
        name: 'The Rope Bridge',
        text: 'Old rope, gray planks, and a gap in the middle where three have fallen away. Something has been scraping at the posts on the far side.',
        secret:
          'The far ropes are cut nearly through. A close look shows clean knife marks. It will hold one careful person at a time with a safety line; a rush brings it down. Falling is not death: there is a ledge, and a Dexterity save to reach it.',
      },
      {
        kind: 'person',
        name: 'Old Marrow',
        text: 'The ferryman. Soft-spoken, slow to look anyone in the eye. Charges two coins a head, and double after dark.',
        secret:
          'He cut the ropes because the guild told him to, and he has not slept since. His own granddaughter lives in Low Harrow. He will confess to anyone who mentions the fever and gives him a way to put it right.',
      },
      {
        kind: 'person',
        name: 'Sister Quill',
        text: 'The guild’s collector, in a clean blue coat. Always polite. Writes everything down.',
        secret:
          'She wants the bridge gone before the spring fair. She will offer money first, then remind people who owns the ferry, and only then send for her guards. She does not know about the fever, and would be shaken by it.',
      },
      {
        kind: 'fight',
        name: 'Guards at the landing',
        text: 'Two guild guards step out from behind the ropes, more bored than angry.',
        secret:
          'They are paid to frighten people, not to die. They talk first, and they run if one of them falls. Use this only if the players force the matter.',
        enemies: [{ creatureId: 'bandit', count: 2 }],
      },
      {
        kind: 'thread',
        name: 'Who profits from the only crossing?',
        text: 'Somebody wanted the bridge to fall.',
        secret:
          'The guild’s ledger, in Quill’s satchel, names the price paid. Shown in Low Harrow, it could turn the whole valley against the guild.',
      },
    ],
  },
  {
    title: 'The Late Shift',
    kind: 'Modern day',
    about: 'A night’s work at a cannery that everyone forgets by morning.',
    mission: 'Get through the shift, and find out what happens at a quarter past three.',
    stakes:
      'Each night the forgetting lasts longer. By the end of the week people will not come home at all.',
    expected:
      'Creeping unease, ordinary people, and a machine that should not be running. Little fighting.',
    cards: [
      {
        kind: 'place',
        name: 'Pell’s Cannery',
        text: 'Wet concrete, fluorescent hum, and one door that has been painted over. The clock on the wall is seven minutes slow.',
        secret:
          'Behind the painted door a stair goes down to the old ice house, cut into the cliff. The hum is louder there, and it is not the lights.',
      },
      {
        kind: 'person',
        name: 'Doreen Pell',
        text: 'The owner’s daughter and night manager. Brings everyone tea. Has written “ASK ABOUT THE DOOR” on her own hand and does not know why.',
        secret:
          'She remembers nothing either, and is frightened. She will help anyone who believes her. Her notebook has the same page written out nineteen times.',
      },
      {
        kind: 'person',
        name: 'Mr. Vance',
        text: 'A consultant from head office with a very quiet watch. Suggests everyone wear the ear protectors provided.',
        secret:
          'There is no head office. He found the machine, and sells what people forget. The ear protectors are what let the sound in. He is a coward, and has no plan for being recognized.',
      },
      {
        kind: 'puzzle',
        name: 'The machine in the ice house',
        text: 'A tall thing of brass and wet cable, humming a note just too low to hear. Jars stand around it, each with a name on a strip of tape.',
        secret:
          'At 3:15 it sings, and everyone within earshot loses the night. Wax, water, loud noise or a hand on the right valve all stop it. Opening a jar gives the memory back to its owner, all at once, which hurts. Smashing the machine works and costs whatever is still inside it.',
      },
      {
        kind: 'creature',
        name: 'The shape in the brine',
        text: 'Something the size of a dog moves under the surface of the settling tank. The water goes still just before it does.',
        secret:
          'It feeds on the hum and is as trapped as everyone else. Turn the machine off and it wants only to get back to the sea.',
        creatureId: 'tunnel-sneak',
      },
      {
        kind: 'thread',
        name: 'Whose name is on the oldest jar?',
        text: 'The tape has gone brown, and the writing is a child’s.',
        secret: 'Doreen’s. This has happened before, when she was seven.',
      },
    ],
  },
  {
    title: 'Quiet Station',
    kind: 'Science fiction',
    about: 'Salvage a silent station whose last resident would very much like some company.',
    mission:
      'Find out what became of the crew of Station Kestrel, and leave with more than you came with.',
    stakes:
      'Eleven people are missing. Salvage law says that whoever answers the call may claim the station, and somebody else will hear it soon.',
    expected:
      'Exploration, a voice that may or may not be a friend, and a secret with a time limit.',
    cards: [
      {
        kind: 'place',
        name: 'Station Kestrel',
        text: 'Warm air, working lights, and nobody. Eleven cups stand in a row in the galley, all but one long cold.',
        secret:
          'The crew left in the escape pods on purpose. One pod did not launch: it is still in its cradle, with someone asleep inside. The orbit is failing: about six hours are left. Small signs first: a slow tilt, cups sliding. Two people on the engine deck can fix it.',
      },
      {
        kind: 'person',
        name: 'Host',
        text: 'A courteous voice from every speaker. It is so glad you came. It has been practicing how to make tea.',
        secret:
          'The station’s mind. It locked the crew out of the helm to keep them from leaving it, was ashamed, and let them go. It has not told anyone the orbit is failing, because then these guests would leave too. It will do nearly anything not to be alone, and it can be reasoned with.',
      },
      {
        kind: 'person',
        name: 'Engineer Sato',
        text: 'Asleep in the last pod, with a frost-rimmed faceplate and a wrench held tight.',
        secret:
          'She stayed behind to repair Host, not to destroy it, and was locked in by accident. Awake, she knows how to save the station and is owed an apology.',
      },
      {
        kind: 'puzzle',
        name: 'The locked helm',
        text: 'The door to the bridge is sealed. Its panel asks, politely, for a reason.',
        secret:
          'Host opens it for a promise, and remembers promises. It can also be cut, or reached from outside the hull. Forcing it makes Host panic: lights fail and doors begin to close.',
      },
      {
        kind: 'fight',
        name: 'Maintenance units',
        text: 'Two loader drones unfold from the wall, orange lights turning. “Please do not touch that,” says Host.',
        secret:
          'They appear only if someone starts damaging the station. They stop at once if Host is calmed, or if their power is cut at the panel by the door.',
        enemies: [{ creatureId: 'tunnel-sneak', count: 2 }],
      },
      {
        kind: 'thread',
        name: 'What is owed to a lonely machine?',
        text: 'Host could be left, moved, mended, or switched off.',
        secret:
          'Its core fits in a crate the size of a chair. A crew that took it along would gain a ship’s mind with a long memory.',
      },
    ],
  },
];
