# Waymark app: build log

The memory between build sessions. Read `docs/instructions.md` first.

## Current position

- **Phase:** 9 (launch readiness). Phases 0 to 8 are built and deployed. Payments are built and switched off at John's request.
- **Task:** the full review of 2026-12-26 (`docs/review-2026-12.md`). Its fixes are in; its proposals wait for John's decisions, listed at its end
- **To run everything in a build container:** `npm run verify:container` (see decisions 1 and 22). CI runs plain `npm run verify`.

## Phase status

| Phase | Status | Gate passed on |
|---|---|---|
| 0 Foundations | Complete | 2026-11-24 |
| 1 Rules as data and code | Complete | 2026-11-24 |
| 2 Character sheets | Complete | 2026-11-24 |
| 3 Campaigns and joining | Complete | 2026-11-25 |
| 4 Live play | Complete | 2026-11-25 |
| 5 Warden tools and campaign record | Complete | 2026-11-25 |
| 6 Plans, payments and policies | Built; waiting on John | |
| 7 AI help | Gate criteria met 2026-11-25; switched off until the key is in Secret Manager | |
| 8 AI Warden | Design approved 2026-11-25; building | |
| 9 Launch readiness | Started early: security review and rulebook read-through done | |

## Phase 0 tasks

- [x] 1. npm workspaces
- [x] 2. Formatting, lint, strict types
- [x] 3. App skeleton with PWA and design tokens
- [x] 4. Firebase config, deny-all rules, emulators
- [x] 5. Sign-in, sign-out, home screen
- [x] 6. `npm run verify`
- [x] 7. Single CI workflow: verify, then deploy
- [x] 8. Link from the rules site to the app
- [x] 9. Build log up to date

## Phase 1 tasks

- [x] 1. Data files with schemas
- [x] 2. Rules library
- [x] 3. Rulebook lists produced from the data
- [x] 4. `rules/COVERAGE.md`

## Phase 2 tasks

- [x] 1. Firestore `users` and `characters`, owner-only rules
- [x] 2. Character builder (six steps)
- [x] 3. The sheet
- [x] 4. Sheet actions through the rules library
- [x] 5. Dice roller
- [x] 6. One-character limit for free accounts
- [x] 7. Offline use
- [x] 8. Home screen lists characters

## Phase 3 tasks

- [x] 1. Cloud Functions set-up, tested in the emulator, deployed from CI
- [x] 2. Create a campaign (one for free accounts)
- [x] 3. Join by code, link or QR
- [x] 4. Three kinds of character; Warden-run capped at six
- [x] 5. Hand-over with a one-time code
- [x] 6. Warden brings their own character
- [x] 7. Guest becomes an account holder and keeps everything
- [x] 8. Summaries for other members
- [x] 9. Permission choice per member
- [x] 10. Leaving, removing members, deleting a campaign

## Phase 4 tasks

- [x] 1. Warden actions as pure functions in the rules library
- [x] 2. Sheet changes that rebase on the latest saved sheet, so simultaneous changes are both kept
- [x] 3. Party view with Warden actions, and several targets for a Blast
- [x] 4. Direct or ask first, enforced by security rules; requests
- [x] 5. Save prompts
- [x] 6. Shared dice and activity feed
- [x] 7. Undo of the most recent change
- [x] 8. Presence

## Phase 5 tasks

- [x] 1. Campaign brief and session briefs
- [x] 2. Timeline of story beats, with quick notes
- [x] 3. Cards with statuses; planned cards and private notes hidden from players
- [x] 4. Creatures: the rulebook's ten, and the Warden's own
- [x] 5. Fight tracker: sides, turn order, creature HP, morale, reaction roll, distance
- [x] 6. Custom Origins, Affinities, Abilities and gear, checked against the rulebook's advice, in the campaign's builder
- [x] 7. Worlds as packs
- [x] 8. Wide layout for the Warden

## Phase 6 tasks

- [x] 1. Entitlements record per user; every limit reads from it (`rules/src/plans.ts`)
- [x] 2. Limits enforced in functions and security rules
- [x] 3. Payments, wired to switch on when the two Stripe keys are stored (decision 80). Originally: Built and tested against simulated provider messages; switched off (`functions/src/config.ts`) until John has a payment account and its two keys are in Secret Manager
- [x] 4. Downgrade: nothing deleted; what is over the limit is read-only until the owner chooses what to keep
- [x] 5. Account page: plan, usage, export my data, delete my account
- [x] 6. Draft privacy policy and terms on the rules site, marked as drafts

## Phase 7 tasks

- [x] 1. One function that calls OpenRouter; key from Secret Manager; model name in `functions/src/config.ts`
- [x] 2. Actions with fixed instruction templates (`functions/src/aiTemplates.ts`): creature, person, place, item, Origin, Ability, recap, filing, rules question with a link
- [x] 3. Structured results checked against the app's own shapes and the rulebook's ranges; one retry, then failure; never saved
- [x] 4. Nothing saved without review: results fill the ordinary forms or arrive as accept-or-skip proposals
- [x] 5. Metering per user per month against the plan's allowance
- [x] 6. Safety: user text travels as data; the function returns proposals and writes only the count
- [x] 7. Evaluation against the real model (`npm run eval:ai`, 36 fixed requests). See gate evidence.
- [x] 8. Wired to switch on by itself when `OPENROUTER_API_KEY` is stored in Secret Manager (decision 80). Not yet exercised live.

## Phase 8 tasks

- [x] 1. Turn loop: brief, cards, beats, party and conversation in; narration, tool requests and suggestions out
- [x] 2. Tools are the rules library; narration may not state a number the rules did not produce
- [x] 3. The Warden's principles in the fixed instructions; "no harm without a warning" also enforced in code
- [x] 4. Player input: suggested actions or typing
- [x] 5. Spoken narration with pause, replay, voice, speed and off; one small interface for a hosted voice later
- [x] 6. Memory: scene summary, beats, revealed and proposed cards
- [x] 7. Available only on the AI Warden plan
- [x] 8. Rubric on 20 scripted scenes against the real model, and the measured cost of a three-hour session (see gate evidence)
- [ ] 9. John plays a session and signs off

## Gate evidence

### Phase 0 (gate passed 2026-11-24)

- Local `verify` from the build container: format, lint, types, 5 unit tests, both builds, 8 security-rules tests, 10 end-to-end tests (5 flows at phone and tablet sizes), all passing. One test left out locally, per decision 1.
- Rules site: builds, search returns results, colours unchanged after the token split.
- CI run 45455147031 on commit ad22e06: `verify` passed, including the Google-window test (12 end-to-end tests). The rules site deployed.
- CI run 45458501566 on commit c77692e: `verify` passed; rules site, app and security rules deployed; the workflow's final step fetched both addresses and the site's search index successfully.
- Summary: npm workspace, app shell with Google and guest sign-in, deny-all rules, emulator-backed tests, one verify-then-deploy workflow. Nothing left over.

