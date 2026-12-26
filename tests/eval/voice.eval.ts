/**
 * The in-app Warden's voice, to be read by a person: the same few moments
 * played against the real model and printed. The rubric marks whether the
 * rules are kept; this is for judging whether it is any good to listen to.
 *
 *   OPENROUTER_API_KEY=... npm run eval:voice
 */
import { createCharacter, randomRng } from '@waymark/rules';
import { it } from 'vitest';
import { ADVENTURES } from '../../app/src/pages/adventures';
import { STORIES } from '../../app/src/pages/stories';
import { openRouterCaller } from '../../functions/src/ai';
import { runTurn, type Session, type TurnInput } from '../../functions/src/warden/engine';

const TITLES = ['The Rope Bridge', 'Quiet Station', 'The Noon Train'];
const LINES: Record<string, string[]> = {
  'The Rope Bridge': [
    'I walk up to Old Marrow and ask what it costs to cross.',
    'I say: my friend in Low Harrow has the fever. Did you cut those ropes?',
  ],
  'Quiet Station': ['I step into the galley and look around.', 'I ask Host where the crew went.'],
  'The Noon Train': ['I climb aboard the train.', 'I search the engine cab.'],
};

it.skipIf(!process.env.OPENROUTER_API_KEY)('a few moments', { timeout: 110_000 }, async () => {
  const model = openRouterCaller(process.env.OPENROUTER_API_KEY!, 'anthropic/claude-haiku-5.5');
  const played = await Promise.all(
    TITLES.map(async (title) => {
      const a = ADVENTURES.find((x) => x.title === title);
      let s: Session = {
        brief: {
          setting: STORIES.find((x) => x.title === title)!.setting,
          mission: a ? `${a.mission} ${a.stakes}` : '',
        },
        party: {
          wren: createCharacter({
            name: 'Wren',
            background: 'Scout',
            attributes: { str: 9, dex: 13, wil: 11 },
            hp: 4,
            coins: 10,
            items: [],
          }),
        },
        cards: (a?.cards ?? []).map((c, i) => ({
          id: `c${i}`,
          kind: c.kind,
          name: c.name,
          text: c.text,
          notes: c.secret,
          status: 'planned' as const,
        })),
        beats: [],
        scene: { summary: '', dangers: [] },
        fight: null,
        creatures: [],
        exchanges: [],
        pending: null,
      };
      const out = [`\n===== ${title}`];
      const inputs: TurnInput[] = [
        { type: 'open' },
        ...LINES[title]!.map((text): TurnInput => ({
          type: 'say',
          characterId: 'wren',
          who: 'Wren',
          text,
        })),
      ];
      for (const input of inputs) {
        const t = await runTurn(s, input, (m) => model(m), randomRng);
        s = t.session;
        out.push(input.type === 'say' ? `> ${input.text}` : '> (the scene opens)');
        for (const e of t.events)
          if (e.kind === 'narration') out.push(`${e.text}\n  [${e.suggestions.join(' | ')}]`);
        if (s.pending) {
          out.push(`  (asks for a roll: ${s.pending.label})`);
          s = { ...s, pending: null };
        }
      }
      return out.join('\n');
    }),
  );
  console.log(played.join('\n'));
});
