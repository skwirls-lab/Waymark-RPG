# The app's screens and flows: a review, and a proposal

*2026-12-01. Written after John played solo with the AI Warden and found the path confusing. Nothing in the proposal is built yet, except the one fix noted at the end.*

## The short version

The app grew a feature at a time, and its screens are organized by **what kind of thing is stored** (party, story, fight, workshop). People use it by **what they are doing right now**: getting ready, playing, or looking back. Since the timeline became the record of everything, that mismatch has got worse: the most important thing in a session sits second on a tab called "Story", under the brief.

The proposal is to reorganize every campaign around three moments, **Prepare, Play and Look back**, with one Play screen that works the same whether a person or the AI is the Warden.

## What is wrong today

### 1. Playing with the AI Warden asks you to be the Warden first

What John did, and what the app required:

| Step | What it should have been |
|---|---|
| Start a campaign (as its Warden) | "Play with an AI Warden" |
| Find and press "Let the AI run this campaign" on the Party tab | Not a step at all |
| Make a character, from a link lower down the same tab | Part of the same flow |
| Start session 1 | Not a separate step |
| Open the Play tab | You are already there |
| See "The story has not started. Say what your character does." | The Warden sets the scene |

Six steps, and at the end the player is asked to start a story they came to be told. Three deeper faults sit behind that:

- **The AI is a switch on a human-run campaign.** So the person who wanted not to be the Warden is its Warden on record, and sees the Warden's tabs: the fight tracker, the workshop, private notes, planned cards. Those are spoilers for someone who is now a player.
- **The AI starts from nothing.** It reads the campaign's brief, but nothing in the AI path asks for one. To give it a setting you would go to the Story tab and write it yourself, as the Warden.
- **The same story is shown twice.** The Play tab shows the conversation; the Story tab's timeline now shows the same lines again. That is why "why is there a separate Story tab?" is a fair question: there should not be.

### 2. The tabs describe storage, not activity

| Tab | What is on it | The trouble |
|---|---|---|
| Party | Invite code and QR, the party, the AI switch, your own character, your permission choice, who is here, dice, delete | Seven unrelated things. The invite picture is the first thing you see every time, long after everyone has joined. |
| Play (AI only) | The AI conversation | A second copy of the timeline. |
| Story | The brief, plans, the timeline, AI recap and filing, cards, private notes | Preparation, live play and history on one long page. The beat box, the thing used most during a session, is a long scroll down. |
| Fight | The tracker, and the reaction roll | A fight is part of play, yet starting one means leaving the timeline. |
| Workshop | Creatures, Origins, Abilities, gear, worlds | Fine as preparation, but it sits level with play. |

### 3. "Start a session" is a bar, when it should be the front door

Play now happens only in sessions, but starting one is a thin strip above the tabs. Nothing on the home screen says a campaign is waiting to be played or is being played now.

### 4. Players live in two places

A player's sheet is one screen and the campaign is another, with only a back link between them. The Warden's requests arrive on the sheet; the story and dice are on the campaign. At the table, a player wants one place with their sheet, the story and the dice a tap apart.

### 5. Getting a character into a campaign is three ideas

"Your character here", "Bring Wren in", "Take out of this campaign", "Make one for this campaign", and, in the builder, "Which world is this character for?". They all work. Nobody would guess them.

### 6. The home screen is a list of everything

Characters, campaigns, three buttons that open three forms, worlds, the rules question, and the guest notice. A first-time visitor is not asked the one question that matters: *what did you come to do?*

### 7. Words

- **Warden** means the campaign's owner even when the AI is the Warden.
- **Story** is a tab; "the story" is also what the AI tells; "Play" is another tab.
- **Plans**, **cards**, **workshop** and **worlds** are four homes for preparation, with no screen that shows how they fit.

### 8. Empty screens do not say what to do next

"The story has not started", "No cards yet", "No characters yet" each describe a state. None offers the next step. This is exactly where John stopped.

## The proposal

### A campaign has three moments

| Moment | Who | What is there |
|---|---|---|
| **Prepare** | The Warden (hidden when the AI is the Warden) | The setting, plans, cards, and the workshop: everything decided before the group sits down. |
| **Play** | Everyone | The session: the timeline as it happens, the party, dice, the fight, and one box to add to it. |
| **Look back** | Everyone | The timeline by session with summaries, and the cards as the players now know them. "The story so far." |

Plus **Group**, a quiet fourth place: the invite code, who is in, permissions, and deleting.

On a phone these are a bar along the bottom, where a thumb is. Between sessions the app opens on Prepare (Warden) or Look back (players), each with a large "Start session" or "Waiting for the Warden to start". During a session it opens on Play.

### One Play screen, human or AI

