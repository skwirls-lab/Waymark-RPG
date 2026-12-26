import { armorValue, status } from '@waymark/rules';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth';
import { useAccount, useTidyKeep } from '../data/account';
import type { Membership } from '../data/campaigns';
import { useSessions } from '../data/record';
import { useMemberships } from '../data/useCampaign';
import { useCharacterStore } from '../data/useCharacters';
import { Logo } from '../Logo';
import { ConfirmButton } from '../ui/ConfirmButton';
import { AskRules } from './AskRules';
import { JoinCampaignForm, RedeemHandoverForm, StartCampaignForm } from './CampaignForms';

export function Home() {
  const { user, signOut, upgradeWithGoogle, error } = useAuth();
  const memberships = useMemberships(user!.uid);
  const [form, setForm] = useState<'start' | 'join' | 'redeem' | null>(null);
  const { characters, problem } = useCharacterStore();
  const name = user?.isAnonymous ? 'guest' : (user?.displayName ?? 'traveler');
  const account = useAccount(user!.uid);
  const limit = account.limits.characters;
  useTidyKeep(user!.uid, account, characters?.length);
  return (
    <>
      <header className="app-header">
        <span className="brand">
          <Logo size={32} />
          Waymark
        </span>
        <span className="button-row">
          <Link to="/rules" className="button small as-link">
            Rules
          </Link>
          <Link to="/account" className="button small as-link">
            Account
          </Link>
          {user?.isAnonymous ? (
            // A guest cannot sign back in: signing out is losing everything.
            <ConfirmButton
              className="button small"
              confirm="Lose everything and sign out"
              onConfirm={() => void signOut()}
            >
              Sign out
            </ConfirmButton>
          ) : (
            <button type="button" className="button small" onClick={signOut}>
              Sign out
            </button>
          )}
        </span>
      </header>
      <main className="screen">
        <h1>Welcome, {name}</h1>
        {problem && (
          <p className="error" role="alert">
            {problem}
          </p>
        )}
        <h2 className="sr-only">What did you come to do?</h2>
        <div className="doors">
          <button
            type="button"
            className="door"
            aria-expanded={form === 'join'}
            onClick={() => setForm(form === 'join' ? null : 'join')}
          >
            <strong>Join a game</strong>
            <span>I have a code</span>
          </button>
          <Link to="/story" className="door">
            <strong>Play with the in-app Warden</strong>
            <span>Alone, or with friends</span>
          </Link>
          <button
            type="button"
            className="door"
            aria-expanded={form === 'start'}
            onClick={() => setForm(form === 'start' ? null : 'start')}
          >
            <strong>Run a game</strong>
            <span>I am the Warden</span>
          </button>
          {characters !== undefined && characters.length < limit ? (
            <Link to="/new" className="door">
              <strong>Make a character</strong>
              <span>About ten minutes</span>
            </Link>
          ) : (
            <Link to="/rules" className="door">
              <strong>Look up a rule</strong>
              <span>The whole rulebook</span>
            </Link>
          )}
        </div>
        {form === 'join' && (
          <>
            <JoinCampaignForm />
            <p className="hint">
              Taking over a character your Warden has been running?{' '}
              <button type="button" className="link-button" onClick={() => setForm('redeem')}>
                Use a hand-over code
              </button>
            </p>
          </>
        )}
        {form === 'start' && <StartCampaignForm />}
        {form === 'redeem' && <RedeemHandoverForm />}

        <h2>Your campaigns</h2>
        {memberships === undefined && <p className="muted">Loading…</p>}
        {memberships?.length === 0 && <p className="muted">You are not in a campaign yet.</p>}
        <ul className="character-list">
          {memberships?.map((m) => (
            <CampaignCard key={m.campaignId} membership={m} />
          ))}
        </ul>

        <h2>Your characters</h2>
        {characters === undefined && <p className="muted">Loading…</p>}
        {characters?.length === 0 && <p className="muted">You have no character yet.</p>}
        <ul className="character-list">
          {characters?.map((c) => (
            <li key={c.id}>
              <Link to={`/c/${c.id}`} className="character-card">
                <strong>
                  {c.name}
                  {!account.characterInUse(c.id, c.slot) && (
                    <span className="tag warn">Read-only</span>
                  )}
                </strong>
                <span className="muted">{c.sheet.background}</span>
                <span>
                  HP {c.sheet.hp.current} of {c.sheet.hp.full} · Armor {armorValue(c.sheet)}
                  {status(c.sheet) !== 'ok' && ` · ${status(c.sheet)}`}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        {characters !== undefined && characters.length >= limit && account.plan === 'free' && (
          <p className="fineprint">
            A free account holds one character. Delete this one to make another, or{' '}
            <Link to="/account">see the paid plan</Link>.
          </p>
        )}

        <h2>Your worlds</h2>
        <p>
          Make your own Origins, Abilities, gear and creatures, and use them in any character or
          campaign. <Link to="/worlds">Open your worlds</Link>
        </p>

        <AskRules />
        <p className="fineprint">
          New here? <a href="https://waymark-rpg.web.app/guide/">A short guide to the app</a> ·{' '}
          <a href="https://waymark-rpg.web.app/rules/">The rules</a>
        </p>

        {user?.isAnonymous && (
          <div className="note">
            <p>You are playing as a guest. Nothing personal is stored about you.</p>
            <p>
              Create an account to keep your character and campaigns on any device. Without one,
              signing out or clearing this browser loses them for good.
            </p>
            <button type="button" className="button small" onClick={upgradeWithGoogle}>
              Create an account with Google
            </button>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
          </div>
        )}
      </main>
    </>
  );
}

const ago = (at: number): string => {
  const days = Math.floor((Date.now() - at) / 86_400_000);
  return days < 1 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
};

/** A campaign, and whether anything is happening in it. */
function CampaignCard({ membership: m }: { membership: Membership }) {
  const { sessions, active, loaded } = useSessions(m.campaignId);
  const last = sessions.at(-1);
  return (
    <li>
      <Link to={`/k/${m.campaignId}`} className="character-card">
        <strong>
          {m.name}
          {active && <span className="tag here">Being played now</span>}
        </strong>
        <span className="muted">
          {m.role === 'warden' ? 'Yours' : 'You are a player'}
          {!loaded
            ? ''
            : active
              ? ` · Session ${active.number}: rejoin`
              : last
                ? ` · Last played ${ago(last.endedAt ?? last.startedAt)}`
                : ' · Not started yet'}
        </span>
      </Link>
    </li>
  );
}
