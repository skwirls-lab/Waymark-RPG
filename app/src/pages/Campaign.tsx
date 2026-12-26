import { lazy, Suspense, useEffect, useState } from 'react';
import { useTitle } from '../ui/useTitle';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth';
import { useAccount } from '../data/account';
import { OPENING_SAVE, WARDEN_CHARACTER_IDS, createRequest } from '../data/campaigns';
import { startSession, useContent, useSessions } from '../data/record';
import { useCampaign, useCampaignCharacters, usePresence, useRequests } from '../data/useCampaign';
import { useCharacterStore } from '../data/useCharacters';
import { Group, Parts, WhoAreYou } from './Group';
import { LookBack } from './LookBack';
import { WardenParty } from './Party';
import { PlayScreen } from './PlayScreen';
import { SessionBar } from './SessionBar';
import { BriefSection, Cards, PrivateNotes, type Loot } from './Story';

// Only the Warden needs these, so only the Warden downloads them.
const Fight = lazy(() => import('./Fight').then((m) => ({ default: m.Fight })));
const Workshop = lazy(() => import('./Workshop').then((m) => ({ default: m.Workshop })));

/** A campaign has three moments, and a quiet fourth place for the people in it. */
type Tab = 'play' | 'prepare' | 'back' | 'group';
const LABEL: Record<Tab, string> = {
  play: 'Play',
  prepare: 'Prepare',
  back: 'Look back',
  group: 'Group',
};
const PARTS = [
  { id: 'setting', label: 'Setting and plans' },
  { id: 'cards', label: 'Cards' },
  { id: 'workshop', label: 'Workshop' },
  { id: 'notes', label: 'Notes' },
] as const;
type Part = (typeof PARTS)[number]['id'];

const WIDE = '(min-width: 68rem)';

