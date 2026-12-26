import { useState, type FormEvent } from 'react';
import { useTitle } from '../ui/useTitle';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth';
import { useAccount } from '../data/account';
import { createCampaign } from '../data/campaigns';
import { setAiWarden } from '../data/play';
import { loadAdventure, saveBrief } from '../data/record';
import { ADVENTURES } from './adventures';
import { STORIES } from './stories';

/**
 * Step one of three: what kind of story. The campaign is made here, and the
 * Play screen does the rest: who are you, and begin.
 */
export function StartStory() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { entitlement, limits } = useAccount(user!.uid);
  useTitle('What kind of story?');
  const [title, setTitle] = useState('');
  const [own, setOwn] = useState('');
  const [name, setName] = useState(user?.displayName ?? '');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const mine = title === 'own';
  const surprise = () => setTitle(STORIES[Math.floor(Math.random() * STORIES.length)]!.title);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const story = STORIES.find((s) => s.title === title);
    setBusy(true);
    setProblem(undefined);
    try {
      const { campaignId } = await createCampaign(
        story
          ? story.title
          : own
              .trim()
              .split(/[.!?\n]/)[0]!
              .slice(0, 40),
        name.trim(),
      );
      const brief = { setting: story ? story.setting : own.trim(), sessions: [] };
      // Where there is a ready adventure, the Warden gets its people, places and secrets.
      const adventure = ADVENTURES.find((a) => a.title === story?.title);
      if (adventure) await loadAdventure(campaignId, brief, adventure);
      else await saveBrief(campaignId, brief);
      await setAiWarden(campaignId, true);
      navigate(`/k/${campaignId}?tab=play`, { replace: true });
    } catch (error) {
      setProblem((error as Error).message);
      setBusy(false);
    }
  };

  const back = (
    <p className="back">
      <Link to="/">← Home</Link>
    </p>
  );
  if (entitlement === undefined) {
    return (
      <main className="screen center" aria-busy="true">
        <p className="lede">Loading…</p>
      </main>
    );
  }
  if (!limits.aiWarden) {
    return (
      <main className="screen">
        {back}
        <h1>Play with the in-app Warden</h1>
        <p>
          Nobody free to run the game? The app can take the Warden&rsquo;s chair, so that everyone
          plays a character, or you can play alone. It tells the story aloud, and the rules decide
          every roll.
        </p>
        <p className="note">
          <strong>Coming soon.</strong> It needs the In-app Warden plan, which is not open yet.
          Everything for playing with a person as the Warden is free, and works now.
        </p>
        <p>
          <Link className="button as-link" to="/">
            Back to the start
          </Link>
        </p>
      </main>
    );
  }
  return (
    <main className="screen">
      {back}
      <p className="eyebrow">Step 1 of 3</p>
      <h1>What kind of story?</h1>
      <form className="form" aria-label="Start a story" onSubmit={submit}>
        <button type="button" className="button" onClick={surprise}>
          Surprise me
        </button>
        <fieldset className="choices">
          <legend>Pick a beginning. What happens next is up to you.</legend>
          {STORIES.map((s) => (
            <label key={s.title} className="choice">
              <input
                type="radio"
                name="story"
                checked={title === s.title}
                onChange={() => setTitle(s.title)}
              />
              <span>
                <strong>{s.title}</strong> <span className="muted">{s.kind}</span>
                {title === s.title && <span className="summary-line">{s.setting}</span>}
              </span>
            </label>
          ))}
          <label className="choice">
            <input type="radio" name="story" checked={mine} onChange={() => setTitle('own')} />
            <span>
              <strong>My own idea</strong>
            </span>
          </label>
        </fieldset>
        {mine && (
          <label>
            Describe it in a sentence or two
            <textarea
              rows={4}
              maxLength={1500}
              value={own}
              placeholder="A lighthouse crew on a planet with no sun. The light has started to answer."
              onChange={(e) => setOwn(e.target.value)}
            />
          </label>
        )}
        <label>
          Your name, as the others will see it
          <input
            value={name}
            maxLength={40}
            autoComplete="nickname"
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        {problem && (
          <p className="error" role="alert">
            {problem}
          </p>
        )}
        <button
          type="submit"
          className="button primary"
          disabled={busy || !title || !name.trim() || (mine && own.trim().length < 5)}
        >
          {busy ? 'Setting up…' : 'Next: who are you?'}
        </button>
        <p className="hint">Playing with friends? You can invite them in a moment.</p>
      </form>
    </main>
  );
}
