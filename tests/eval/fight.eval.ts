/**
 * Plays one whole fight against the real model and prints it, to be read by a person.
 * The rubric marks single turns; this shows whether they add up to a fight.
 *
 *   OPENROUTER_API_KEY=... npm run eval:fight
 */
import { createCharacter, randomRng } from '@waymark/rules';
import { it } from 'vitest';
import { openRouterCaller } from '../../functions/src/ai';
import { runTurn, type Session } from '../../functions/src/warden/engine';
it.skipIf(!process.env.OPENROUTER_API_KEY)('a whole fight', { timeout: 110_000 }, async () => {
  const c = (n: string, p: string, ab: string[]) =>
    createCharacter({
      name: n,
      background: 'Scout',
      attributes: { str: 11, dex: 13, wil: 12 },
      hp: 6,
      coins: 0,
      primaryAffinity: p,
      abilities: ab,
      items: [
        { id: n + 's', name: 'Sword', kind: 'weapon', slots: 1, place: 'hand', damage: 8 },
        { id: n + 'a', name: 'Leather', kind: 'armor', slots: 1, place: 'body', armor: 1 },
      ],
    });
  let s: Session = {
    brief: {
      setting: 'A drowned valley of stilt villages.',
      mission: 'Carry medicine over the gorge.',
    },
    party: {
      wren: c('Wren', 'energy', ['bolt', 'sweep']),
      ash: c('Ash', 'mending', ['mend', 'cleanse']),
    },
    cards: [],
    beats: [],
    scene: {
      summary: 'Two bandits block the path to the bridge, blades out, demanding the medicine.',
      dangers: ['two armed bandits'],
    },
    fight: null,
    creatures: [],
    exchanges: [],
    pending: null,
  };
  const model = openRouterCaller(process.env.OPENROUTER_API_KEY!, 'anthropic/claude-haiku-5.5');
  const lines = [
    ['Wren', 'I attack the nearest bandit!'],
    ['Ash', 'I rush in and swing at the other one.'],
    ['Wren', 'I use Bolt on whoever is still standing.'],
    ['Ash', 'I shove him toward the edge.'],
    ['Wren', 'I swing again.'],
    ['Ash', 'I attack too.'],
    ['Wren', 'Is anyone hurt? We catch our breath and rest a few minutes.'],
    ['Ash', 'I use Mend on Wren.'],
  ] as const;
  let i = 0;
  const out: string[] = [];
  for (let n = 0; n < 24 && (i < lines.length || s.pending); n++) {
    const input = s.pending
      ? { type: 'roll' as const, value: Math.ceil(Math.random() * s.pending.sides) }
      : {
          type: 'say' as const,
          characterId: lines[i]![0].toLowerCase(),
          who: lines[i]![0],
          text: lines[i++]![1],
        };
    out.push(
      input.type === 'say'
        ? `\n> ${input.who}: ${input.text}`
        : `\n> (rolls ${input.value} for: ${s.pending!.label})`,
    );
    const t = await runTurn(
      s,
      input,
      async (m) => {
        const last = m.at(-1)!.content;
        for (const l of last.split('\n')) if (l.startsWith('REFUSED')) out.push('  !! ' + l);
        return model(m);
      },
      randomRng,
    );
    s = t.session;
    for (const e of t.events)
      if (e.kind === 'narration' || e.kind === 'result')
        out.push(`${e.kind === 'result' ? '  RULES ' : '  WARDEN '}${e.text}`);
  }
  console.log(out.join('\n'), JSON.stringify(s.fight?.turn));
});
