import { useEffect, useState } from 'react';
import { askAi } from '../data/ai';
import { endSession, saveSessionSummary, type PlaySession } from '../data/record';

interface Props {
  campaignId: string;
  isWarden: boolean;
  aiWarden: boolean;
  /** The number the next session will have. */
  next: number;
  active: PlaySession | null;
  onStart: () => Promise<void>;
}

const FAILED = 'That could not be saved. Check your connection and try again.';

/**
 * A campaign is played in sessions: one sitting, started and ended. This
 * shows whether one is running, and lets the Warden start and end it.
 */
export function SessionBar({ campaignId, isWarden, aiWarden, next, active, onStart }: Props) {
  const [problem, setProblem] = useState<string>();
  const [, tick] = useState(0);
  // Keeps "42 min" moving while a session runs.
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => tick((n) => n + 1), 30_000);
    return () => clearInterval(timer);
  }, [active]);
  /**
   * Ends the session. With the in-app Warden nobody is taking notes, so the
   * app drafts the summary that greets everyone next time. If it cannot,
   * the session still ends, and one can be written later.
   */
  const end = async (session: PlaySession) => {
    const over = { ...session, endedAt: Date.now() };
    await endSession(campaignId, session);
    if (!aiWarden || session.summary) return;
    try {
      const { proposal } = await askAi('recap', { campaignId, sessionId: session.id });
      await saveSessionSummary(campaignId, over, `${proposal.title}. ${proposal.summary}`);
    } catch {
      // Nothing was recorded to write from, or the month's suggestions are used up.
    }
  };
  // The in-app Warden's sessions begin with "Begin the story", on the Play screen.
  if (aiWarden && !active) return null;
  const minutes = active ? Math.max(0, Math.round((Date.now() - active.startedAt) / 60_000)) : 0;
  const run = (action: () => Promise<void>) => {
    setProblem(undefined);
    action().catch(() => setProblem(FAILED));
  };

  return (
    <div
      className={active ? 'session-bar running' : 'session-bar'}
      role="group"
      aria-label="Session"
    >
      <p data-testid="session-status">
        {active ? (
          <>
            <strong>Session {active.number}</strong> is being played{' '}
            {minutes > 0 ? `· ${minutes} min` : ''}
          </>
        ) : (
          <>
            <strong>No session is being played.</strong>{' '}
            {isWarden
              ? 'Start one when you sit down to play.'
              : 'The Warden starts one when the group sits down to play.'}
          </>
        )}
      </p>
      {isWarden &&
        (active ? (
          <button type="button" className="button small" onClick={() => run(() => end(active))}>
            End the session
          </button>
        ) : (
          <button type="button" className="button small primary" onClick={() => run(onStart)}>
            Start session {next}
          </button>
        ))}
      {problem && (
        <p className="error" role="alert">
          {problem}
        </p>
      )}
    </div>
  );
}
