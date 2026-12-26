import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../auth';
import { CARD_KIND_LABEL, useBrief, useCards, useMilestones, useSessions } from '../data/record';
import { useCampaign } from '../data/useCampaign';
import { useTitle } from '../ui/useTitle';

const day = (at: number) => new Date(at).toLocaleDateString([], { dateStyle: 'long' });

/**
 * The campaign as something to keep: the setting, each session's summary and
 * turning points, and who and what was met. It is laid out to print, and
 * holds only what every player may see, so it can be handed to anyone.
 */
export function Chronicle() {
  const { cid } = useParams();
  const { user } = useAuth();
  const { campaign, summaries } = useCampaign(cid!, user!.uid);
  const { sessions, loaded } = useSessions(cid!);
  const milestones = useMilestones(cid!);
  // Asked for as a player would, so a planned card can never appear here.
  const cards = useCards(cid!, false);
  const brief = useBrief(cid!);
  const [copied, setCopied] = useState(false);
  useTitle(campaign ? `The chronicle of ${campaign.name}` : undefined);

  if (campaign === null) {
    return (
      <main className="screen">
        <h1>No such campaign</h1>
        <Link to="/">Back to the start</Link>
      </main>
    );
  }
  if (!campaign || !loaded) {
    return (
      <main className="screen center" aria-busy="true">
        <p className="lede">Loading…</p>
      </main>
    );
  }
  const met = cards.filter((c) => c.kind !== 'fight' && c.kind !== 'puzzle');
  const asText = () =>
    [
      `# ${campaign.name}`,
      brief.setting,
      summaries.length > 0 && `The party: ${summaries.map((s) => s.name).join(', ')}`,
      ...sessions.map((s) =>
        [
          `## Session ${s.number}, ${day(s.startedAt)}`,
          s.summary,
          ...milestones.filter((b) => b.sessionId === s.id).map((b) => `- ${b.text}`),
        ]
          .filter(Boolean)
          .join('\n\n'),
      ),
      met.length > 0 &&
        ['## Who and what was met', ...met.map((c) => `- ${c.name}: ${c.text}`)].join('\n'),
    ]
      .filter(Boolean)
      .join('\n\n');

  return (
    <main className="screen chronicle">
      <div className="print-hide">
        <p className="back">
          <Link to={`/k/${campaign.id}?tab=back`}>← {campaign.name}</Link>
        </p>
        <div className="button-row">
          <button type="button" className="button primary" onClick={() => window.print()}>
            Print, or save as a PDF
          </button>
          <button
            type="button"
            className="button"
            onClick={() =>
              void navigator.clipboard.writeText(asText()).then(
                () => setCopied(true),
                () => setCopied(false),
              )
            }
          >
            {copied ? 'Copied' : 'Copy as text'}
          </button>
        </div>
        <p className="hint">
          Everything here is known to the players. Write a summary for each session, and mark the
          turning points as milestones, and they appear here.
        </p>
      </div>
      <article>
        <p className="eyebrow">A Waymark chronicle</p>
        <h1>{campaign.name}</h1>
        {brief.setting && <p className="prewrap lede">{brief.setting}</p>}
        {summaries.length > 0 && (
          <p>
            <strong>The party:</strong> {summaries.map((s) => s.name).join(', ')}
          </p>
        )}
        {sessions.length === 0 && <p className="muted">The first page is still blank.</p>}
        {sessions.map((s) => {
          const turning = milestones.filter((b) => b.sessionId === s.id);
          return (
            <section key={s.id}>
              <h2>Session {s.number}</h2>
              <p className="muted">{day(s.startedAt)}</p>
              {s.summary && <p className="prewrap">{s.summary}</p>}
              {turning.length > 0 && (
                <ul>
                  {turning.map((b) => (
                    <li key={b.id}>{b.text}</li>
                  ))}
                </ul>
              )}
              {!s.summary && turning.length === 0 && (
                <p className="muted">No summary was written.</p>
              )}
            </section>
          );
        })}
        {met.length > 0 && (
          <section>
            <h2>Who and what was met</h2>
            <dl>
              {met.map((c) => (
                <div key={c.id}>
                  <dt>
                    <strong>{c.name}</strong>{' '}
                    <span className="muted">{CARD_KIND_LABEL[c.kind].toLowerCase()}</span>
                  </dt>
                  <dd>{c.text}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}
      </article>
    </main>
  );
}
