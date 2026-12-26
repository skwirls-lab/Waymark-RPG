import { type AiResult } from '@waymark/rules';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { askAi } from '../data/ai';
import {
  CARD_KIND_LABEL,
  CARD_STATUS_LABEL,
  addBeat,
  deleteBeat,
  saveCard,
  saveSessionSummary,
  setCardStatus,
  updateBeat,
  useCards,
  useSessionBeats,
  type Beat,
  type Card,
  type PlaySession,
} from '../data/record';
import { AiNote, AiSuggest } from '../ui/AiSuggest';
import { ConfirmButton } from '../ui/ConfirmButton';
import { BriefSection, Cards } from './Story';

const when = (at: number) =>
  new Date(at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
const clock = (at: number) => new Date(at).toLocaleTimeString([], { timeStyle: 'short' });

const KIND_TAG: Record<NonNullable<Beat['kind']>, string> = {
  fight: 'Fight',
  roll: 'Roll',
  change: 'Sheet',
  said: 'Player',
  narration: 'Warden',
  result: 'Rules',
};

/** The story itself, as opposed to the bookkeeping around it. */
const isStory = (b: Beat) => !b.kind || b.kind === 'said' || b.kind === 'narration' || b.milestone;

const length = (ms: number) => {
  const minutes = Math.max(1, Math.round(ms / 60_000));
  return minutes < 60
    ? `${minutes} min`
    : `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')} min`;
};

/** A session's heading on the timeline: when it was, who ran it, who played, and its summary. */
function SessionHeader({
  campaignId,
  session,
  running,
  isWarden,
  hasLines,
}: {
  campaignId: string;
  session: PlaySession;
  running: boolean;
  isWarden: boolean;
  hasLines: boolean;
}) {
  const [draft, setDraft] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const summarise = async () => {
    setBusy(true);
    setProblem(undefined);
    try {
      const answer = await askAi('recap', { campaignId, sessionId: session.id });
      setDraft(`${answer.proposal.title}. ${answer.proposal.summary}`);
    } catch (error) {
      setProblem((error as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <header className="session-head">
      <h3>
        Session {session.number}
        {running && <span className="tag">Being played now</span>}
      </h3>
      <p className="muted" data-testid={`session-${session.number}`}>
        {when(session.startedAt)}
        {session.endedAt ? ` · ${length(session.endedAt - session.startedAt)}` : ''} ·{' '}
        {session.wardenKind === 'ai' ? 'The in-app Warden' : 'Run by a person'}
        {session.players.length > 0 ? ` · ${session.players.join(', ')}` : ''}
      </p>
      {session.summary && draft === undefined && <p className="note prewrap">{session.summary}</p>}
      {isWarden && draft !== undefined && (
        <div role="group" aria-label={`Summary of session ${session.number}`}>
          <label className="form-row">
            Summary
            <textarea
              rows={5}
              maxLength={4000}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />
          </label>
          <div className="button-row">
            <button
              type="button"
              className="button small primary"
              onClick={() => {
                saveSessionSummary(campaignId, session, draft.trim()).catch(() =>
                  setProblem('That could not be saved. Check your connection and try again.'),
                );
                setDraft(undefined);
              }}
            >
              Save summary
            </button>
            <button type="button" className="button small" onClick={() => setDraft(undefined)}>
              Cancel
            </button>
          </div>
        </div>
      )}
      {isWarden && draft === undefined && !running && (
        <div className="button-row">
          <button type="button" className="button small" onClick={() => setDraft(session.summary)}>
            {session.summary ? 'Edit the summary' : 'Write a summary'}
          </button>
          {hasLines && (
            <button
              type="button"
              className="button small ai-button"
              disabled={busy}
              onClick={summarise}
            >
              {busy ? 'Thinking…' : 'Write one for me'}
            </button>
          )}
        </div>
      )}
      {problem && (
        <p className="error" role="alert">
          {problem}
        </p>
      )}
    </header>
  );
}

interface LookBackProps {
  campaignId: string;
  uid: string;
  isWarden: boolean;
  /** Over the plan's limit: everything can be read and nothing changed. */
  readOnly?: boolean;
  sessions: PlaySession[];
  active: PlaySession | null;
}

/**
 * The story so far: each session with its summary, and what happened in it.
 * The latest session is open; the others are loaded when someone opens them.
 */
export function LookBack({
  campaignId,
  uid,
  isWarden,
  readOnly = false,
  sessions,
  active,
}: LookBackProps) {
  const cards = useCards(campaignId, isWarden);
  const [everything, setEverything] = useState(true);
  const newestFirst = [...sessions].reverse();
  return (
    <>
      <section aria-labelledby="timeline">
        <h2 id="timeline">The story so far</h2>
        {sessions.length === 0 ? (
          <p className="muted">
            Nothing has happened yet. Each session is kept here: what was said and done, every roll,
            and a summary.
          </p>
        ) : (
          <label className="form-row">
            Show
            <select
              value={everything ? 'all' : 'story'}
              onChange={(e) => setEverything(e.target.value === 'all')}
            >
              <option value="all">Everything</option>
              <option value="story">The story only: no rolls, sheet changes or fight turns</option>
            </select>
          </label>
        )}
        {sessions.length > 0 && (
          <p>
            <Link to={`/k/${campaignId}/chronicle`}>The chronicle: a copy to print or keep</Link>
          </p>
        )}
        {newestFirst.map((session, i) => (
          <SessionRecord
            key={session.id}
            campaignId={campaignId}
            uid={uid}
            session={session}
            running={active?.id === session.id}
            latest={i === 0}
            isWarden={isWarden}
            canEdit={isWarden && !readOnly}
            everything={everything}
            cards={cards}
          />
        ))}
      </section>
      {!isWarden && (
        <>
          <Cards campaignId={campaignId} uid={uid} isWarden={false} party={[]} />
          <BriefSection campaignId={campaignId} isWarden={false} />
        </>
      )}
    </>
  );
}

/** One session: its heading and summary, and its lines once it is opened. */
function SessionRecord({
  campaignId,
  uid,
  session,
  running,
  latest,
  isWarden,
  canEdit,
  everything,
  cards,
}: {
  campaignId: string;
  uid: string;
  session: PlaySession;
  running: boolean;
  latest: boolean;
  isWarden: boolean;
  canEdit: boolean;
  everything: boolean;
  cards: Card[];
}) {
  const [open, setOpen] = useState(latest);
  const beats = useSessionBeats(campaignId, open ? session.id : null, isWarden);
  const [problem, setProblem] = useState<string>();
  const fail = () => setProblem('That could not be saved. Check your connection and try again.');
  const cardName = (id: string | null) => cards.find((c) => c.id === id)?.name;
  // Newest first: the last thing that happened matters most.
  const lines = (beats ?? []).filter((b) => everything || isStory(b)).reverse();
  return (
    <div className="session-group">
      <SessionHeader
        campaignId={campaignId}
        session={session}
        running={running}
        isWarden={canEdit}
        hasLines={!open || (beats ?? []).length > 0}
      />
      {problem && (
        <p className="error" role="alert">
          {problem}
        </p>
      )}
      {canEdit && latest && (beats ?? []).length > 0 && (
        <AiStory
          campaignId={campaignId}
          uid={uid}
          sessionId={session.id}
          running={running}
          cards={cards}
          onProblem={fail}
        />
      )}
      <button
        type="button"
        className="button small"
        aria-expanded={open}
        aria-label={`${open ? 'Hide' : 'Show'} what happened in session ${session.number}`}
        onClick={() => setOpen(!open)}
      >
        {open ? 'Hide what happened' : 'Show what happened'}
      </button>
      {open && beats !== undefined && lines.length === 0 && (
        <p className="muted">Nothing recorded.</p>
      )}
      {open && lines.length > 0 && (
        <ol className="record timeline" aria-label={`Session ${session.number}, newest first`}>
          {lines.map((b) => (
            <li
              key={b.id}
              className={
                [b.milestone ? 'milestone' : '', b.kind ? 'minor' : ''].join(' ').trim() ||
                undefined
              }
            >
              <span className="muted small">{clock(b.at)}</span>
              {b.milestone && <span className="tag">Milestone</span>}
              {b.kind && <span className="tag quiet">{KIND_TAG[b.kind]}</span>}
              {b.private && <span className="tag quiet">Only you</span>}
              {cardName(b.cardId) && <span className="tag quiet">{cardName(b.cardId)}</span>}
              <p>{b.text}</p>
              {canEdit && (
                <div className="button-row">
                  <button
                    type="button"
                    className="link-button"
                    onClick={() =>
                      updateBeat(campaignId, b.id, { milestone: !b.milestone }).catch(fail)
                    }
                  >
                    {b.milestone ? 'Not a milestone' : 'Mark as a milestone'}
                  </button>
                  <ConfirmButton
                    className="link-button"
                    label={`Delete beat: ${b.text}`}
                    confirm="Yes, delete for good"
                    onConfirm={() => void deleteBeat(campaignId, b.id).catch(fail)}
                  >
                    Delete
                  </ConfirmButton>
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

/** The AI's two jobs on the timeline: a recap to share, and record-keeping to approve. */
function AiStory({
  campaignId,
  uid,
  sessionId,
  running,
  cards,
  onProblem,
}: {
  campaignId: string;
  uid: string;
  sessionId: string;
  /** Whether this session is being played: the timeline takes new lines only then. */
  running: boolean;
  cards: Card[];
  onProblem: () => void;
}) {
  const [recap, setRecap] = useState<AiResult<'recap'>>();
  const [text, setText] = useState('');
  const [filing, setFiling] = useState<AiResult<'filing'>>();
  // What has been accepted or skipped, so each proposal is dealt with once.
  const [dealt, setDealt] = useState<string[]>([]);
  const deal = (key: string) => setDealt((d) => [...d, key]);
  const cardName = (id: string) => cards.find((c) => c.id === id)?.name ?? 'A card';

  return (
    <div className="panel">
      <h3>Let the app write it up</h3>
      <div className="ai-row">
        {running && (
          <AiSuggest
            action="recap"
            campaignId={campaignId}
            sessionId={sessionId}
            label="Recap the session"
            hint={false}
            onProposal={(proposal) => {
              setRecap(proposal);
              setText(`${proposal.title}. ${proposal.summary}`);
              setDealt([]);
            }}
          />
        )}
        <AiSuggest
          action="filing"
          campaignId={campaignId}
          sessionId={sessionId}
          label="Suggest filing"
          hint={false}
          onProposal={(proposal) => {
            setFiling(proposal);
            setDealt([]);
          }}
        />
      </div>

      {recap && (
        <div role="group" aria-label="Suggested recap">
          <AiNote />
          <label className="form-row">
            Recap
            <textarea
              rows={6}
              maxLength={2000}
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </label>
          <div className="button-row">
            <button
              type="button"
              className="button small primary"
              disabled={!text.trim()}
              onClick={() => {
                addBeat(campaignId, uid, {
                  text: text.trim(),
                  milestone: true,
                  private: false,
                  cardId: null,
                }).catch(onProblem);
                setRecap(undefined);
              }}
            >
              Add the recap to the timeline
            </button>
            <button type="button" className="button small" onClick={() => setRecap(undefined)}>
              Discard
            </button>
          </div>
          {recap.openThreads.length > 0 && (
            <ul className="record" aria-label="Suggested open threads">
              {recap.openThreads
                .filter((thread) => !dealt.includes(`thread:${thread}`))
                .map((thread) => (
                  <li key={thread}>
                    {thread}
                    <div className="button-row">
                      <button
                        type="button"
                        className="button small"
                        onClick={() => {
                          saveCard(
                            campaignId,
                            {
                              kind: 'thread',
                              name: thread.slice(0, 80),
                              text: '',
                              status: 'planned',
                            },
                            '',
                          ).catch(onProblem);
                          deal(`thread:${thread}`);
                        }}
                      >
                        Keep as an open thread
                      </button>
                    </div>
                  </li>
                ))}
            </ul>
          )}
        </div>
      )}

      {filing && (
        <div role="group" aria-label="Suggested filing">
          <AiNote />
          {filing.newCards.length + filing.changedCards.length === 0 && (
            <p className="muted">Nothing needs filing.</p>
          )}
          <ul className="record">
            {filing.newCards
              .filter((c) => !dealt.includes(`new:${c.name}`))
              .map((c) => (
                <li key={c.name}>
                  <strong>{c.name}</strong>
                  <span className="tag quiet">New {CARD_KIND_LABEL[c.kind].toLowerCase()}</span>
                  <p>{c.text}</p>
                  <div className="button-row">
                    <button
                      type="button"
                      className="button small primary"
                      aria-label={`Add a card for ${c.name}`}
                      onClick={() => {
                        saveCard(campaignId, { ...c, status: 'planned' }, '').catch(onProblem);
                        deal(`new:${c.name}`);
                      }}
                    >
                      Add
                    </button>
                    <button
                      type="button"
                      className="button small"
                      aria-label={`Skip ${c.name}`}
                      onClick={() => deal(`new:${c.name}`)}
                    >
                      Skip
                    </button>
                  </div>
                </li>
              ))}
            {filing.changedCards
              .filter((c) => !dealt.includes(`changed:${c.id}`))
              .map((c) => (
                <li key={c.id}>
                  <strong>{cardName(c.id)}</strong>
                  <span className="tag quiet">
                    Mark as {CARD_STATUS_LABEL[c.status].toLowerCase()}
                  </span>
                  <p>{c.why}</p>
                  <div className="button-row">
                    <button
                      type="button"
                      className="button small primary"
                      aria-label={`Accept the change to ${cardName(c.id)}`}
                      onClick={() => {
                        setCardStatus(campaignId, c.id, c.status).catch(onProblem);
                        deal(`changed:${c.id}`);
                      }}
                    >
                      Accept
                    </button>
                    <button
                      type="button"
                      className="button small"
                      aria-label={`Skip the change to ${cardName(c.id)}`}
                      onClick={() => deal(`changed:${c.id}`)}
                    >
                      Skip
                    </button>
                  </div>
                </li>
              ))}
          </ul>
          <p className="hint">
            New cards are added as planned, so players do not see them until you reveal them.
          </p>
        </div>
      )}
    </div>
  );
}