```
+--------------------------------------------+
| Session 3 · 42 min              [End]      |
| Wren 3/4   Ash 4/4   Pip 2/6     (party)   |
+--------------------------------------------+
|                                            |
|  Warden   The bridge sways in the wind.    |
|  Wren     I test each plank as I go.       |
|  Rules    Wren rolled 7, Dexterity: passed |
|  ...the timeline, newest at the bottom     |
|                                            |
+--------------------------------------------+
| [ d20 ] [ Fight ] [ Card ]                 |
| What happens next?              [ Add ]    |
+--------------------------------------------+
```

- The middle **is** the timeline for this session. There is no second copy.
- The box at the bottom is the one way to add to it.
  - **Human Warden:** what you type becomes a story beat. Small toggles for milestone, private, and "about a card".
  - **AI Warden:** what you type is what your character does, and the Warden answers in the same stream. Suggested actions appear as buttons above the box.
  - **Player, human Warden:** the box is not offered (the Warden tells the story), but dice and their own sheet are.
- The party strip is always in view. For a human Warden, tapping a character opens "Act on". For a player, tapping their own opens their sheet.
- **A fight happens here.** Starting one opens the tracker as a panel over the lower half; its lines appear in the stream as now.
- Dice are a button, not a section.

### Playing with the AI Warden becomes one path

Home screen: **Play with an AI Warden**. Then:

1. **What kind of story?** Pick a kind of world, or type a sentence, or "Surprise me". This becomes the brief the AI works from. (For a group: share the code now.)
2. **Who are you?** Make a character, or pick one you have.
3. **Begin.** The session starts, and the Warden sets the scene.

Three steps, no Warden tools, no tabs to find. The person who started it is its *host*, not its Warden. A "Behind the screen" link, with a spoiler warning, lets the host read and correct what the AI has recorded.

### The home screen asks what you came to do

Four doors, then your things beneath them:

- **Join a game** (I have a code)
- **Play with an AI Warden** (solo or with friends)
- **Run a game** (I am the Warden)
- **Make a character**

Below: campaigns, each showing "Session 4 is being played: rejoin" or "Last played 3 days ago"; then characters; then worlds. The rules question moves into the Rules page, where people look for it.

### A player's place at the table

During a session a player has a bottom bar: **Sheet · Story · Dice**. Sheet is their character; Story is the same Play stream, read-only (or with the action box, if the AI is the Warden); Dice rolls in the open. Requests from the Warden appear over whichever they are on.

### One way to bring a character

A campaign with none of your characters in it shows one card: **"Who are you playing?"** with your existing characters and "Make a new one". Leaving is in Group. The builder's "which world" question disappears when it is opened from a campaign.

### Words

| Now | Proposed |
|---|---|
| Warden (the owner of an AI-run campaign) | Host |
| Story tab / Play tab | Play (live) and The story so far (history) |
| Party tab | The party strip on Play, and Group |
| Workshop, plans, cards, brief | Four sections of Prepare, in that order: Setting, Plans, Cards, Workshop |

### What stays as it is

The sheet itself, the builder's six steps, the rules of who can see what, the timeline's contents, the fight tracker's workings, worlds, the Account page. This is a rearrangement of where things are reached from, not a rewrite of what they do.

## How I would build it

In four steps, each one shippable and each leaving the app working:

1. **The AI Warden path.** The three-step start, the host role, Warden tools hidden for AI-run campaigns, and Play as the single stream for them. This fixes what John hit, and is the smallest piece.
2. **Play for human Wardens.** The same Play screen with the beat box, party strip, dice and fight panel. Story, Fight and Party tabs go; Prepare, Look back and Group arrive. The bottom bar on phones.
3. **Home and joining.** The four doors, campaign cards that show their state, "Who are you playing?".
4. **The player's place.** Sheet, Story and Dice together during a session.

Steps 1 and 2 are the bulk. Every step changes many end-to-end tests, because the tests walk the screens as a person does.

## Decisions for John

1. **Is "Prepare / Play / Look back / Group" the right shape?** Everything else follows from it.
2. **In a human-run game, should players be able to add to the timeline in words,** not only by rolling? Today only the Warden writes story beats. If the timeline is the record of everything said, players typing what their character does (as they do with the AI) would make human and AI play feel the same. It also means more for the Warden to read.
3. **"Host" for the owner of an AI-run campaign.** Or another word.
4. **Order.** I would do step 1 first. If you would rather see the whole Play screen for human-run games first, steps 1 and 2 can swap.

## Already fixed, outside this proposal

- **The AI Warden now opens the scene.** With a session running and nothing yet said, the Play tab shows "Begin the story", and the Warden says where the characters are and what could be done next. With an empty brief it invents a simple, inviting situation. At the start of a later session it recaps where things stand first.
- **The AI no longer narrates twice after mere record-keeping.** In a live trial of the opening it described the scene, then described the player's character kneeling to look at something, which is the player's choice to make. Now one telling is enough unless the rules produced something to report.