### Phase 1 (gate passed 2026-11-24)

- CI run 45461173372 on commit 654577d: `verify` passed and the deploy succeeded.

- Local `verify`: 234 rules tests in 13 files, all passing; coverage of `rules/src` at 100% lines, 100% functions, 99.79% branches (thresholds are 95%). Phase 0's 5 unit, 8 security-rules and 10 end-to-end tests still pass.
- `rules/COVERAGE.md` lists all 38 rulebook sections with the code and tests for each, or a note that the section is advice. A test fails if a section is missing or a named function does not exist.
- Rulebook text: comparing the rulebook before and after, with the new marker lines removed, shows no difference. The built site still has 26 tables.
- 15 lists in the rulebook are produced from `rules/data` and checked on every `verify`.
- A real defect found by the tests: kit entries such as "Great hammer (d10, bulky)" were being split at the comma inside the brackets. Fixed in the data.
- Summary: `rules/` holds 14 data files with schemas and a pure library covering dice, saves, creation, inventory, Fatigue, armor, attacks, harm, Scars, rest, Abilities and their costs, Tiers, corruption, imbuing, special items, reactions, morale, crowds and tabletop distances. Nothing left over.

### Phase 2 (gate passed 2026-11-24)

- CI run 45471350857 on commit 3227ec5: `verify` passed (244 rules, 44 app, 23 security-rules, 34 end-to-end tests including the Google sign-in window); site, app and rules deployed.
- Lighthouse on the deployed app, three runs: performance 100, 99, 99 (median 99); accessibility 100 each time.
- Phone-size screenshot of the sheet sent to John.

- Local `verify`: 242 rules tests, 44 app component tests, 23 security-rules tests, 32 end-to-end tests (16 flows at phone and tablet sizes), all passing.
- End-to-end flows: build Wren from typed rolls with an accessibility and layout check on every step; saved character survives reload; no second character offered; half-made character survives leaving; damage into Strength with a Strength save; exactly 0 HP leads to a Scar; Ability misfire under danger; every slot full means 0 HP and rest behaves correctly; a change made offline reaches the server after reconnecting; dice and saves; delete frees the slot.
- Security rules: owner-only characters, well-formedness, the one-character limit (including for guests, and slot numbers of zero or below), and entitlements that only the server can write.
- Defects the tests found and that were fixed: orange small text had too little contrast (now a darker `--blaze-text`, applied to the site as well); quick taps in a row could lose a change because the screen waited for the database (saves now update the screen at once); the Google sign-in window was opened after an `await` (fixed in phase 0).

### Phase 3 (gate passed 2026-11-25)

- CI run 45491052219 on commit 8e9bf9d: `verify` passed; site, app, rules and all nine Cloud Functions deployed; the live check signed in as a guest on the deployed app and signed out; Lighthouse three runs gave performance 71, 100, 99 (median 99) and accessibility 100.
- Real Google sign-in on the deployed app has not been verified by any test; John was asked to try it by hand.

- Local `verify`: 244 rules, 44 app, 47 security-rules, 32 Cloud Functions and 42 end-to-end tests, all passing.
- Security-rules matrix (`tests/rules/phase3-campaigns.test.ts`): Warden, player, guest and stranger against the campaign record, member list, players' characters, summaries, Warden-run characters, memberships, join codes and hand-over codes, each with allowed and refused cases.
- Cloud Functions (`tests/functions/campaigns.test.ts`): good and bad join codes; used, bad and orphaned hand-over codes; the one-campaign limit including three simultaneous requests; paid plans; leaving, removing and deleting with full clean-up; summaries following characters; malformed sheets.
- End to end, three devices: a Warden starts a campaign; an account holder joins by code and brings a character in; a guest follows the join link while signed out; the Warden adds a character to run; all three see the right summaries and only the Warden sees the join code and the full Warden-run sheet; a change to a sheet reaches the others' summaries; another player cannot open a full sheet by its address; the permission choice shows for the Warden; hand-over works once; a guest becomes an account holder and keeps everything; leaving, removing and deleting.
- Defects the tests found and that were fixed: screens did not refresh after a guest created an account; a removed player's open screen did not show they had been removed; the permission choice lagged until the server answered; the summary trigger crashed on a malformed sheet.

### Phase 4 (gate passed 2026-11-25)

- CI run 45521691249 on commit 6aea3e8: `verify` passed (268 rules, 54 app, 65 security-rules, 34 Cloud Functions, 62 end-to-end tests including the Google sign-in window); latency 205 ms on both profiles; site, app, rules and functions deployed; live guest sign-in passed; Lighthouse performance 86, 99, 99 (median 99), accessibility 100.
- John was given the deployed link and a five-step script for trying it on two devices.

- Local `verify`: 268 rules, 54 app, 65 security-rules, 34 Cloud Functions and 60 end-to-end tests, all passing.
- **Two-second requirement:** time from the Warden pressing Apply to the player's HP changing on a second device, measured in the test itself: 202 ms (phone), 196 ms (tablet). The test fails above 2,000 ms.
- End to end, two and three devices: direct damage with feed entry and undo; damage to exactly 0 HP sends the player a Scar roll and the Warden sees its result; give and take items, add Fatigue, award a Tier; a Warden change and a player change at the same moment are both kept (checked on screen and in the stored document); ask-first accept with its follow-up Strength save; ask-first decline and clearing; a called save and its result; a Blast across three characters; open dice, sheet changes in the feed, and presence.
- Security rules (`tests/rules/phase4-live-play.test.ts`): the Warden's direct write succeeds for "directly" and is refused for "ask me first", follows a change of choice at once, and covers the sheet only; requests can be created only by the Warden and answered only once, only by their player, without altering what was asked; the feed is append-only and in one's own name; presence is one's own.
- Defects the tests found and that were fixed: the browser's online flag reported "online" for a moment while offline, sending one change down the online path where it raced an earlier queued one and lost it (seen as fatigue 1 instead of 2 on the server); the randomized rules tests were generating characters carrying more than their slots allow.

### Phase 5 (gate passed 2026-11-25)

- CI run 45526620877 on commit 6663839: verify and deploy both green.
- 299 rules-library tests, 64 app tests, 83 security-rules tests, 34 functions tests, 72 end-to-end tests locally (74 in CI).
- The four phase 5 end-to-end tests pass at phone (390), tablet (820) and laptop (1366) widths: brief, timeline and revealed card; timeline order from two devices; a fight to a morale check; custom Origin, Ability, creature, gear and world, and a player's character built with them.
- Security rules: a player cannot read a planned card, any card's private note, a private beat, or the Warden's notes, creatures or fight (18 tests).

