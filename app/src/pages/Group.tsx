import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  deleteCampaign,
  leaveCampaign,
  removeMember,
  setMyControl,
  type Campaign,
  type Member,
} from '../data/campaigns';
import type { CharacterDoc } from '../data/characters';
import { setAiWarden } from '../data/play';
import { useCharacterStore } from '../data/useCharacters';
import { ConfirmButton } from '../ui/ConfirmButton';

/** How the Warden may change a player's sheet: a choice the player makes. */
export function ControlChoice({ campaignId, me }: { campaignId: string; me: Member }) {
  // The choice shows at once; the saved value follows.
  const [chosen, setChosen] = useState<Member['control']>();
  const [problem, setProblem] = useState(false);
  return (
    <>
      <fieldset className="choices">
        <legend>How may the Warden change your sheet?</legend>
        {(
          [
            ['ask', 'Ask me first. Each change waits for me to accept it.'],
            ['direct', 'Directly. Changes apply at once, which keeps fights moving.'],
          ] as [Member['control'], string][]
        ).map(([value, label]) => (
          <label key={value} className="choice">
            <input
              type="radio"
              name="control"
              checked={(chosen ?? me.control) === value}
              onChange={() => {
                setChosen(value);
                setProblem(false);
                setMyControl(campaignId, me.uid, value).catch(() => {
                  setChosen(undefined);
                  setProblem(true);
                });
              }}
            />
            <span>{label}</span>
          </label>
        ))}
      </fieldset>
      {problem && (
        <p className="error" role="alert">
          That could not be saved. Check your connection and try again.
        </p>
      )}
    </>
  );
}

/** For someone with no character here: bring one, or make one. */
export function WhoAreYou({
  campaignId,
  characters,
  me,
}: {
  campaignId: string;
  characters: CharacterDoc[];
  /** Given when a person is the Warden, who may want to change the sheet. */
  me?: Member;
}) {
  const store = useCharacterStore();
  return (
    <section className="panel" aria-labelledby="who">
      <h2 id="who">Who are you playing?</h2>
      {me && <ControlChoice campaignId={campaignId} me={me} />}
      <div className="button-row">
        {characters.map((c) => (
          <button
            key={c.id}
            type="button"
            className="button primary"
            onClick={() => store.edit(c.id, { campaignId })}
          >
            Bring {c.name} in
          </button>
        ))}
        {characters.length === 0 && (
          <Link className="button primary as-link" to={`/new?campaign=${campaignId}`}>
            Make a character
          </Link>
        )}
      </div>
      {characters.length === 0 && <p className="hint">It takes about ten minutes.</p>}
    </section>
  );
}

interface Props {
  campaign: Campaign;
  members: Member[];
  present: Set<string>;
  uid: string;
  isOwner: boolean;
  readOnly: boolean;
  here: CharacterDoc[];
  elsewhere: CharacterDoc[];
  onPrepare: () => void;
}

