import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  addLog,
  writeBeat,
  type Campaign,
  type CampaignRequest,
  type Summary,
} from '../data/campaigns';
import type { CharacterDoc } from '../data/characters';
import {
  openScene,
  rollForWarden,
  sayToWarden,
  usePlayState,
  type PendingRoll,
} from '../data/play';
import {
  addBeat,
  setCardStatus,
  useCards,
  usePublicFight,
  useSessionBeats,
  type Beat,
  type PlaySession,
} from '../data/record';
import { Dictate } from '../ui/Dictate';
import { RollInput } from '../ui/RollInput';
import { Narrator, deviceVoice, loadSpeech, saveSpeech, type SpeechSettings } from '../ui/speech';
import { OpenDice } from './Party';
import { FightStrip, MyCharacter } from './PlayParts';

interface Props {
  campaign: Campaign;
  uid: string;
  myName: string;
  /** The campaign's owner: its Warden, or its host if the in-app Warden runs it. */
  isOwner: boolean;
  sessions: PlaySession[];
  active: PlaySession | null;
  summaries: Summary[];
  /** This player's own character in the campaign. */
  hero: CharacterDoc | undefined;
  requests: CampaignRequest[];
  /** Starts a session. Settles once it has begun. */
  onStart: () => Promise<void>;
  /** For a person running the game: the party and the fight tracker. */
  tools?: ReactNode;
  /** Shown to someone with no character here yet. */
  whoAreYou?: ReactNode;
}

/**
 * Where the game is played. Whoever the Warden is, everyone sees the same
 * thing: what has been said and done this session, newest at the bottom,
 * and one box to add to it.
 */
export function PlayScreen({
  campaign,
  uid,
  myName,
  isOwner,
  sessions,
  active,
  summaries,
  hero,
  requests,
  onStart,
  tools,
  whoAreYou,
}: Props) {
  const inApp = campaign.aiWarden === true;
  const runsIt = isOwner && !inApp;
  const beats = useSessionBeats(campaign.id, active?.id ?? null, isOwner);
  const fight = usePublicFight(campaign.id);
  const last = active ? undefined : sessions.at(-1);
  const asked = requests.filter((r) => r.status === 'pending' && r.characterId === hero?.id);
  const others = summaries.filter((s) => s.id !== hero?.id);

  const dice = (
    <OpenDice
      running={active !== null}
      onRoll={(text) => void addLog(campaign.id, uid, myName, `${myName} ${text}`, 'roll')}
    />
  );
  const story = active && (
    <Stream lines={beats} empty={inApp ? undefined : 'Nothing has been recorded yet.'} />
  );

  return (
    <div className={tools ? 'play with-tools' : 'play'}>
      {tools && <div className="play-tools">{tools}</div>}
      <div className="play-story">
        {whoAreYou}
        {!active && <Between last={last} isOwner={isOwner} inApp={inApp} />}
        {inApp ? (
          <WithInAppWarden
            campaign={campaign}
            uid={uid}
            isOwner={isOwner}
            active={active}
            beats={beats}
            party={summaries.map((s) => s.id)}
            hero={hero}
            story={story}
            fight={fight && active ? <FightStrip fight={fight} mine={hero?.id} /> : null}
            onStart={onStart}
          />
        ) : (
          <>
            {asked.map((r) => (
              <div key={r.id} className="request" role="group" aria-label="Request from the Warden">
                <p>
                  <strong>The Warden asks:</strong> {r.text}
                </p>
                <Link className="button small primary as-link" to={`/c/${hero!.id}`}>
                  Answer on your sheet
                </Link>
              </div>
            ))}
            {story && (
              <section aria-labelledby="session-story">
                <h2 id="session-story">This session</h2>
                {story}
              </section>
            )}
            {active && runsIt && <WardenBox campaignId={campaign.id} uid={uid} />}
            {active && !runsIt && (
              <PlayerBox campaignId={campaign.id} uid={uid} who={hero?.name ?? myName} />
            )}
            {!runsIt && fight && active && <FightStrip fight={fight} mine={hero?.id} />}
            {hero && <MyCharacter id={hero.id} sheet={hero.sheet} />}
          </>
        )}
        {!tools && others.length > 0 && <PartyStrip party={others} />}
        {inApp ? (
          <details className="spare-dice">
            <summary>Dice</summary>
            {dice}
          </details>
        ) : (
          dice
        )}
      </div>
    </div>
  );
}