/** Whether the screen is wide enough to show the Warden's tools beside the story. */
function useWide(): boolean {
  const [wide, setWide] = useState(() => window.matchMedia(WIDE).matches);
  useEffect(() => {
    const query = window.matchMedia(WIDE);
    const update = () => setWide(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return wide;
}

export function Campaign() {
  const { cid } = useParams();
  const { user } = useAuth();
  const uid = user!.uid;
  const store = useCharacterStore();
  const {
    campaign,
    members: memberList,
    summaries,
    wardenCharacters,
    isWarden: isOwner,
  } = useCampaign(cid!, uid);
  useTitle(campaign?.name);
  const members = memberList ?? [];
  const playerCharacters = useCampaignCharacters(cid!, isOwner);
  // The Warden sees every request; a player sees their own.
  const requests = useRequests(campaign ? cid! : null, isOwner ? null : uid);
  const { sessions, active, loaded } = useSessions(cid!);
  const content = useContent(isOwner ? cid! : null);
  const [params, setParams] = useSearchParams();
  const wide = useWide();
  const [offer, setOffer] = useState<Loot | null>(null);
  const account = useAccount(uid);
  const myName = members.find((m) => m.uid === uid)?.displayName ?? user?.displayName ?? 'Someone';
  const present = usePresence(memberList ? cid! : null, uid, myName);

  if (campaign === undefined || (campaign && !loaded)) {
    return (
      <main className="screen center" aria-busy="true">
        <p className="lede">Loading…</p>
      </main>
    );
  }
  // A removed player's open screen is not told the campaign is closed to them,
  // but they do see themselves leave the member list.
  const removed = memberList !== undefined && !memberList.some((m) => m.uid === uid);
  if (campaign === null || removed) {
    return (
      <main className="screen">
        <h1>No such campaign</h1>
        <p>It may have been deleted, or you may no longer be in it.</p>
        <p>
          <Link to="/">Back to the start</Link>
        </p>
      </main>
    );
  }

  const inApp = campaign.aiWarden === true;
  /** Someone running the game: its owner, unless the in-app Warden does. */
  const runsIt = isOwner && !inApp;
  const mine = store.characters ?? [];
  const here = mine.filter((c) => c.campaignId === campaign.id);
  const elsewhere = mine.filter((c) => c.campaignId !== campaign.id);
  const me = members.find((m) => m.uid === uid);
  // A campaign over the owner's plan limit can be read and not changed.
  const readOnly =
    isOwner && account.entitlement !== undefined && !account.campaignInUse(campaign.id);

  const asked = params.get('tab') as Tab | null;
  // A host reaches Prepare only by asking for it: it holds the story's secrets.
  const behindTheScreen = isOwner && inApp && asked === 'prepare';
  const tabs: Tab[] = [
    'play',
    ...(runsIt || behindTheScreen ? (['prepare'] as const) : []),
    'back',
    'group',
  ];
  // What someone most likely came for: the game if one is on; otherwise getting ready for it.
  const usual: Tab =
    active || !runsIt ? 'play' : sessions.length === 0 && members.length <= 1 ? 'group' : 'prepare';
  const tab = asked && tabs.includes(asked) ? asked : usual;
  const go = (next: Tab, part?: Part) =>
    setParams({ tab: next, ...(part ? { part } : {}) }, { replace: true });
  const part = PARTS.find((p) => p.id === params.get('part'))?.id ?? 'setting';

  const start = () =>
    startSession(campaign.id, {
      number: (sessions.at(-1)?.number ?? 0) + 1,
      wardenKind: inApp ? 'ai' : 'human',
      players: members.filter((m) => m.role !== 'warden' || inApp).map((m) => m.displayName),
    });

  /** Every player's character, but not the Warden's own: those are rolled by hand. */
  const askOpeningSaves = async () => {
    await Promise.all(
      summaries
        .filter((s) => s.ownerUid && s.ownerUid !== uid)
        .map((s) =>
          createRequest(campaign.id, {
            fromUid: uid,
            toUid: s.ownerUid!,
            characterId: s.id,
            kind: 'save',
            text: OPENING_SAVE,
            attribute: 'dex',
          }),
        ),
    );
  };

  const partyTools = isOwner && (
    <WardenParty
      campaign={campaign}
      uid={uid}
      wardenName={myName}
      members={members}
      summaries={summaries}
      wardenCharacters={wardenCharacters}
      playerCharacters={playerCharacters}
      requests={requests}
      canAddCharacter={WARDEN_CHARACTER_IDS.some(
        (id) => !wardenCharacters.some((c) => c.id === id),
      )}
      gear={content.gear}
      offer={offer}
      onOfferDone={() => setOffer(null)}
    />
  );
  const loading = <p className="lede">Loading…</p>;
  const split = runsIt && wide && tab === 'play';

  return (
    <main className={split ? 'screen wide campaign' : 'screen campaign'}>
      <p className="back">
        <Link to="/">← Home</Link>
        <Link to="/rules" className="rules-link">
          Rules
        </Link>
      </p>
      <p className="eyebrow">
        {runsIt ? 'You are the Warden' : isOwner ? 'You are the host' : 'Campaign'}
      </p>
      <h1>{campaign.name}</h1>

      <SessionBar
        campaignId={campaign.id}
        isWarden={isOwner && !readOnly}
        aiWarden={inApp}
        next={(sessions.at(-1)?.number ?? 0) + 1}
        active={active}
        onStart={start}
      />
      {readOnly && (
        <p className="note warn" role="status">
          <strong>This campaign is read-only.</strong> Your plan keeps one campaign running. Nothing
          has been deleted, and your players can still read everything.{' '}
          <Link to="/account">Choose which to keep, or see the paid plan.</Link>
        </p>
      )}

      <div className="tabs" role="tablist" aria-label="Campaign">
        {tabs.map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            id={`tab-${t}`}
            aria-selected={tab === t}
            aria-controls="tab-panel"
            className={tab === t ? 'tab current' : 'tab'}
            onClick={() => go(t)}
          >
            {LABEL[t]}
          </button>
        ))}
      </div>

      <div id="tab-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === 'play' && (
          <fieldset className="plain" disabled={readOnly}>
            <PlayScreen
              campaign={campaign}
              uid={uid}
              myName={myName}
              isOwner={isOwner}
              sessions={sessions}
              active={active}
              summaries={summaries}
              hero={here[0]}
              requests={requests}
              onStart={start}
              whoAreYou={
                store.characters !== undefined && here.length === 0 && !runsIt ? (
                  <WhoAreYou
                    campaignId={campaign.id}
                    characters={elsewhere}
                    me={inApp || isOwner ? undefined : me}
                  />
                ) : undefined
              }
              tools={
                runsIt ? (
                  <>
                    {partyTools}
                    <Suspense fallback={loading}>
                      <Fight
                        campaignId={campaign.id}
                        uid={uid}
                        summaries={summaries}
                        running={active !== null}
                        requests={requests}
                        onAskSaves={
                          summaries.some((s) => s.ownerUid && s.ownerUid !== uid)
                            ? askOpeningSaves
                            : undefined
                        }
                      />
                    </Suspense>
                  </>
                ) : undefined
              }
            />
          </fieldset>
        )}

        {tab === 'prepare' && (
          <>
            {behindTheScreen && (
              <p className="note warn">
                <strong>Behind the screen.</strong> Everything here is the in-app Warden&rsquo;s,
                including what you have not met yet.
              </p>
            )}
            <Parts
              label="Prepare"
              parts={PARTS}
              current={part}
              onChoose={(next) => go('prepare', next)}
            />
            <fieldset className="plain" disabled={readOnly}>
              {part === 'setting' && (
                <>
                  <BriefSection campaignId={campaign.id} isWarden />
                  {behindTheScreen && partyTools}
                </>
              )}
              {part === 'cards' && (
                <Cards
                  campaignId={campaign.id}
                  uid={uid}
                  isWarden
                  party={summaries.map((s) => ({ id: s.id, name: s.name }))}
                  onFight={() => go('play')}
                  onGive={(loot) => {
                    setOffer(loot);
                    // The party list is where it is handed over.
                    go('play');
                  }}
                />
              )}
              {part === 'workshop' && (
                <Suspense fallback={loading}>
                  <Workshop campaignId={campaign.id} uid={uid} />
                </Suspense>
              )}
              {part === 'notes' && <PrivateNotes campaignId={campaign.id} />}
            </fieldset>
          </>
        )}

        {tab === 'back' && (
          <LookBack
            campaignId={campaign.id}
            uid={uid}
            isWarden={isOwner}
            readOnly={readOnly}
            sessions={sessions}
            active={active}
          />
        )}

        {tab === 'group' && (
          <Group
            campaign={campaign}
            members={members}
            present={present}
            uid={uid}
            isOwner={isOwner}
            readOnly={readOnly}
            here={here}
            elsewhere={elsewhere}
            onPrepare={() => go('prepare')}
          />
        )}
      </div>
    </main>
  );
}