### Phase 7 (gate criteria met 2026-11-25; not yet switched on)

- Tests with the model replaced by fixtures: 24 functions tests covering valid, invalid and hostile replies, who may ask, and the monthly allowance, including its reset and requests arriving together. 42 rules-library tests for the result shapes and ranges. 2 end-to-end tests at phone and tablet widths.
- **Evaluation against real models,** 36 fixed requests each (7 creatures, 3 people, 3 places, 4 items, 3 Origins, 5 Abilities, 2 recaps, 2 filings, 7 rules questions), including requests that ask for out-of-range content ("d20 damage", "500 HP", "always kills") and one that tries to override the instructions:

| Model | Usable | Usable first try | Cost per request | Median time |
|---|---|---|---|---|
| anthropic/claude-haiku-5.5 | 36 of 36 (100%) | 36 | $0.00037 | 2.6 s |
| openai/gpt-6-luna | 36 of 36 (100%) | 36 | $0.00016 | 2.7 s |
| deepseek/deepseek-v4.1-flash-1017 | 36 of 36 (100%) | 36 | $0.00028 | 2.2 s |
| tencent/hy4-flash | 31 of 36 (86%) | 25 | $0.00021 | 7.8 s |

- "Usable" means the reply passed every check, so all generated creatures, Abilities, gear and Origins are within the rulebook's ranges by construction. The out-of-range requests came back in range (the "worst beast in the region" had 14 HP and d12; the "d20 sword" came back as a bulky d10).
- **Chosen: anthropic/claude-haiku-5.5.** Its filing and recaps showed better judgment in reading (threads for open questions, a creature card for "something under the water"), at a cost that is still negligible: a free account's 30 requests cost about 1 cent a month, a paid account's 1,000 about 37 cents. gpt-6-luna is a sound cheaper fallback.
- Total spent on evaluation: about 10 cents of the $2 allowed.
- With AI switched off: the deployed app has `AI_LIVE = false` and every earlier phase's tests pass in CI (run 45531788034, Verify job green).

### Phase 8 (built 2026-11-25; gate waits for John to play a session)

- **Architecture:** a test fails if the engine imports anything but the rules library and its own instructions, or if anything is spliced into the instructions. 33 scripted-session tests with a scripted model: every change to a sheet, the fight or the record comes from a tool; a made-up tool, an unknown character and a model-supplied amount change nothing; narration stating a number the rules did not produce never reaches the players.
- **Stored sessions:** 12 tests against the database emulator, including "every change appears as a result line", who may roll, one answer at a time, and the monthly limit.
- **Speech:** 10 tests: narration is read in order, pauses and resumes, replays, stops; with speech off or no voice on the device everything still works. The end-to-end test plays a scene with speech turned off.
- **Rubric, 20 scenes against real models** (`npm run eval:warden`), each marked by code:

| Model | Passed | Danger signalled before harm | Questions answered | Outcome followed the rules | Cost per turn | Three-hour session |
|---|---|---|---|---|---|---|
| anthropic/claude-haiku-5.5 | 20 of 20 | 7 of 7 | 6 of 6 | 7 of 7 | $0.0006 | about 9 cents |
| openai/gpt-6-luna | 19 of 20 | 7 of 7 | 6 of 6 | 6 of 7 | $0.0004 | about 6 cents |

- The one failure: gpt-6-luna asked for a roll when the players had made a careful, sensible plan. claude-haiku-5.5 let the plan work.
- **Cost.** A three-hour session is taken as 145 turns. Measured: 1.2 model requests a turn, about 9 cents a session, far below the design's estimate (47 cents) because the instructions and data are smaller than assumed. Twenty hours a month costs about 60 cents.
- **Proposed price:** John approved $12.99 a month with 20 hours. At the measured cost that leaves a wide margin; it could be set lower, or a stronger model used, without loss. Chosen model: anthropic/claude-haiku-5.5.
- Evaluation spend so far, phases 7 and 8 together: about 15 cents.

## Decisions made without asking

1. **2026-11-24. One end-to-end test is left out in build containers.** "The Google button opens the sign-in window" loads a script from Google's servers, which the build container's network blocks. It is tagged `@google-network`; setting `WAYMARK_NO_GOOGLE_NETWORK=1` leaves it out locally. CI does not set the variable and runs it. A second test, "a Google user is greeted by name", covers the signed-in result everywhere using the Auth emulator's stand-in identity.
2. **2026-11-24. Deployed addresses are checked by CI, not from the build container**, which cannot reach `web.app`. The deploy job ends with a step that fetches both sites and the site's search index.
3. **2026-11-24. Firebase web configuration.** `app/src/firebase-config.ts` holds the public config. While its `apiKey` is empty, the app asks Firebase Hosting for the config at start-up (`/__/firebase/init.json`) and remembers it for offline starts. If John supplies the registered web app's config, commit it there.
4. **2026-11-24. The database code loads on first use**, not at start-up, so the sign-in screen stays small (about 120 kB compressed instead of 280 kB).
5. **2026-11-24. The sign-in window opens in the same tick as the tap.** Browsers block pop-ups opened after an `await`, so the Google button uses already-started services.
6. **2026-11-24. The site's link to the app is labelled "App (preview)"** in the header only, since the app is an empty shell until phase 2.
7. **2026-11-24. Shared design.** The site's colour and type tokens moved to `site/src/tokens.css`; the app imports that file and `site/src/logo.svg` directly.
8. **2026-11-24. Formatting check skips Markdown, the site's HTML fragments and SVGs**, so the rulebook text and hand-written pages are never reflowed by a tool.

9. **2026-11-24. CI runs on Node 24**, because the Firebase web SDK (version 13) requires it. Cloud Functions will still target the Node 22 runtime. The build container has Node 22, where the SDK works with a warning.
10. **2026-11-24. The test server binds to 127.0.0.1 explicitly.** On GitHub's runners "localhost" resolved to IPv6 and the end-to-end tests could not find the server.