/** The rest of the party, at a glance. */
function PartyStrip({ party }: { party: Summary[] }) {
  return (
    <section aria-labelledby="with-you">
      <h2 id="with-you">With you</h2>
      <ul className="party-strip">
        {party.map((s) => (
          <li key={s.id} data-testid={`summary-${s.name}`}>
            <strong>{s.name}</strong> HP {s.hp.current} of {s.hp.full}
            {s.status !== 'ok' && ` · ${s.status}`}
            {s.deprived && ' · deprived'}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Between sessions: where the story was left. */
function Between({
  last,
  isOwner,
  inApp,
}: {
  last: PlaySession | undefined;
  isOwner: boolean;
  inApp: boolean;
}) {
  return (
    <section aria-labelledby="between">
      <h2 id="between">{last ? 'Previously, in your story' : 'Ready when you are'}</h2>
      {last ? (
        last.summary ? (
          <p className="note prewrap">{last.summary}</p>
        ) : (
          <p className="muted">
            Session {last.number} has no summary yet.
            {isOwner && ' You can write one, or have the app draft it, under Look back.'}
          </p>
        )
      ) : (
        <p>
          {isOwner
            ? inApp
              ? 'When everyone who is playing has a character here, begin.'
              : 'When everyone is here, start the session. From then on, what you all say and do is kept.'
            : 'The game has not started yet. What everyone says and does will appear here.'}
        </p>
      )}
    </section>
  );
}

const SPEAKER: Record<string, string> = {
  narration: 'The Warden',
  result: 'The rules',
  roll: 'Dice',
  change: 'Sheet',
  fight: 'Fight',
};
const SHOWN_AT_FIRST = 40;

/** What a line is, who said it, and the words. */
function speak(b: Beat): { kind: string; who: string; text: string } {
  if (b.kind === 'said') {
    const at = b.text.indexOf(': ');
    return { kind: 'player', who: b.text.slice(0, at), text: b.text.slice(at + 2) };
  }
  // A story beat is the Warden speaking, whoever the Warden is.
  if (!b.kind) return { kind: 'narration', who: 'The Warden', text: b.text };
  return {
    kind: b.kind === 'narration' ? 'narration' : 'result',
    who: SPEAKER[b.kind] ?? '',
    text: b.text,
  };
}

/** This session's part of the timeline, oldest first, as it happens. */
function Stream({ lines, empty }: { lines: Beat[] | undefined; empty?: string }) {
  const [all, setAll] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const count = lines?.length ?? 0;
  const seen = useRef<number>(undefined);
  useEffect(() => {
    if (lines === undefined) return;
    // New lines are brought into view; the ones already there on opening are not chased.
    if (seen.current !== undefined && count > seen.current)
      end.current?.scrollIntoView?.({ block: 'nearest' });
    seen.current = count;
  }, [lines, count]);
  if (lines === undefined) return <p className="muted">Loading…</p>;
  const shown = all ? lines : lines.slice(-SHOWN_AT_FIRST);
  return (
    <>
      {lines.length === 0 && empty && <p className="muted">{empty}</p>}
      {shown.length < lines.length && (
        <button type="button" className="link-button" onClick={() => setAll(true)}>
          Show the {lines.length - shown.length} earlier lines
        </button>
      )}
      <ol className="story" aria-label="The story so far" aria-live="polite">
        {shown.map((b) => {
          const line = speak(b);
          return (
            <li key={b.id} className={`story-${line.kind}${b.milestone ? ' story-milestone' : ''}`}>
              <span className="story-who">
                {line.who}
                {b.private && ' · only you'}
              </span>
              <p>{line.text}</p>
            </li>
          );
        })}
      </ol>
      <div ref={end} />
    </>
  );
}

const NOT_SAVED = 'That could not be saved. Check your connection and try again.';

/** A person running the game writes down what happens. */
function WardenBox({ campaignId, uid }: { campaignId: string; uid: string }) {
  const cards = useCards(campaignId, true);
  const [text, setText] = useState('');
  const [milestone, setMilestone] = useState(false);
  const [secret, setSecret] = useState(false);
  const [cardId, setCardId] = useState('');
  const [reveal, setReveal] = useState(true);
  const [problem, setProblem] = useState<string>();
  const about = cards.find((c) => c.id === cardId);
  const fail = () => setProblem(NOT_SAVED);

  const add = (event: FormEvent) => {
    event.preventDefault();
    if (!text.trim()) return;
    setProblem(undefined);
    addBeat(campaignId, uid, {
      text: text.trim(),
      milestone,
      private: secret,
      cardId: cardId || null,
    }).catch(fail);
    // Telling the table about a planned card can reveal it in the same breath.
    if (about?.status === 'planned' && reveal && !secret)
      setCardStatus(campaignId, about.id, 'met').catch(fail);
    setText('');
    setMilestone(false);
    setSecret(false);
    setCardId('');
    setReveal(true);
  };

  return (
    <form className="form composer" aria-label="Add a story beat" onSubmit={add}>
      <label>
        What just happened?
        <input
          value={text}
          maxLength={500}
          placeholder="One sentence is enough."
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <div className="checks">
        <label className="check">
          <input
            type="checkbox"
            checked={milestone}
            onChange={(e) => setMilestone(e.target.checked)}
          />
          Milestone
        </label>
        <label className="check">
          <input type="checkbox" checked={secret} onChange={(e) => setSecret(e.target.checked)} />
          Only I can see this
        </label>
      </div>
      {cards.length > 0 && (
        <label>
          About (optional)
          <select value={cardId} onChange={(e) => setCardId(e.target.value)}>
            <option value="">Nothing in particular</option>
            {cards.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      )}
      {about?.status === 'planned' && !secret && (
        <label className="check">
          <input type="checkbox" checked={reveal} onChange={(e) => setReveal(e.target.checked)} />
          Reveal {about.name} to the players as well
        </label>
      )}
      {problem && (
        <p className="error" role="alert">
          {problem}
        </p>
      )}
      <div className="button-row">
        <button type="submit" className="button primary" disabled={!text.trim()}>
          Add to the story
        </button>
        <Dictate onHeard={(words) => setText((t) => `${t} ${words}`.trim().slice(0, 500))} />
      </div>
    </form>
  );
}

/** With a person as the Warden, a player may write down what their character does or says. */
function PlayerBox({ campaignId, uid, who }: { campaignId: string; uid: string; who: string }) {
  const [text, setText] = useState('');
  const [problem, setProblem] = useState<string>();
  return (
    <form
      className="form composer"
      aria-label="Add to the story"
      onSubmit={(event) => {
        event.preventDefault();
        if (!text.trim()) return;
        setProblem(undefined);
        const words = text.trim();
        writeBeat(campaignId, uid, { text: `${who}: ${words}`, kind: 'said' }).catch(() => {
          setProblem(NOT_SAVED);
          setText(words);
        });
        setText('');
      }}
    >
      <label>
        What does {who} do or say? (optional)
        <input
          value={text}
          maxLength={400}
          placeholder="Everyone sees it, and it is kept with the story"
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      {problem && (
        <p className="error" role="alert">
          {problem}
        </p>
      )}
      <div className="button-row">
        <button type="submit" className="button" disabled={!text.trim()}>
          Add to the story
        </button>
        <Dictate onHeard={(words) => setText((t) => `${t} ${words}`.trim().slice(0, 400))} />
      </div>
    </form>
  );
}

/** Playing with the in-app Warden: say what you do, and it answers in the same story. */
function WithInAppWarden({
  campaign,
  uid,
  isOwner,
  active,
  beats,
  party,
  hero,
  story,
  fight,
  onStart,
}: {
  campaign: Campaign;
  uid: string;
  isOwner: boolean;
  active: PlaySession | null;
  beats: Beat[] | undefined;
  party: string[];
  hero: CharacterDoc | undefined;
  story: ReactNode;
  fight: ReactNode;
  onStart: () => Promise<void>;
}) {
  const { pending: asked, suggestions } = usePlayState(campaign.id);
  // A roll owed by a character who has left the campaign no longer holds the story up.
  const pending = active && asked && party.includes(asked.characterId) ? asked : null;
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [roll, setRoll] = useState<number>();
  const input = useRef<HTMLInputElement>(null);
  const begun = (beats ?? []).some((b) => b.kind === 'narration');

  const send = async (action: () => Promise<unknown>, onRefused?: () => void) => {
    setBusy(true);
    setProblem(undefined);
    try {
      await action();
    } catch (error) {
      setProblem((error as Error).message);
      onRefused?.();
    } finally {
      setBusy(false);
    }
  };
  const say = (words: string) => {
    if (!words.trim() || busy) return;
    setText('');
    // What was typed comes back if it could not be sent.
    void send(
      () => sayToWarden(campaign.id, words.trim()),
      () => setText(words),
    );
  };
  const throwIt = (value: number) => {
    if (busy) return;
    setRoll(undefined);
    void send(() => rollForWarden(campaign.id, value));
  };
  const begin = () =>
    void send(async () => {
      if (!active) await onStart();
      await openScene(campaign.id);
    });
  const mine = (p: PendingRoll) => p.characterId.startsWith(`${uid}_`) || isOwner;

  return (
    <section aria-label="The story">
      {active && <Voice beats={beats} />}
      {story}
      {problem && (
        <p className="error" role="alert">
          {problem}
        </p>
      )}
      {!begun && (active ? beats !== undefined : isOwner) && (
        <div className="panel begin">
          <button
            type="button"
            className="button primary wide"
            disabled={busy || party.length === 0}
            onClick={begin}
          >
            {busy ? 'The Warden is setting the scene…' : 'Begin the story'}
          </button>
          {party.length === 0 && (
            <p className="hint">Someone needs a character here first. Then the story can begin.</p>
          )}
        </div>
      )}
      {pending ? (
        <div className="panel alert" role="group" aria-label="A roll is needed">
          <p>
            <strong>{pending.label}</strong>
          </p>
          {mine(pending) ? (
            <>
              <RollInput
                label="Your roll"
                spec={{ count: 1, sides: pending.sides }}
                value={roll}
                onChange={setRoll}
                onRolled={throwIt}
              />
              <button
                type="button"
                className="button"
                disabled={busy || roll === undefined}
                onClick={() => throwIt(roll!)}
              >
                {busy ? 'The Warden is thinking…' : 'Send my own roll'}
              </button>
            </>
          ) : (
            <p className="hint">Waiting for that player to roll.</p>
          )}
        </div>
      ) : (
        active &&
        begun && (
          <>
            {suggestions.length > 0 && (
              <div className="button-row" role="group" aria-label="Suggestions">
                {suggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    className="button small"
                    disabled={busy}
                    onClick={() => say(s)}
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
            <form
              className="form composer"
              aria-label="What do you do?"
              onSubmit={(e: FormEvent) => {
                e.preventDefault();
                say(text);
              }}
            >
              <label>
                What do you do?
                <input
                  ref={input}
                  value={text}
                  maxLength={500}
                  placeholder="Say it in your own words"
                  onChange={(e) => setText(e.target.value)}
                />
              </label>
              <div className="button-row">
                <button type="submit" className="button primary" disabled={busy || !text.trim()}>
                  {busy ? 'The Warden is thinking…' : 'Send'}
                </button>
                <Dictate
                  onHeard={(words) => setText((t) => `${t} ${words}`.trim().slice(0, 500))}
                />
              </div>
            </form>
          </>
        )
      )}
      {fight}
      {hero && (
        <MyCharacter
          id={hero.id}
          sheet={hero.sheet}
          onUse={
            active && !pending
              ? (words) => {
                  setText(words);
                  input.current?.focus();
                }
              : undefined
          }
        />
      )}
      <p className="hint">
        The in-app Warden is an AI storyteller. The rules decide every roll and number.{' '}
        <a href="https://waymark-rpg.web.app/about/#ai">How it works</a>
      </p>
    </section>
  );
}

/** Reads new narration aloud, on this device. */
function Voice({ beats }: { beats: Beat[] | undefined }) {
  const [settings, setSettings] = useState<SpeechSettings>(() => loadSpeech());
  const [paused, setPaused] = useState(false);
  const voice = useMemo(() => deviceVoice(), []);
  const narrator = useRef<Narrator>(null);
  if (!narrator.current) narrator.current = new Narrator(voice, settings);
  const spoken = useRef<Set<string>>(undefined);

  useEffect(() => {
    if (beats === undefined) return;
    const told = beats.filter((b) => b.kind === 'narration');
    // What was already there when the page opened is not read out.
    if (spoken.current)
      for (const b of told) if (!spoken.current.has(b.id)) narrator.current!.say(b.text);
    spoken.current = new Set(told.map((b) => b.id));
  }, [beats]);
  useEffect(() => () => narrator.current?.stop(), []);

  const change = (next: SpeechSettings) => {
    setSettings(next);
    saveSpeech(next);
    narrator.current!.update(next);
  };
  if (!voice) return null;
  return (
    <div className="speech" role="group" aria-label="Narration voice">
      <label className="check">
        <input
          type="checkbox"
          checked={settings.on}
          onChange={(e) => change({ ...settings, on: e.target.checked })}
        />
        Read narration aloud
      </label>
      {settings.on && (
        <details>
          <summary>Voice</summary>
          <div className="button-row">
            <button
              type="button"
              className="button small"
              onClick={() => {
                if (paused) narrator.current!.resume();
                else narrator.current!.pause();
                setPaused(!paused);
              }}
            >
              {paused ? 'Resume' : 'Pause'}
            </button>
            <button
              type="button"
              className="button small"
              onClick={() => narrator.current!.replay()}
            >
              Replay
            </button>
            <label className="inline-field">
              Speed
              <select
                value={settings.rate}
                onChange={(e) => change({ ...settings, rate: Number(e.target.value) })}
              >
                <option value={0.8}>Slow</option>
                <option value={1}>Normal</option>
                <option value={1.25}>Fast</option>
              </select>
            </label>
            {voice.voices().length > 1 && (
              <label className="inline-field">
                Voice
                <select
                  value={settings.voice ?? ''}
                  onChange={(e) => change({ ...settings, voice: e.target.value || null })}
                >
                  <option value="">The device&rsquo;s usual voice</option>
                  {voice.voices().map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
        </details>
      )}
    </div>
  );
}