/** Everything about the people: who is in, how to join, and what each has allowed. */
export function Group({
  campaign,
  members,
  present,
  uid,
  isOwner,
  readOnly,
  here,
  elsewhere,
  onPrepare,
}: Props) {
  const store = useCharacterStore();
  const navigate = useNavigate();
  const [problem, setProblem] = useState<string>();
  const inApp = campaign.aiWarden === true;
  const me = members.find((m) => m.uid === uid);
  const run = async (action: () => Promise<unknown>) => {
    setProblem(undefined);
    try {
      await action();
    } catch (error) {
      setProblem((error as Error).message);
    }
  };
  const role = (m: Member) =>
    m.role === 'warden'
      ? inApp
        ? 'Host'
        : 'Warden'
      : inApp
        ? 'player'
        : m.control === 'direct'
          ? 'player · Warden may change their sheet'
          : 'player · asks first';

  return (
    <>
      {problem && (
        <p className="error" role="alert">
          {problem}
        </p>
      )}
      <fieldset className="plain" disabled={readOnly}>
        {isOwner && <Invite campaign={campaign} />}

        <section aria-labelledby="players">
          <h2 id="players">Who is here</h2>
          <ul className="party">
            {members.map((m) => (
              <li key={m.uid}>
                <span>
                  <strong>{m.displayName}</strong>
                  {present.has(m.uid) && <span className="tag here">here now</span>}
                  <span className="muted"> {role(m)}</span>
                </span>
                {isOwner && m.role !== 'warden' && (
                  <ConfirmButton
                    className="button small"
                    label={`Remove ${m.displayName}`}
                    confirm={`Yes, remove ${m.displayName}`}
                    onConfirm={() => run(() => removeMember(campaign.id, m.uid))}
                  >
                    Remove
                  </ConfirmButton>
                )}
              </li>
            ))}
          </ul>
          {isOwner && members.length > 1 && (
            <p className="hint">
              Removing someone also changes the join code, so the old one no longer lets them in.
            </p>
          )}
        </section>

        {here.length > 0 ? (
          <section aria-labelledby="yours">
            <h2 id="yours">Your character here</h2>
            {here.map((c) => (
              <p key={c.id} className="row">
                <Link to={`/c/${c.id}`}>{c.name}</Link>
                <ConfirmButton
                  className="button small"
                  confirm={`Yes, take ${c.name} out`}
                  onConfirm={() => store.edit(c.id, { campaignId: null })}
                >
                  Take out of this campaign
                </ConfirmButton>
              </p>
            ))}
            {me && !isOwner && !inApp && <ControlChoice campaignId={campaign.id} me={me} />}
          </section>
        ) : (
          isOwner &&
          !inApp && (
            <section aria-labelledby="yours">
              <h2 id="yours">Playing a character as well?</h2>
              <p className="hint">Some Wardens do. You can bring one of your own.</p>
              <div className="button-row">
                {elsewhere.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className="button small"
                    onClick={() => store.edit(c.id, { campaignId: campaign.id })}
                  >
                    Bring {c.name} in
                  </button>
                ))}
                {elsewhere.length === 0 && (
                  <Link className="button small as-link" to={`/new?campaign=${campaign.id}`}>
                    Make one
                  </Link>
                )}
              </div>
            </section>
          )
        )}

        {isOwner && (
          <section aria-labelledby="who-runs">
            <h2 id="who-runs">Who runs the game</h2>
            {inApp ? (
              <>
                <p>
                  The in-app Warden tells this story, and you are its host. You can take over as
                  Warden whenever you like.
                </p>
                <div className="button-row">
                  <button
                    type="button"
                    className="button small"
                    onClick={() => run(() => setAiWarden(campaign.id, false))}
                  >
                    Run it myself again
                  </button>
                  <button type="button" className="button small" onClick={onPrepare}>
                    Look behind the screen
                  </button>
                </div>
                <p className="hint">
                  Behind the screen are the story&rsquo;s secrets: people and places you have not
                  met yet. Look only if something needs putting right.
                </p>
              </>
            ) : (
              <>
                <p>
                  You are the Warden. Or let the app take the Warden&rsquo;s chair, so that everyone
                  can play a character: it tells the story and reads it aloud, and the rules decide
                  every roll. That needs the In-app Warden plan, which is coming soon.
                </p>
                <button
                  type="button"
                  className="button small"
                  onClick={() => run(() => setAiWarden(campaign.id, true))}
                >
                  Let the app run this campaign
                </button>
              </>
            )}
          </section>
        )}
      </fieldset>

      <section className="danger-zone">
        <ConfirmButton
          className="link-button"
          confirm={isOwner ? 'Yes, delete it for everyone' : 'Yes, leave'}
          onConfirm={() =>
            run(async () => {
              await (isOwner ? deleteCampaign(campaign.id) : leaveCampaign(campaign.id));
              navigate('/');
            })
          }
        >
          {isOwner ? 'Delete this campaign' : 'Leave this campaign'}
        </ConfirmButton>
      </section>
    </>
  );
}

function Invite({ campaign }: { campaign: Campaign }) {
  const link = `${window.location.origin}/join/${campaign.joinCode}`;
  const [qr, setQr] = useState<string>();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void import('qrcode')
      .then((QR) => QR.toDataURL(link, { margin: 1, width: 220 }))
      .then((url) => !cancelled && setQr(url));
    return () => {
      cancelled = true;
    };
  }, [link]);
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: campaign.name, url: link });
      else {
        await navigator.clipboard.writeText(link);
        setCopied(true);
      }
    } catch {
      // Closing the share sheet is a choice, not a fault.
    }
  };
  return (
    <section aria-labelledby="invite">
      <h2 id="invite">Invite players</h2>
      <p>Players join with this code or link. They do not need an account.</p>
      <p className="join-code" data-testid="join-code">
        {campaign.joinCode}
      </p>
      <div className="button-row">
        <button type="button" className="button small" onClick={() => void share()}>
          {copied ? 'Link copied' : 'Share the link'}
        </button>
      </div>
      <details>
        <summary>Show a picture to scan</summary>
        <p className="hint join-link">{link}</p>
        {qr && (
          <img
            className="qr"
            src={qr}
            width={220}
            height={220}
            alt={`QR code that opens ${link}`}
          />
        )}
      </details>
    </section>
  );
}

/** A small run of links between the parts of Prepare. */
export function Parts<T extends string>({
  label,
  parts,
  current,
  onChoose,
}: {
  label: string;
  parts: readonly { id: T; label: string }[];
  current: T;
  onChoose: (id: T) => void;
}): ReactNode {
  return (
    <nav className="parts" aria-label={label}>
      {parts.map((p) => (
        <button
          key={p.id}
          type="button"
          className={p.id === current ? 'part current' : 'part'}
          aria-current={p.id === current ? 'page' : undefined}
          onClick={() => onChoose(p.id)}
        >
          {p.label}
        </button>
      ))}
    </nav>
  );
}