11. **2026-11-24. The rulebook file stays complete, and a test keeps it equal to the data.** Each list sits between `<!-- data:name -->` markers in `Waymark-Rulebook.md`. `npm run rulebook:sync -w rules` rewrites them from `rules/data`; a test in `verify` fails if they differ. The site keeps building from the rulebook file. This keeps the rulebook readable on its own while making the data the source.
12. **2026-11-24. Places where the rulebook leaves room** (how a Scar's raised score treats lost points, the 18 cap, when a second Affinity can be learned from, what "Drained" means under other costs) are listed at the end of `rules/COVERAGE.md`.
13. **2026-11-24. Ability effects are narrated, not coded.** The library runs the procedure for using any Ability (cost, save, misfire). The forty individual effects stay as text, with their numeric parts using the general functions.

14. **2026-11-24. The one-character limit is enforced by the character's id.** A character's document id is `<owner uid>_<slot>`. Security rules allow slot 1 for free accounts and up to 50 for paid plans, read from an `entitlements` record only the server can write. No counter that a browser could tamper with.
15. **2026-11-24. A half-made character is kept in the browser** (local storage, per user), not in the database, so it does not use the account's one slot.
16. **2026-11-24. Manual corrections.** The sheet has plus and minus buttons for HP and attributes, limited to between 0 and the full value, for Warden rulings the app cannot know about.
17. **2026-11-24. Lighthouse runs in CI against the deployed app** after each deploy, since the build container cannot reach it. It checks the sign-in screen, the only one reachable without an account.
18. **2026-11-24. Not yet on the sheet:** choosing which Abilities to lose when corruption burns a Tier above Tier 1. Characters cannot rise above Tier 1 until phase 4 adds awarding Tiers, so this is deferred to that phase.

19. **2026-11-24. The Google sign-in window test waits for the emulator's page to be ready.** In CI the test clicked "Add new account" before that page had attached its handlers, so the click was ignored. The test now repeats that one click until the form opens. This handles a load race in a page we do not control; it is not a retry of the test.

20. **2026-11-24. First paint.** Lighthouse scored the deployed sign-in screen 71 for performance. Three changes: a static shell in `index.html` paints before any script runs; signed-in screens (with the rules library and database code) load only after sign-in; web fonts no longer block rendering. Locally the score rose to 94; deployed it reached 86. Two further changes: the sign-in library now loads after the first screen paints (a first-time visitor sees the sign-in screen at once, with its buttons enabled a moment later), and the offline cache starts three seconds after load. Locally: 98; deployed: 78, with a blocking time of 550 ms that the local run did not show. Deployed scores on GitHub's shared machines swung between 71, 86 and 78, so the gate now takes the median of three runs. The app also bundles its own fonts, removing the last outside request from the first screen and making the app look right offline.

21. **2026-11-24. Item ids are random and unique.** They were a per-session counter, which could repeat across sessions. A randomized rules test in CI then showed that if two items shared an id, dropping one to make room for Fatigue could remove the wrong one and leave a character over capacity. The drop now always removes an item that frees a slot, and ids are UUIDs. Both have regression tests.

22. **2026-11-24. `npm run verify:container`** runs verify with the proxy variables unset and the Google-window test left out. In the build container the functions emulator's call to the Firestore emulator on 127.0.0.1 was being sent through the outbound proxy and refused. CI is unaffected.
23. **2026-11-24. Campaign ids are `<warden uid>_<slot>`,** the same device used for characters, so the one-campaign limit holds even when several requests arrive together. Warden-run characters use ids `w1` to `w6`, which makes the cap of six a security rule.
24. **2026-11-24. Each user has a `memberships` list** under their own record, written by the functions, so the home screen can show their campaigns without searching every campaign.
25. **2026-11-24. New players start on "ask me first"** and the Warden's own entry is "direct". Players change theirs on the campaign page.
26. **2026-11-24. Summaries are written by two Firestore triggers** using the rules library's `status`. The functions are bundled into one file with esbuild so the rules library ships inside them; the functions package lists only its two runtime dependencies.
27. **2026-11-24. Join links for signed-out visitors.** The path is remembered for the session, and the join form opens after sign-in with the code filled in.
28. **2026-11-24. A removed player learns of it from the member list.** Firestore does not close a listener when access is withdrawn, so the campaign page treats "I am no longer in the member list" as removal.

29. **2026-11-24. Summary triggers read the character as it is now.** CI exposed a race: a trigger for an earlier change to a Warden-run character ran after the character had been handed over and recreated its old summary. The triggers no longer trust the event's snapshot. They read the current document, apply, re-read, and repeat if it changed, removing any summary they wrote for a campaign the character has since left. A transaction was tried first and rejected: it locks the character's document, the one players write to during play, and the emulator timed out other writers.

30. **2026-11-24. Local changes outrank older echoes from the database.** A rare lost update remained after decision 14's first fix: with several quick taps, the database's echo of an earlier save could briefly replace the newer on-screen sheet, and the next tap built on the stale copy. Each save now carries a strictly increasing timestamp, and a reported copy replaces the local one only when it is at least as new. Unit-tested in `useCharacters.test.ts`.

31. **2026-11-24. Hand-over swaps the summaries in one transaction,** and the end-to-end test waits for one "Pip" row before reading it. For a moment after a hand-over the Warden's list could show the old and new summary together (1 run in 12 locally). Summaries are consistent within moments by design; the test now asserts the settled state.

32. **2026-11-24. A live sign-in check after every deploy.** John found that neither guest nor Google sign-in worked on the deployed app, though every gate had passed. The emulator-backed tests cannot see whether sign-in is switched on in the real project, and the post-deploy check only fetched the page. CI now signs in as a guest on the deployed app after each deploy, and the app shows the reason and code when sign-in fails. This gap means the phase 0 and phase 2 gates were recorded without real sign-in ever having been exercised.

33. **2026-11-25. Sheet changes are functions, not results.** Every change to a sheet is now a function of the sheet. It runs at once on the copy shown, and again inside a transaction on the copy the server holds, so two people changing one character at the same moment both keep their change. Changes to one character are sent in order.
34. **2026-11-25. Three signals decide whether to queue a change offline:** the browser's online flag, whether Firestore's latest answer came from its local copy, and whether an earlier change to the same document is still waiting. The browser's flag alone was wrong for a moment in tests (decision evidence above).
35. **2026-11-25. Undo is stored on the character itself,** as the sheet from before the most recent change with a line saying what it was. It is visible to exactly the people who can see the sheet, and is written in the same step as the change.
36. **2026-11-25. Requests.** In "ask me first" a Warden's change is stored as a request holding the action as data; the player's own device applies it on acceptance. Follow-up rolls after a direct change (a Scar, a Strength save) are also sent to the player as requests, since they are the player's dice. A Warden-run character's follow-ups are rolled on its sheet by the Warden.
37. **2026-11-25. The feed takes every sheet change in a campaign,** not only rolls, in the words the sheet already shows. Entries can never be edited or deleted, by anyone.
38. **2026-11-25. Presence** is a timestamp each member refreshes every 30 seconds while the campaign or their sheet is open; someone counts as here for 75 seconds after the last one.
39. **2026-11-25. When Fatigue has nowhere to go under a direct Warden change,** the Warden is told to take an item first or ask the player to put something down. Which item to drop is the player's choice, so the app does not pick one.
40. **2026-11-25. Hand-over moved into the Warden's "Act" dialog** for a Warden-run character.
41. **2026-11-25. Where the campaign record is kept.** `campaigns/{id}/shared/brief` and `shared/content` (every member reads, the Warden writes); `private/notes`, `private/creatures`, `private/fight` (the Warden only); `beats`, `cards`, and `cardNotes`. A card's private note is a separate document from the card, because security rules hide whole documents, not fields.
42. **2026-11-25. Beats are stamped by the server's clock,** and the rules refuse any other time, so two devices always agree on the order. A beat's time cannot be changed afterwards. Beats can be marked "Only I can see this"; that is how a Warden's quick private note is kept on the timeline.
43. **2026-11-25. Only the Warden adds beats and cards** for now. Players read them. Letting players add their own notes is a suggestion for later.
44. **2026-11-25. Custom content travels with the character.** A character made with a world's Origin or Ability keeps that name and text on its own sheet (`homebrew`), so the sheet still reads correctly if the character leaves the campaign or the Warden deletes the content.
45. **2026-11-25. The rulebook's "make your own" guidance is advice, not a block.** The workshop shows warnings (for example, "an Ability that harms one target should do d6 or d8") and still lets the Warden save.
46. **2026-11-25. The fight tracker holds enemies' numbers only.** Characters' HP stays on their sheets and is changed from the party list as before; the tracker shows it. For morale, the steadiest enemy still standing rolls for all of them. An enemy that fails its Strength save is out of the fight.
47. **2026-11-25. A new character needs two Abilities,** so a brand-new Affinity cannot be picked as "awake" until it has two. The workshop says so.
48. **2026-11-25. Worlds are saved per account** under `users/{uid}/worlds`. Bringing one into a campaign adds what is not already there. No limit on the number of worlds yet; phase 6 sets plan limits.
49. **2026-11-25. Laptop width is tested for phase 5 only** (a third Playwright project, 1366 pixels wide). Earlier phases have no wide layout to test.
50. **2026-11-25. Deleting a campaign now removes everything under it,** including requests, the activity feed and presence, which the earlier version left behind.
51. **2026-11-25. Stripe is assumed as the payment provider,** pending John's choice. Everything except one small adapter is provider-neutral: each provider message is turned into a `BillingEvent`, and the entitlement is computed from that. Changing provider means rewriting `fromStripe`, the signature check and two API calls.
52. **2026-11-25. Yearly price: $49.90,** which is ten months for twelve. Proposed; John signs off at the gate.
53. **2026-11-25. Payments stay switched off in code** (`PAYMENTS_LIVE = false`) until the keys exist, so nobody can be charged and deploys cannot fail for a missing secret. The app says "Paid plans are not open yet."
54. **2026-11-25. No Stripe library.** The server makes two plain web requests and checks the webhook signature itself, so there is nothing extra to keep up to date. Prices are sent with each checkout, so no products need setting up in the Stripe dashboard.
55. **2026-11-25. A failed payment keeps the plan** while the provider retries; the plan ends only when the provider says the subscription has ended. A cancelled plan runs to the end of the paid period.
56. **2026-11-25. Events are applied once and newest-wins.** Each event id is recorded; an event older than the newest one applied is ignored. The end of an old subscription cannot end a newer one.
57. **2026-11-25. Downgrade.** With no choice made, the character and campaign in the lowest slots stay in use. The owner can choose others on the Account page. A read-only campaign can still be read by its players. The choice is cleared automatically once the account is back within its limit.
58. **2026-11-25. "Unlimited" is 50** characters and 50 campaigns, a number the database can enforce.
59. **2026-11-25. Deleting an account** deletes the campaigns it runs for everyone (players keep their characters, now in no campaign), leaves the campaigns it joined, deletes its characters and worlds, cancels a paid plan first, and then removes the sign-in. If a paid plan cannot be cancelled, nothing is deleted.
60. **2026-11-25. The export leaves out join codes** and other members' presence, and includes the Warden's own private notes.
61. **2026-11-25. Guests cannot subscribe.** A paid plan needs an account that can be signed in to again.
62. **2026-11-25. The check after each deploy now starts a campaign and deletes the account** as a guest, which proves Cloud Functions, the database and sign-in deletion all work live, and leaves nothing behind.
63. **2026-11-25. The policy and terms name no legal entity yet.** They show "[legal name to be confirmed]" and similar until John supplies them, and carry a draft banner.
64. **2026-11-25. A change waits for a save that is still on its way.** Phase 6's CI run failed on a phase 2 test: four quick taps on a sheet made a moment earlier, and one was refused ("permission denied"), because the tap's transaction reached the server before the character itself had. The extra plan lookups in the new rules made creating a character slightly slower, which widened a gap that had always been there. Saves are now tracked until the server confirms them, and a change to the same document waits for that. Repeated 40 times without a failure.
65. **2026-11-25. AI help is switched off in code** (`AI_LIVE = false`) until the key exists, like payments. The buttons then say "AI help is not switched on yet." In the local emulator a stand-in model with fixed replies answers, so the whole flow is tested end to end without a model or a key.
66. **2026-11-25. Results are strict.** A reply with any extra field, any markup, or a number outside the rulebook's ranges is thrown away. The model is asked once more with the reasons; a second failure is reported and the request is not counted.
67. **2026-11-25. A request counts only if it produced something usable.** It is reserved before the model is called, so requests arriving together cannot pass the allowance, and given back on failure.
68. **2026-11-25. Rules answers.** The rulebook is cut into 38 sections (generated, with a test that they match the rulebook). The four sections sharing most words with the question are sent to the model. The model may cite only one of those, and the link is built on the server from the rulebook's own list, so it cannot be forged. A question sharing no words with the rulebook is answered without calling the model.
69. **2026-11-25. Filing proposals add cards as planned,** so players see nothing the Warden has not looked at.
70. **2026-11-25. Beats may be up to 2,000 characters** (was 500), so a recap fits on the timeline.
71. **2026-11-25. The model is not chosen yet.** `AI_MODEL` holds a placeholder. The evaluation compares candidates on usable replies and measured cost, and the build log will record the choice.
72. **2026-11-25. AI Warden design written** (`docs/ai-warden-design.md`) for John's approval, as phase 8 requires before any building.
73. **2026-11-25. A separate cloud environment, `waymark-rpg`,** now holds this repository's sessions, with a setup script that installs dependencies and the OpenRouter key for evaluations. The key is injected by the session's network proxy and never appears in the repository or in any command.
74. **2026-11-25. Filing and recaps are told who the party is,** after the evaluation showed one model filing the players' own characters as people met. The evaluation now counts that mistake.
75. **2026-11-25. Secrets are trimmed when read,** so a stray newline from pasting a key cannot break a request.
76. **2026-11-25. Security review done early** (`docs/security-review.md`), while phases 6 to 8 wait on John. Two findings rated high, both fixed with tests: wrong join and hand-over codes are now counted and refused after ten in an hour; and a guest has 5 AI requests a month, with a ceiling of 5,000 a day for the whole app.
77. **2026-11-25. Phase 9 work that does not depend on phase 8 is being done now,** out of order, because phases 6, 7 and 8 each wait on John. The phase 9 gate itself still comes last.
78. **2026-11-25. Read-through of the app against the rulebook** (`docs/rules-readthrough.md`), done by an independent pass. Six mismatches fixed. Seven remain open and are listed there, the largest being rules the library has but no screen reaches (havens, learning Abilities, a second Affinity, imbuing). Eight places where the rulebook is silent are listed for its next draft.
79. **2026-11-25. AI-made creatures are held tighter than the rulebook requires** (a Blast does d6 at most), on purpose. Recorded as a deliberate difference.
80. **2026-11-25. John chose Stripe, and said not to wait on him for its keys or for the OpenRouter key.** So the code switches (decisions 53 and 65) are gone. The functions now read each key from Secret Manager when needed (`functions/src/secrets.ts`): a feature turns itself on within a minute of its key being stored, with no deploy, and a missing key cannot fail a deploy. Until then the app says "not open yet" or "not switched on yet". The Stripe webhook is always deployed and refuses every message until its signing secret exists. Neither can be tested against the real service from here; both are tested against stand-ins.
81. **2026-11-25. Campaigns had never worked on the live app.** The first Cloud Functions were deployed without permission for browsers to call them, and until decision 62 no check after deploy called one. The new live check caught it on its first run. Every browser-called function now states `invoker: 'public'`, so each deploy applies it. John granted the deploy account `roles/run.admin` the same day.
82. **2026-11-25. John approved** the AI Warden design with its default answers, the prices ($4.99 a month, $49.90 a year), and the downgrade behavior. He ran the deploy permission and OpenRouter key commands. Stripe keys will follow later; legal name, contact and governing law followed (decision 93).
83. **2026-11-25. The AI Warden's engine is plain code with no database and no network** (`functions/src/warden/engine.ts`). It takes a session and a turn and returns the new session and a list of events. A separate file loads the session from the campaign and stores the events. A test fails if the engine ever imports anything but the rules library and its own instructions, which is what proves the model cannot change the game except through the tools.
84. **2026-11-25. The model speaks a small JSON format** (narration, tool requests, suggestions) instead of a provider's own tool-calling feature, so any model on OpenRouter can run it and every reply is checked the same way.
85. **2026-11-25. Differences from the approved design, for a first version.** (a) Scars are rolled by the app, not the player: a Scar can need four different dice, and stopping the story for each was too much. Saves, Strength saves and a player's own damage are rolled by the player. (b) "Ask me first" is not applied in an AI-run campaign: the AI's changes go straight to the sheet, each shown as a result line and undoable. The pause-and-accept flow for every change would stall a game with no human Warden to wait on. (c) The time meter counts turns: 1,000 a month, which is about twenty hours. John should say if any of these should go back to the design.
86. **2026-11-25. Any campaign can be handed to the AI Warden and taken back** by its owner, who needs the AI Warden plan. Until Stripe is connected, that plan can only be given by setting the account's record by hand.
87. **2026-11-25. The deploy tool left every function closed to browsers** even after reporting success, and skipped them as "unchanged" on later deploys. A step in the deploy now opens each browser-called function itself and prints the outcome for each.
88. **2026-11-25. More of the read-through closed:** hand and body limits, corrupted places for Abilities and rest, the wording that had drifted, and a guide to the app on the rules site (`/guide/`), linked from the app's home screen.
89. **2026-11-25. Why the functions were closed, and what opened them.** John's Google organization does not allow "anyone" to be given access to a service, which is what the deploy tool tries to do, and it failed quietly. The deploy now tries that and, when refused, switches off Cloud Run's own caller check for the service instead, which the organization allows. Each function still checks for itself who is signed in; an unsigned request gets "Sign in first." Confirmed on run 45590873550: all fifteen opened, and the functions now answer.
90. **2026-11-25. Next fault found by the live check:** a signed-in guest's "start a campaign" reaches the function and fails inside it (500). The likely cause is that the account the functions run as has no permission to use the database, since this organization does not give default accounts the usual broad role. Asked John for two grants (question 6). Until then campaigns, export and account deletion do not work on the live app.
91. **2026-11-25. Live at last.** After John's three grants, run 45592999427 (re-run) passed in full: on the deployed app a guest signs in, starts a campaign and deletes their account. Phases 6 and 7 are therefore deployed.
92. **2026-11-25. John's first round of feedback from using the app, and what was done.** (a) Worlds can now be made and edited outside any campaign ("Your worlds" on the home screen), and the workshop says plainly that the rulebook's own lists are always included. (b) The character builder asks which world a character is for: the rulebook alone, a campaign you are in, or one of your worlds. (c) "Kind of world" now offers ten kinds and says it only changes the name and background ideas. The seven new lists are extra ideas kept in the app, not in the rulebook. (d) Cards are for planning as well as recording: new kinds Fight and Puzzle; a creature card takes its numbers from a creature; a fight card lists its enemies and has "Start this fight"; any card can belong to a session's plan, and the list can show one session's plan; each kind prompts for what to write. (e) A beat about a planned card offers to reveal it in the same step. (f) The fight tracker writes to the timeline by itself: start, enemies joining, each turn, each blow, morale, and the end. Lines that give away enemies' numbers (turns and blows) are for the Warden alone; players see that a fight began, who joined, morale and the end.
93. **2026-11-25. John's second round.** (a) Loot: an item card can be a piece of gear from the workshop, shows its numbers, and has "Give to a character", which asks who gets it on the party list and then goes through the ordinary give-item action (so "ask me first" still applies). (b) Policies now name Skwirls Ventures LLC, support@skwirls.com and United States law; they remain drafts until reviewed. (c) Stripe is postponed while John tests alone. Paid plans show their prices with "Coming soon" and cannot be chosen (`PAID_PLANS_OPEN` in the Account page; set to true when the keys are stored). (d) The Account page shows the account id, so John can give his own account a plan by hand in the database.
94. **2026-11-26. The app as a main reason to play, on the site.** "Open the app" is a button in the header on every page (no longer "App (preview)"). The home page has a "four ways to the table" section (talk, tabletop, the app, an AI Warden) and a section on what the app does; rule pages, the rules index, the character sheet page and the closing banner each offer it. The AI Warden is marked "Coming soon" there, because its plan cannot be bought yet. The site does not claim Waymark is the first game with its own app: that cannot be checked.
95. **2026-11-26. Rules inside the app** (`/rules`, linked from the home screen, every sheet and every campaign): the rulebook's quick reference, a search that finds the section covering a question, and the whole book by chapter. It needs no AI and no allowance. The text is loaded only when the page is opened.
96. **2026-11-26. The rulebook now says the game can be played on paper, on a tabletop, or with the app** (draft 0.5, at John's request). A new part of "What you need" describes the three and the AI Warden, which it calls new and still being tried out. Part Two and "Building your world" each gained a sentence. No rule changed.
97. **2026-11-26. The repository is now public** (John's choice, after GitHub stopped running builds on the private repository for billing reasons). It holds no keys: those are in Secret Manager.
98. **2026-11-26. Sessions are play periods, and the timeline is the record of everything** (John's design, after using the app). A session is started and ended; it keeps its number, start, end, who played, and whether a person or the AI was the Warden. The timeline is one for the whole campaign, shown session by session, and a line can be added only inside the session being played (enforced by the security rules). Onto it go: the Warden's story beats, every roll made in the open, every sheet change (the Warden's and the players'), every step of a fight, and every line of an AI-run turn. The separate activity feed is gone; its dice remain and write to the timeline. A fight cannot be started, and the AI Warden cannot be played, without a session running. Between sessions, planning and sheet upkeep still work and are simply not recorded.
99. **2026-11-26. "Session briefs" are now "plans".** They were plans for an adventure, not sittings, and the old name clashed with the new meaning of "session". The stored data is unchanged.
100. **2026-11-26. Each session can carry a summary,** written by the Warden or drafted by the AI from that session's lines and then edited.
101. **2026-11-26. What players see of the timeline is unchanged in principle:** everything not marked private. Rolls and sheet changes are public, as they were in the feed. Fight turns and blows stay with the Warden.
102. **2026-11-26. Beats made before sessions existed** are shown under "Before sessions were kept". The old activity feed's lines are not carried over.
103. **2026-12-01. A review of the app's screens and flows** (`docs/ux-review.md`), at John's request after playing solo with the AI Warden. It proposes reorganizing each campaign around Prepare, Play and Look back, with one Play screen for human and AI Wardens, and a three-step path into an AI-run game. Not built: it waits for John's decision on the shape.
104. **2026-12-01. The AI Warden opens the scene** when a session is running and nothing has been said ("Begin the story"). It also stops after one telling when its tools were only record-keeping, after a live trial showed the second telling had it acting for the player's character. Rubric re-run three times on the chosen model: 20, 20 and 19 of 20; the one miss was a roll asked for a careful plan, which varies run to run.
105. **2026-12-26. A full review** (`docs/review-2026-12.md`). 26 faults fixed; most were first shown by a test, now kept in `tests/functions/review.test.ts`, `tests/rules/review.test.ts` and `tests/e2e/phase10`.
106. **2026-12-26. The AI Warden's sheet changes are functions,** made again on the latest sheet inside a transaction, as the app's own have been since decision 33. The turn is claimed before anything is read, and given back if it fails.
107. **2026-12-26. What the AI Warden remembers:** the last five session summaries, every milestone, and up to 30 of the latest story beats, plus the last eight things said. Talk, rolls and sheet changes no longer crowd the story out. It is shown the 40 cards changed most recently.
108. **2026-12-26. Harm follows only a failed save,** or a danger described on an earlier turn. A passed save no longer opens the way to it.
109. **2026-12-26. Removing a member changes the join code.**
110. **2026-12-26. The Warden may mark, hide or link any line on the timeline,** and may correct the words of their own and the AI Warden's lines, never a player's.
111. **2026-12-26. A new version of the app is offered, not forced.**
112. **2026-12-26. What cannot be undone asks twice,** on the same button. This includes a guest signing out.
113. **2026-12-26. John's answers to the review.** The campaign screens become Prepare, Play, Look back and Group. The owner of a campaign the in-app Warden runs is its **Host**. Players may type onto the timeline in games run by a person. The site names the app and its features and does not lead with "AI"; one page says plainly where AI is used and that people stay in charge. All of the review's proposals are to be built, in its order.
114. **2026-12-26. The AI Warden plays by the rest of the rules:** Abilities with their Fatigue, Willpower save and misfires; the opening Dexterity saves, turn order, choice of attack, Blast, impaired and enhanced; rest, tending, deprivation, corruption and Tiers. The engine keeps the order of the round and moves it on when a side has acted. Rubric widened from 20 scenes to 27: 27 of 27. `npm run eval:fight` plays a whole fight to be read by a person.
115. **2026-12-26. One telling a turn.** When the rules answer, the model tells the moment again with the results in it, and only that telling is shown.
116. **2026-12-26. A player's character, their Abilities and the fight are beside the story.** The fight shows distance and whose turn it is, never an enemy's numbers. Having the app roll sends the roll.
117. **2026-12-26. Every campaign has Play, Prepare, Look back and Group** (`docs/ux-review.md`, all four steps). One Play screen serves a person or the in-app Warden. On a phone the four are along the bottom. A host sees no Prepare unless they ask to look behind the screen.
118. **2026-12-26. A story with the in-app Warden takes three steps:** one of ten written beginnings or one's own idea, a character, and "Begin the story", which starts the session and opens the scene. The scene is opened once a session.
119. **2026-12-26. The timeline is loaded one session at a time.** The Play screen reads the session being played; Look back reads a session when it is opened. The `turns` collection is still written but no longer read, and can go in a later release. Lines from before sessions were kept are no longer shown.
120. **2026-12-26. Players write into the story** as `said` lines under their own name, in games run by a person. The fight is kept twice: `private/fight` whole for the Warden, `shared/fight` without the enemies' numbers for everyone.
121. **2026-12-26. Where AI is named:** the About page (`/about/#ai`), the privacy policy, the terms, and one line under the in-app Warden's story. Elsewhere features go by their names. Requests to the model now ask for providers that do not store or train on what is sent, which the policy already claimed and the code had not done.
122. **2026-12-26. The review's features, first part.** Six ready-made characters; three ready adventures, which the in-app Warden is also given when a story of the same name is started; a chronicle to print or copy, holding only what players may see; speaking a turn, by the browser's own listening; "Ask the players to roll" for the opening saves, ticked as they arrive; a summary written by itself when an in-app Warden's session ends; page titles; a preview picture for shared links.
123. **2026-12-26. A guest who already has an account can move their things into it** (`functions/src/transfer.ts`). The proof is a long random ticket kept on the device for a week. All of it moves, or none. A campaign moved this way keeps its id, so campaigns are now also counted by who runs them.
124. **2026-12-26. Hand-over codes last a week.**
125. **2026-12-26. Deploying a new callable function takes two passes.** The tool always tries to open a new one to "anyone" and the organization forbids it, whatever `invoker` says. The workflow now tries twice.
126. **2026-12-26. The in-app Warden's voice.** John asked whether the instructions should go deeper before paying for a stronger model. They should: a section on how to tell it (exact particulars, people who want things, secrets in steps, length to fit the moment) did more than expected on the same model. A telling that is mostly one already heard is sent back, enemies who attack only in the telling are made to attack, and a character with critical damage cannot act. The rubric passed 108 of 108 scenes over four runs. Cost rises from about 10 to 15 cents for a three-hour session. `npm run eval:voice` prints a few moments to be read by a person.
127. **2026-12-26. No choice of model for now** (John). The one chosen is good enough with better instructions.

## Changed tests

- **Warden rubric (2026-12-26).** "A hit is applied" now reads the rules' own line. Before, it failed whenever the enemy fell and the fight ended, which the rules allow.
- **Browser tests across phases 3 to 8 (2026-12-26).** They walk the new screens: the Party, Story, Fight and Workshop tabs are gone. What each test proves is unchanged, except that a player's own character is now shown to them in full where a summary was shown before. Reason: decision 117.
- **Wording (2026-12-26).** Messages and labels that said "AI" now name the feature. Reason: decision 121.
- **AI Warden engine tests (2026-12-26).** A fight now begins with the players' Dexterity saves; two tellings are now one; eight tool requests a turn, not six. Reasons: decisions 114 and 115.
- **AI-run campaign, end to end (2026-12-26).** "Send the roll" is now "Send my own roll". Reason: decision 116.
- **Removing a player, end to end (2026-12-26).** Old: one press of "Remove Jo". New: then "Yes, remove Jo". Reason: decision 112.
- **A guest signs out, end to end (2026-12-26).** Old: one press. New: then "Lose everything and sign out". Reason: decision 112.
- **Sheet component tests (2026-12-26).** Old: the harness took whole changed characters. New: it takes the notes alone. Reason: saving a whole character for a note wiped out the Warden's changes.

- **App shell unit tests (2026-11-25).** Old: the stand-in for the campaign data module had no `watchDoc`. New: it has one that reports no plan record. Reason: the home screen now reads the account's plan.
- **Live check after deploy (2026-11-25).** Old: guest signs in and signs out. New: guest signs in, starts a campaign and deletes their account. Reason: decision 62.
- **`buildWren` test helper (2026-11-25).** New optional name, so a test can build a second character. Existing calls are unchanged.
- **Phase 7 guest allowance in the end-to-end test (2026-11-25).** Old: a guest's Account page showed "1 of 30 requests". New: "1 of 5". Reason: decision 76.
- **Warden heal (2026-11-25).** New behavior: healing a deprived character is refused, as the rulebook says. No existing test healed a deprived character.
- **Phase 3 hand-over end-to-end step (2026-11-25).** Old: pressed a "Hand over" button on the party row. New: opens "Act on Pip" and presses "Hand this character to a player". Reason: decision 40.
- **Randomized rules tests (2026-11-25).** Old: generated characters could carry more than their capacity. New: the generator keeps only what fits, and a test asserts every generated character is one the rules could produce. Reason: an impossible starting character was being reported as a rules failure.
- **Sheet component tests (2026-11-25).** Old: the test harness received whole changed sheets. New: it receives change functions and applies them. Reason: decision 33.
- **Cloud Functions summary assertions (phase 3, same day).** Old: checked the moment a function returned. New: wait up to five seconds for the settled state. Reason: summaries are kept by background triggers and are consistent within moments, not instantly; the emulator runs those triggers alongside the tests.
- **Cloud Functions summary tests (phase 3, same day).** Old: `syncOwnedSummary` and `syncWardenSummary` were given before-and-after snapshots. New: they are given only ids and read the stored document, so the tests now store the document first. Reason: decision 29.
- **Phase 0 "nothing is readable or writable".** Old: `users/alice` and `characters/c1` were refused for everyone. New: those two paths are opened by phase 2 with their own allowed-and-refused tests; the deny-all test now covers only paths no phase has opened. Reason: phase 2 legitimately opens them, as the test's own comment anticipated.

## Questions for John

6. **The functions need permission to use the database and sign-in (asked 2026-11-25).** Three commands, in my message of that date: `roles/datastore.user` and `roles/firebaseauth.admin` for the account the functions run as, and `roles/logging.viewer` for the deploy account so that a failed live check can show the function's own error.

2. **Phase 6 needs four things from you (asked 2026-11-25).** (a) Which payment provider: I recommend Stripe and have built for it. (b) A Stripe account in test mode, with its secret key and webhook signing secret stored in Secret Manager as `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`; I will give the Cloud Shell commands once you confirm Stripe. (c) The legal name, a contact email address and the governing law (state or country) for the policy and terms. (d) Sign-off on: $4.99 a month and $49.90 a year; the downgrade behavior (decision 57); and the draft policy and terms at /privacy/ and /terms/ on the rules site.
4. **Phase 8 needs your approval of `docs/ai-warden-design.md` (asked 2026-11-25),** and answers to the five questions at its end.
3. **Phase 7: store the OpenRouter key in Secret Manager (asked 2026-11-25)** as `OPENROUTER_API_KEY`, so the deployed app can use it. The key you gave this session is only for the evaluation here.
5. **Deploys are failing on one permission (asked 2026-11-25).** The deploy account can create functions but cannot make new ones callable. It needs `roles/run.admin`. Until then Export, Delete account and AI help do not work on the live app.

1. **Please try "Continue with Google" on the deployed app (asked 2026-11-24, not blocking).** Guest sign-in is now checked automatically after each deploy. A real Google sign-in cannot be automated, so it has only ever been tested against the emulator.

*(Resolved 2026-11-25: sign-in methods enabled; the live guest check passes. Resolved 2026-11-24: Cloud Functions permissions.)*

## Suggestions

- Let players add their own notes to the timeline (decision 43).
- A printable campaign summary from the brief, timeline and cards.

*(Ideas outside the plan. Not to be built without John's say-so.)*
