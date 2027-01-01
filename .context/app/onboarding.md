# Onboarding: the first-run sequence

**Members meet it as "Self-Inquiry"** (t-207): the module, its stage on the map,
the questions and the emails never say "Onboarding", and neither does the AI. The
code keeps `onboarding` for the slug, the seat, the routes and these docs. See
[the name](#the-name-self-inquiry-t-207).

Description §3.9: the app welcomes, orients, gates and listens, then hands the
person into the journey. §15 builds it one piece at a time, and this doc grows
with it. What exists so far:

| Piece                                 | Where                                                                               | Task  |
| ------------------------------------- | ----------------------------------------------------------------------------------- | ----- |
| The discovery questions as data slots | `lib/app/onboarding/discovery-slots.ts`                                             | t-101 |
| The names those slots use             | `lib/app/onboarding/discovery-slot-names.ts`                                        | t-101 |
| The Core Set switch                   | `lib/app/onboarding/discovery-config.ts`                                            | t-101 |
| Weights                               | the questions editor, `/admin/app/content`                                          | t-101 |
| The journey, started at the gate      | `lib/app/journey/start.ts`                                                          | t-102 |
| The Onboarding module, `active`       | migration + seed `021-activate-onboarding`                                          | t-102 |
| The stages in order, over the shell   | `components/app/onboarding/first-run*.tsx`                                          | t-103 |
| Stage 1: the Invitation               | `components/app/onboarding/invitation*.tsx`                                         | t-205 |
| Stage 2: the Heart Behind Lelanea     | `components/app/onboarding/heart*.tsx`, `reading-view.tsx`, `use-open-piece.ts`     | t-206 |
| What the four pieces are called       | `lib/app/onboarding/heart.ts`, `app/api/v1/app/onboarding/reads`                    | t-206 |
| What the three stages share           | `components/app/onboarding/stage.tsx`, `lib/app/onboarding/stages.ts`               | t-205 |
| The narration and its player          | `lib/app/onboarding/narration.ts`, `components/app/onboarding/narration-player.tsx` | t-205 |
| What has been shown, per person       | `lib/app/onboarding/first-run*.ts`                                                  | t-103 |
| The reads in the shell                | `app/(lelanea)/app/read/[id]/page.tsx`                                              | t-103 |
| The questions, asked and resumable    | `components/app/onboarding/discovery*.tsx`                                          | t-104 |
| Stage 3: Self-Inquiry, its parts      | `components/app/onboarding/self-inquiry*.tsx`, `use-reflection.ts`                  | t-207 |
| Unfinished reflections                | `lib/app/onboarding/reflection-draft-store.ts`, `…/discovery/draft`                 | t-208 |
| Answers, skips, where a person is     | `lib/app/onboarding/discovery*.ts`                                                  | t-104 |
| The write route                       | `app/api/v1/app/onboarding/discovery`                                               | t-104 |
| The answers in the conversation       | `lib/app/onboarding/answers-context.ts`                                             | t-105 |
| Begin the journey: into Values        | `lib/app/onboarding/hand-off.ts`                                                    | t-106 |
| The step, and its route               | `components/app/onboarding/begin-journey.tsx`, `app/api/v1/app/onboarding/begin`    | t-106 |
| The Values module, `active`           | migration + seed `022-activate-values`                                              | t-106 |
| The AI opens the first conversation   | `lib/app/conversation/opening.ts`, `app/api/v1/app/conversation/opening`            | t-122 |

## The journey starts when the gate passes

Passing the gate creates the person's journey and enters the `onboarding`
node, so its once-only beats can be recorded with `recordNodeProgress`. The
mechanics are in [`journey.md`](./journey.md#a-persons-journey-starts-at-the-gate-15-t-102).

**Onboarding is the one `active` module.** Daybreak's engine enters only a
node whose module is live, and module rows are born `draft`. Owner ruling,
30 Sept 2026: activate Onboarding only, and each other module when its
content lands (Values, now active with t-106: see below). The migration
`20261005100000_app_activate_onboarding_module` moves existing databases and
the seed unit `021-activate-onboarding` moves a fresh one, each only from
`draft`. From then on status is the operator's, at Framework → Modules.

## The first run: the Invitation, then the Heart page (t-103)

On `/app`, a person who has not been through it meets the Invitation, welcomed by
first name, and then one page with the four pieces behind Lelanea (both below).
It covers the conversation until both are behind them, then hands on to the
discovery questions (below).

- **The name** goes through `firstNameFrom` (`lib/app/onboarding/first-name.ts`),
  the rule the welcome email shares: a blank name, or the platform's `'User'`
  stand-in, is no name, and `applyFirstName` closes the sentence over the gap.
- **Each beat is recorded once**, on the onboarding node, through Daybreak's
  `recordNodeProgress`: `initiation_shown_at` and `heart_shown_at`. One flat key
  per beat, because the merge is shallow. A beat is recorded when the person
  **moves past it** by pressing the stage's button, not when it appears or when
  a piece is opened. The client posts it to
  `POST /api/v1/app/onboarding/first-run` without waiting, with `keepalive` so a
  reload straight after the click does not cancel it. `GET` on the same route
  answers what is recorded and what is still to come.
- **A reload resumes.** The page reads the ledger on every render and renders
  only what is still pending. A ledger that cannot be read renders nothing
  rather than welcoming someone again.
- **No node, no record.** Before the journey has started, a beat cannot be
  recorded and is replayed once. The shell layout's `ensureJourneyStarted`
  backstop starts the journey on the next entry. The route never starts one
  itself: that belongs to passing the gate.
- **Shown once, then kept.** Owner ruling at claim: a piece is not pushed again.
  The resources drawer lists all four permanently under "about lelanea", and each
  opens in the workspace at `/app/read/<id>`, as does an article that names one.
- **Existing accounts** had nothing recorded before this, so each sees the
  first run once on its next visit to `/app`.
- **The cookie banner** is fixed over the bottom of the page. The first run
  pads itself clear of it with `useConsentBannerClearance`, as the gate does
  (t-117).

## Stage 1: the Invitation (t-205)

The introduction has three stages (`INTRODUCTION_STAGES`): the Invitation, the
Heart Behind Lelanea (below) and Self-Inquiry (t-207). The Invitation is the
first beat, still recorded as `initiation_shown_at`.

- **The screen's words are a page's**, `invitation`, edited at
  `/admin/app/pages` ([`content.md`](./content.md#a-screen-with-no-address)).
- **The welcome statement is the document** `the_initiation`, read from the
  database and opened on the same screen. Its title is never shown: the screen
  has its own heading, and a fresh install still holds the old title.
- **The narration is `public/audio/the-invitation.mp3`**, Lelañea reading that
  statement. Editing the statement does not change the recording. A new
  recording takes the file, and `seconds` in `narration.ts`, which a test reads
  out of the file.
- **Nothing is downloaded before play**, so the line cannot be moved until then.
  Seeking needs the server to answer `Range` requests with a 206.
- **The progress is a plain line.** Bars would look like a measurement of the
  sound.
- **Opening the statement leaves the narration playing**, so it can be followed.
  Moving on stops it.
- **If the file fails**, the player says so and points at the statement. Its play
  button stays, and tries again from where it stopped.
- **The button works at once.** Nobody has to listen or read first.

## What the stages share

In `stage.tsx`:

| Component     | Use                                                                                                           |
| ------------- | ------------------------------------------------------------------------------------------------------------- |
| `StageScreen` | the whole view: the shards of light, with the panel in the middle. Takes `style` for the cookie banner's room |
| `StagePanel`  | `stage`, `wordmark` (`center` or `start`), `logo`. Draws the wordmark, the marker and the logo's place        |
| `StageMarker` | the three bars, and "Stage 1 of 3" for a screen reader, both from `INTRODUCTION_STAGES`                       |
| `StageButton` | the one main button: full width, fully rounded                                                                |

**The logo's place is empty on purpose** (owner, 31 Dec 2026) and takes no room.
When Lelañea's logo is ready, set `STAGE_LOGO` in `stage.tsx` and all three
stages show it. Do not draw a stand-in.

## Stage 2: the Heart Behind Lelanea (t-206)

One page with four cards, each opening its piece over the page, and the
Disclaimer and Terms as quieter links. Its words are the page `heart`.

- **Who sees it.** It is behind someone who has `heart_shown_at`, or who has all
  four of the keys the old steps wrote (`read_offered_at:<id>`). Until t-206 the
  pieces were offered one after another, each recorded under its own key.
  Someone with none or some of those keys sees the page once. Nothing writes the
  old keys now, and nothing removes them (`progressFromLedger`).
- **The button works with nothing opened**, and nothing marks what was read.
- **Nothing here asks for agreement.** That is the gate's, before the
  introduction.
- **The open piece is in the address**, `/app#the_mission`
  (`use-open-piece.ts`). Opening one adds a history entry, so Back closes it,
  Forward opens it again and a reload finds it open. After `#` rather than in a
  query, which Next's router takes as another page. The button and Escape go
  back too, so no entry is left behind. If the address was opened with a piece in
  it there is nothing of ours to go back to, and the `#` is dropped instead.
- **Closing puts focus on the card that opened it, without scrolling.** After a
  reload the page is at its top, so there it does scroll to the card.
- **The view covers the window at every width**, over the shell and the cookie
  banner, which could not be pressed behind it anyway.

**One piece has one name inside the app: its card's title.** The first card is
The Intention, though its document is titled The Heart Behind Lelanea, which is
the page's own name. The reading view, the resources drawer
(`GET /api/v1/app/onboarding/reads`) and `/app/read/<id>` all read it from the
page's words through `lib/app/onboarding/heart.ts`, so an admin's edit reaches
all of them. The public site and the public documents API keep the document's own
title. An article in the resource library that names one of these documents keeps
the title an admin typed for it.

## Stage 3: the Beginning of Self-Inquiry (t-207)

The discovery questions, on the stage's panel at `/app`. The same question, without
the panel, is in the module's own area. `discovery.tsx` decides which question is
asked and what saving does; `self-inquiry.tsx` draws it.

- **The screen's words are a page's**, `self_inquiry`. The questions and the
  preamble are Lelañea's and are edited with the questions, which the page editor
  says when they are clicked.
- **The headings and the preamble show once**, before the first question.
- **The place in the set** ("3 of 30") is worked out by `placeInSet` from the set
  being asked. It is not the question's number, which keeps its gaps under the
  Core Set, and it says nothing about how many are answered.
- **Back** opens the question before with its saved answer. Saving there, or "Go to
  where I left off", returns to the first question still ahead. An answered question
  is changed, never skipped.
- **Text typed and not finished** is kept on the server as it is written, and is
  there on a return, on any device, with a line saying it is not finished. See
  [Unfinished reflections](#unfinished-reflections-t-208).
- **Save and return later** keeps the words unfinished, on this question and any
  other, then leaves. They do not become an answer: the question is the one offered
  on the return. Until the server has them the person stays, and is told which
  question's words are not kept.
- **Save and continue** makes them the answer. The box takes no more words while
  that is on its way.
- **A question's shape is hers.** A long one is set smaller, and a line break in
  the question, its hint or the preamble is kept.

### Unfinished reflections (t-208)

What is in the box is saved a moment after typing pauses, to `app_discovery_draft`:
one row per person and question, replaced in place (owner's ruling, 31 Dec 2026). A
slot value would not do, because every save would be a permanent version that the AI
reads.

**A draft is not an answer.** It does not move the place on, count as answered, or
mark the first sitting started. The AI, the notes, the memory index and the admin
never read it: only `lib/app/onboarding/reflection-draft-store.ts` touches the
table, and its test lists the only files that may import it. The words are never
logged.

| When                                                   | What happens                                                                                                                                             |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Typing pauses                                          | Saved after a second, at most every four seconds, and at least every ten however steadily someone writes. 15 a minute at most, of the 100 the app allows |
| The page closes or is hidden                           | What is left is sent at once in a request the browser finishes afterwards (`keepalive`). The save after a pause is the one relied on                     |
| A save fails                                           | The screen says so and it is tried again, less and less often, down to every 30 seconds. The browser asks before the page closes                         |
| The answer is saved                                    | The draft it finished is removed, just after (below)                                                                                                     |
| All the words are deleted, or typed back to the answer | The row is removed                                                                                                                                       |
| Another device has saved since                         | Nothing is written over. Both versions are shown, and the person chooses                                                                                 |
| The question leaves the set                            | The row stays, unread, and is there if the question returns. It is in the person's export, and goes with the account                                     |
| A yes-or-no question becomes a plain one               | The words stay and the choice is dropped                                                                                                                 |
| A plain question becomes a yes-or-no one               | The words stay, and show once yes or no is chosen                                                                                                        |
| The answer is removed in Lelanea's notes               | An unfinished change to it goes too, in the same transaction: it is mostly the same words                                                                |
| Someone signs out                                      | What is typed is saved first, waiting three seconds at most                                                                                              |
| The account is deleted                                 | The foreign key cascades                                                                                                                                 |

- **What a save names.** Each save makes a mark (`savedAs`) and names every mark it
  may be writing over: the last one known to be kept and any sent since. So the save
  made as a tab closes is not refused because of the one just before it. Any other
  mark in the row is another device's.
- **Not in the answer's transaction.** Daybreak's `appendSlotValue` opens its own and
  takes no other, so the draft is removed after the answer is saved. A failure
  between the two leaves a draft that says what the answer says: it is not shown,
  the next read removes it, and a new save writes over it.
- **Size.** Browsers finish at most 64 KiB of such requests for a page that has gone.
  A reflection at the limit of 10,000 characters fits in any script. Words that did
  not fit would go as an ordinary request, which the browser may drop, so what could
  be lost is what was typed since the last pause.
- **One copy in the browser.** `use-reflection.ts` holds what is in each box, by
  person and question, outside React: a skipped question still has a save to make,
  and a Back navigation can bring older server props. The server's copy fills a box
  first, and after that only when it is newer and nothing here is waiting.
- **A reload just after typing.** The new page is drawn before the last save of the
  old one lands, so the browser reads the drafts once more after loading.
- **New terms while someone is writing.** The save is refused, but does not take them
  to the gate as other refusals do (`gate-watch.tsx`): they would lose what it could
  not keep. The screen offers the terms in a new tab, and the words save once they
  are agreed to.
- **A save the server will never take** (the question has left the set, someone else
  is signed in) is not tried again, and the screen says to copy the words.
- **A question's id with a draft is not given out again** (`retiredQuestionIds`).
- **One person's words stay theirs.** Every save, and every answer, names whose page
  it came from, and the route refuses it when someone else is signed in by now.
- **The route** is `GET` and `PUT /api/v1/app/onboarding/discovery/draft`. It refuses
  anyone signed out or before the gate, API keys, a question outside the set and
  words over the limit. A stale save is a `409` with what is kept now.
- **Exports.** The person's includes their drafts whole. The organisation's lists who
  has one, on which question and when, never the words.

### What it says about answers

The statement is on the screen until something has been answered, wherever that
happens, and always in the module's area. **Every claim must be true of the code.**
Changing one of these means changing the words, in the page editor:

| It says                                           | Because                                                                                                                                                                         |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lelanea, the AI, reads your answers               | `answers-context.ts` puts them in every turn. Unfinished words are not answers, and it never reads them                                                                         |
| Kept until you remove them or delete your account | no job deletes a slot value; `deleteNote` (`lib/app/slots/delete-note.ts`) wipes every version, and any unfinished change; the foreign key cascades on erasure                  |
| You can change one, and earlier versions are kept | `answerDiscoveryQuestion` appends a version and never overwrites                                                                                                                |
| An administrator can reveal them, on record       | the slot browser masks `sensitive` values, and revealing writes `framework.slot_values.reveal` to the audit log                                                                 |
| Unfinished words are saved, and only you see them | `app_discovery_draft`: the draft route serves only its owner, no admin screen reads it, and the organisation's export leaves the words out                                      |
| Conversations are private unless you share them   | an admin opens a member's conversation only through an active share, on record (`conversation-access.ts`). **Not yet true of Analytics**, which quotes unshared messages: t-209 |
| Lelanea may quote answers; a provider processes   | answers are in every turn's context, and the turn goes to the model's provider                                                                                                  |

## The name: Self-Inquiry (t-207)

- **The module's row owns it**, and the stage's label is its own row, both edited in
  the admin. `20270101120000_app_self_inquiry_name` moved each only where it still
  said "Onboarding".
- **A sentence that names the module uses `moduleNameFor(slug)`**
  (`lib/app/modules/name.ts`): the row's name, or `fallbackModuleName` when it could
  not be read, which knows this one slug does not spell its name.
- **The AI is told** to say the module's name and never the key, on every seat of
  the voice agent (`questionsNameNote` in `lib/app/voice/context-contributor.ts`),
  because the journey tools return map keys.
- **The address stays `/app/modules/onboarding`.** It is the slug that journeys,
  answers, the map and the journey filter are keyed by, and the shell reads the open
  module out of it, so a second address would need translating in each of those.
- `tests/unit/components/app/member-words.test.ts` fails on the old word in any
  string a member could be shown.

## The discovery questions: asked, then offered, and always in Onboarding (t-104)

The source asks that the questions not be rushed (`pacing.rushDiscouraged`,
`allowPartialCompletion`), so they are answered over as many sittings as the
person wants. Owner ruling, 30 Sept 2026, on where they live:

- **The first sitting is on `/app`**, straight after the Heart page: the
  headings and the preamble, then each question in turn. **Save and return
  later** hands back the conversation.
- **A return to `/app` offers the next question; it does not ask it.** A
  card shows the question with **Answer it** and **Not now**. Not now leaves
  the conversation until the app is next loaded (a reload, or a new visit),
  so moving between `/app` and the modules does not offer it again; the next
  visit does.
- **Onboarding's own area (`/app/modules/onboarding`) always has the whole
  set**, whatever `/app` is doing: continue, pick up a skipped question,
  revise an answer. The module the set names gets the questions in place of
  its placeholder, and the surface's link and copy name that module, read
  from the set. Content that belongs to a module is visible in its area. Once
  no question is left unasked, the area opens the first one still waiting
  after a skip; only when every question is answered does it say so.
- **When every question is answered or skipped, `/app` shows nothing more.**
  Skipped questions wait in Onboarding's area; they are not pushed again.
- **When the set does not allow partial completion**
  (`pacing.allowPartialCompletion` off in the admin's Questions panel), there
  is no Skip and no way to leave, and the route refuses a skip
  or a leave. A return to `/app` asks the next question again rather than
  offering it, without the preamble.
- **The answer box** has a `<FieldHelp>`: there is no right length or right
  answer, and it can be changed any time in the module's area.
- **Only past the gate.** The write route refuses an answer, a skip or a
  leave (`403`, nothing written) from anyone the shell layout would send to
  the gate (`hasPassedGate`, `lib/app/gateway/gate.ts`, t-124). The surface
  never shows the questions before the gate; this closes the API, where an
  answer could otherwise be given before the terms it is given under are
  accepted. The first-run route needs no such check: it writes only on a
  journey, and only passing the gate starts one.

**How it is held.** Nothing lives only in the browser, but for the moment before a pause. The surface keeps
what it saved on the page, so a Back navigation that restores older server
props does not ask again, but an answer it saved is laid over the server's
only while it is the newer slot version: one revised since on another device
wins.

- **An answer** is the head value of its question's slot, appended through
  Daybreak's `appendSlotValue` with provenance `{ moduleSlug, nodeKey:
'onboarding' }`, confidence 10, source `direct`. A revision appends a
  version, and an identical answer writes nothing. A save that fails says so
  and keeps the text.
- **A branching question** (q04, q25: a `conditionalFollowUp`) asks yes or no
  first, then the follow-up for that answer. The value is written `Yes. <words>`
  or `No. <words>`, so it reads whole beside the question to her and to the
  person. `readAnswer` parses the branch back to prefill a revision.
- **A skip** is a beat on the onboarding node, `discovery_skipped_at:<id>`,
  one flat key per question like the first run's. The question stays
  unanswered, never blank. **A core question cannot be skipped**: the surface
  offers no Skip, and the route refuses one.
- **The first sitting is marked started** (`discovery_started_at`, recorded
  once) at the person's first answer, skip or leave. Held on the node rather
  than derived from answers, so it survives a Core Set change that takes the
  answered questions out of the set.
- **Where a person resumes** is the first question in the **current** set
  that is neither answered nor skipped (owner ruling, 30 Sept 2026). It is
  computed from the slot heads and the node's `progress` on every render, so a
  reload, a week away, or a change to the Core Set switch lands on the right
  question. Answers outside the current set are kept, just not asked.

**The route** (`POST /api/v1/app/onboarding/discovery`, `withAuth`, API keys
refused) takes `answer`, `skip` or `leave`. It refuses a question outside the
caller's current set, an empty answer (skip it instead), an answer over
`MAX_ANSWER_LENGTH`, a missing branch on a branching question, and a branch on
one that does not branch, and a skip or leave when the set does not allow
partial completion. An answer's response carries the slot `version` that now
holds it. `GET` answers the caller's whole state, but not what is unfinished, which
has its own route. Answers are never logged.

**A skip or leave with no journey yet** answers `recorded: false`. The shell's
`ensureJourneyStarted` starts the journey on the next entry, and the skipped
question comes back once. Answers need no journey.

**The module page reads narrowly.** Every module's page first asks which
module the set names (`getDiscoveryModuleSlug`, one column); only that
module's page reads the session and the person's answers.

**Proved on a real database** by `npm run smoke:app-onboarding`: an answer
that marks the sitting started, its revision as version 2 with onboarding
provenance, a skip and a leave on the node, and a fresh read resuming after
them.

## The conversation mirrors the answers back (t-105)

**Which seat.** While the discovery questions are ahead of a person, the
conversation pane talks to the `onboarding` seat (register `first-meeting`).
Once every question in the current set is answered or skipped, it talks to the
`facilitator` seat. The shell layout reads it server-side
(`lib/app/onboarding/conversation-seat.ts`) and hands it to
`ShellLayoutProvider`. When the last question is answered in the workspace, the
questions surface moves the pane on in the browser (`useOnboardingFinished`),
because a layout is not re-rendered by moving between its pages. A state that
could not be read gives the facilitator seat. Each seat has its own transcript.

**The answers in the turn.** `lib/app/onboarding/answers-context.ts` puts the
person's current answers into every facilitation turn on a seat bound to the
voice agent, quoted line by line under their question. On the onboarding seat
the framing is the phase's own: mirror their words, don't assess, never push
the pace. After it, the answers are the baseline to quote from.

- **One block per turn.** A request carries one context tuple, so the answers
  are composed into `loadFacilitationVoiceContext` rather than registered as a
  contributor of their own. Registering one would replace the voice block.
- **Theirs only.** Read by the request's `userId`, which the facilitation route
  sets from the session and `buildContext` keys its cache on. The admin
  `voice` path carries none. A written answer drops the person's cached block,
  so the next turn has the new words.
- **Masked stays masked.** A head value that is Daybreak's redaction sentinel is
  named as kept private, and nothing of it is supplied.
- **Bounded.** 1,500 characters per answer, 6,000 across the block. Past that
  the block says so and names `get_state` for the rest.

**Proved on a real database and model** by `npm run smoke:app-onboarding`
step 8: a stored answer, then a facilitator turn asked to quote it.

**The golden set** has a `mirroring` kind. Its case puts the person's words in
the prompt, because the comparison sends no context type. The kind is allowed,
not required: a set already stored in an install has none, and a required kind
would refuse every edit to it. A fresh install gets the case from the seed
file. An install that already has the set can add one on the Voice page (start
a new version first if the current one has run).

## Begin the journey: the hand-off into Values (t-106)

§3.9 ends onboarding with a hand-off into Module 01. **Once every question in
the current set is answered or skipped** (the Core Set or the whole set,
whichever is on; skipped questions are allowed), the questions surface offers
**Begin the journey**: on `/app` in place of the questions, and in
Onboarding's area above them. The step says any skipped questions are still
waiting in Onboarding, and that Values is not written yet.

- **Pressing it** posts `POST /api/v1/app/onboarding/begin` (`withAuth`, API
  keys refused), which runs `beginJourney`: Values entered, onboarding
  completed (see [`journey.md`](./journey.md#onboarding-hands-the-person-into-values-15-t-106)).
  It answers `next: /app/modules/values`, and the client goes there and tells
  the shell the journey moved, so the map re-reads.
- **Refused** with a `400` while a question is ahead, a `409` with no journey
  or when the engine refuses (Values not live). Repeating it is `already`,
  with no write.
- **It never starts a journey.** Starting one belongs to passing the gate,
  and only the shell layout checks the gate before its backstop does it. The
  step renders only inside that shell, so a person who can see it has one.
- **Offered until both halves are done**, read on every render as
  `DiscoveryState.handedOff`, from the same node-state read the ledger uses. A
  hand-off begun in this page is not offered again on a Back navigation.
- **The answers stay revisable** in Onboarding's area afterwards (the authored
  module says `produces.revisitable: true`). Nothing about the questions reads
  the node's status: answers are slot values, and `recordNodeProgress` still
  takes a skip on a completed node.
- **The conversation** is already on the facilitator seat by then (t-105),
  and the AI speaks first: see the next section.

**Proved on a real database** by `npm run smoke:app-onboarding` step 9:
refused with questions ahead, then onboarding completed and Values entered by
the real engine, read back by the map as done and current, repeated with no new
event, and an answer revised afterwards.

## The AI opens the first conversation (t-122)

Each later session opens with a recap built on this mechanism (f-recap t-142):
[`conversation.md` → The recap](./conversation.md#the-recap--the-ai-opens-each-new-session-f-recap-t-142).

Owner ruling, 1 Oct 2026: after the hand-off the AI speaks first, on the
person's own words. `lib/app/conversation/opening.ts` builds it out of the
pieces a turn already has, and Sunrise's `openingTurn` (#474), which lets the
agent open a turn with no user message:

- **A turn like any other.** `POST /api/v1/app/conversation/opening` runs a
  facilitator turn through `runFacilitationTurn` (divergence Row 18), so it is
  metered, deadlined and recorded on `app_turn` as a member's is. What steers
  it is `OPENING_MESSAGE`, written on the server and passed as
  `openingTurn.content`; the route reads no body, so nothing a client sends
  reaches it. The answers it opens on are already in context: t-105's block
  rides on the facilitator seat too.
- **Nothing in the person's name.** `openingTurn` is injected as a system
  message and never stored as a user row, so the person's transcript, the
  model's later history, their export and Sunrise's analytics hold only the
  AI's reply. (A first build sent the instruction as the person's message and
  filtered it out of one reader; review round 1 found the seam.) Sunrise still
  titles the new conversation from it, which only an admin sees.
- **Once per person, keyed on the turn id.** Every opening runs under
  `OPENING_TURN_ID`, and the ledger is unique on (person, turn id): a second
  request while it runs is `turn_in_flight`, one after it completed replays
  the recorded reply with no model call, one after it failed runs it again.
  New words need a new id (bump its version), and an old opening then counts
  as having spoken, so nobody is opened twice.
- **When it is owed** (`openingDue`): past the gate, handed off
  (`handedOffFrom`), nothing said on the facilitator seat, an agent there to
  speak, and the opening not yet completed. "Said" is any message of the
  person's in a facilitator conversation (the opening writes none, so it
  needs no exception), or a crisis safety event: a message answered with the
  resource alone is stored nowhere, and a person who reached for help is not
  then greeted brightly. Any other recorded turn on the seat counts as well,
  an earlier version's opening included, so bumping the id opens nobody
  twice. An opening that has failed `MAX_OPENING_ATTEMPTS` (3) times is given
  up on: each attempt is a model call, and a cause that keeps failing it would
  otherwise be paid for on every load. The route refuses on the same terms,
  so the pane is never told to ask for an opening the route will refuse. Someone who typed
  to the facilitator before pressing Begin has already spoken and is not
  opened on.
- **No chat sub-caps on the route.** They bound model calls, and the ledger
  already holds this to one per person; charging them let the pane's polling
  of an opening in flight spend the person's chat allowance.
- **The pane** reads `opening` off the transcript read (facilitator seat,
  empty transcript only) and asks when idle; it asks the read again when the
  shell's journey-moved count changes, which Begin bumps. While it runs the
  thinking row shows and the composer waits. One still running elsewhere (a
  reload, a second tab) is asked again every few seconds until it lands as a
  replay. One that does not land leaves nothing behind: no ending row, nothing
  in the box. A connection that drops mid-opening reads the transcript again,
  adopting the reply if the turn completed server-side; at most twice, and
  never after an ending the server chose (an error frame, a refusal, an
  opening still in flight past the client's patience), which asking again
  would only meet again while the composer waited.
- **What it is told** (`OPENING_MESSAGE`) points at the answer lines by their
  `> ` marker and forbids quoting a question or an example from her own
  instructions as theirs. Without that, the pinned model, given thin answers,
  quoted a question's wording or an example from the voice prompt as
  something the person had said.
- **The transcript scopes it by its turn row.** With no row of the person's
  to bound it, the assistant rows before their first message are the
  opening's only from its latest attempt's start, and none are when it failed
  with no reply linked. The read takes the opening's row even while its
  conversation id is unset (a re-run clears it at the claim), and matches
  every version of the id (`isOpeningTurnId`). The ledger's reply lookup
  reaches a few seconds before the claim for an opening only
  (`NO_USER_ROW_GRACE_MS`), against clock skew.

**Proved on a real database** by `npm run smoke:app-onboarding` step 10: the
opening owed after the hand-off, run through the real hook and model, quoting
the person exactly (every quoted span is in one of their answers, which
step 10 gives the texture of a person's), no row stored in their name, then
asked again and replayed
with no second model call, and no longer owed.

## A discovery answer is a data slot

Owner ruling at claim (journalled on §15): the questions behave like data slots.
Each question is one slot, `discovery_<question id>`, in the `discovery`
group, **declared by the Onboarding module** (owner ruling, 25 Sept 2026: the
questions are Onboarding's, built from Daybreak's elements, see
[`building-with-daybreak.md`](./building-with-daybreak.md)). A person's answer is written as that slot's value, in their
own words. Everything Daybreak does for a slot value then applies with no work
of ours:

- **Subject access.** `framework_slot_value` is in Daybreak's export manifest,
  earlier versions included.
- **Erasure.** The hand-written `ON DELETE CASCADE` on its `userId` removes it.
- **Reading back.** The agent reads answers through `get_state`, in Onboarding
  and in every later module: `get_state` reads a person's values in every scope,
  filtered only by the agent's allowlist, which names the `discovery` group. Seed 013 writes the allowlist on a fresh database;
  migration `20261002100000_app_discovery_question_weight` adds it to an existing
  grant.
- **The person's own panel.** The slots are `open`, so the person sees and can
  correct their answers.

### Onboarding's slots, declared through Daybreak

The slots are the `slotDefinitions` of the module the question set names
(`AppQuestionSet.moduleId`, Onboarding in Lelañea Fulton's file), handed to Daybreak's
`registerModule()` by `registerJourneyModules()`
(`lib/app/onboarding/discovery-slots.ts`). Daybreak scopes them
`module:onboarding`, and its own module slot sync reconciles them. Nothing of
Daybreak's is edited: the definition is built from `app_discovery_question`,
the one place an admin edits a question's words, the way t-87 builds each
module's name from its row.

- **At boot**, `initLeafApp()` registers the modules from the roster, then
  again with their names and the questions. **Registration never throws**
  (Daybreak's boot contract). A failed read of the questions is logged, and
  the slots are declared as Daybreak last synced them: registering Onboarding
  without its slots would have the module pass retire every one of them. Only
  when that read fails too does the module register without them. A failed
  read of the names only logs, and the names already registered stand (at
  boot, the roster's).
- **After a question write**, `resyncDiscoverySlots()` registers the modules
  again and runs Daybreak's `syncRegisteredSlotDefinitions()`.
- The slots are not rows in `app_slot_definition`, which is the global
  taxonomy. A copy there would be a second editable version of the same words.
- **They are not yet visible in Onboarding's own area.** Daybreak's module
  page (Framework → Modules → Onboarding) has no tab for a module's data
  slots, so it shows only the Core Set switch. Until
  [daybreak#281](https://github.com/human-centric-engineering/daybreak/issues/281)
  ships, the slots are listed on Framework → Slots with scope
  `module:onboarding` (its search does not match on scope), and the words are
  edited in our questions editor. Do not add a tab by editing Daybreak's
  `module-detail.tsx`; take the tab when it arrives on a sync.

### Always `sensitive`: the grade that keeps the words

Owner ruling, 25 Sept 2026. **`special_category` does not mask a free-text value;
it discards it.** Daybreak masks before storage, so the person's words become a
redaction sentinel as they are written
(`lib/framework/data-slots/capabilities/masking.ts`). Neither the person nor the agent
could read them again, and onboarding would have nothing to mirror back.

`sensitive` stores the words. The admin slot browser masks them unless an admin
reveals, and the reveal is audited. So the grade is fixed in code and is not a
per-question setting. `tests/unit/lib/app/onboarding/discovery-slots.test.ts`
runs the projected grade through the real masking policy.

### The agent's to read, never its to write

`GuardedFillSlotCapability` (`lib/app/slots/capture.ts`) refuses any
`discovery_` slug before the framework writes anything, on every path. The agent's
reading appended as a newer version would replace the person's words as the head
value. The slots are also absent from the capture vocabulary the agent is shown,
because that list reads the taxonomy alone.

The taxonomy refuses the `discovery_` slug prefix and the `discovery` group key
(`authoredSlotSlugSchema`, `authoredSlotGroupSchema`, used by the editor and the
taxonomy file). No authored slot can take an answer's identity. A person's notes
and the history routes still accept a discovery slug, because they only read it.

## A question id is never given out twice

An answer is filed under its question's id. So:

- A reworded or reordered question keeps its id.
- A removed question's row and history are deleted, but **its answers are
  not**. Daybreak's module slot sync deactivates its slot, which keeps the last
  wording.
- That deactivated slot is the tombstone. `nextQuestionId()` counts it, so a new
  question takes the id after the highest ever used. An import that would
  re-create it is refused, naming the id.
- Answers filed under a slug count too, with or without a slot. A question
  added while the sync was failing can be answered and then removed before any
  sync projects its slot; its answers still hold the id.

Without that, a new question under a freed id would inherit the old answers as
its own.

## Weights, core questions and the Core Set

Each question has a weight from 0 to 100. **A question weighted 100 is core:
it is always asked and cannot be skipped** (owner ruling, 25 Sept 2026).
`getDiscoverySet()` marks each question `core`. The questions surface offers
no way past a core question, and the route refuses a skip of one.

**Core Set only** is the Onboarding module's own config, not a column of ours:
`discoveryConfigSchema` (`lib/app/onboarding/discovery-config.ts`) is the
module's `configSchema`. Daybreak renders it on the module's Config tab
(Framework → Modules → Onboarding), validates every save, and keeps each
version. When it is on, only the core questions are asked. The questions
editor reports its state and links there.

- **The weight is a slider on each question's row**, saved about half a second
  after it is let go of, so the core questions can be chosen down the whole
  list without opening each. Saves go one at a time, because each needs the
  question's current revision. A value let go of during a save is sent once the
  page has refreshed. A refused save says so on the row, shows the stored
  weight again and re-reads the page, so the next attempt carries the current
  revision. The dialog keeps its number field, for a new question. An open
  dialog saves against the revision it opened at, so a slider save landing
  meanwhile makes its save conflict rather than be silently undone.
- **Every question starts at 100 and the switch starts off.** Which questions
  are core is the owner's call, so turning the switch on changes nothing until an
  admin lowers some weights.
- **The Core Set is never empty.** If the switch is on and nothing is weighted
  100, `getDiscoverySet()` asks every question and logs an error. A module config
  that cannot be read or does not parse also asks every question, logged.
- **Numbers are the set's own.** The Core Set skips questions without
  renumbering them, so the person's "question 4" and the admin's are the same
  question.
- **The weight is not in her file.** It is an admin setting. An import of a file
  with no `weight` keeps the stored weights; a file that names a weight applies
  it. An export carries the weights. Restoring an old wording from history keeps
  the current weight, as it keeps the number.
- **The slot's `priorityWeight` stays 0.** Daybreak defines it as sequencing
  ("higher = asked sooner"), and core means something else, so borrowing the
  column would bend Daybreak's meaning.
- **Enforcing "cannot be skipped" beyond the questions surface** would be a
  facilitation-map gate on the way out of Onboarding. Daybreak's `slot`
  conditions compare typed values only and cannot yet test that a free-text
  answer exists: that is an ask of Daybreak, not something we build around it.

## Every question write re-syncs the slots

Every question save, restore, add, removal and import ends in
`resyncDiscoverySlots()` (called from `lib/app/content/admin/registry.ts`),
**including one that changed nothing**. That makes the page's remedy real: when a sync fails,
the page warns that the AI is still reading the questions as they were, and
says to open any question and save it. That save retries the sync. The pass is
idempotent, so an unneeded run writes nothing. A reorder changes no slot and
does not re-sync. **A save of the question set re-syncs too**: the set names
the module that declares the slots and holds the Core Set switch, so moving
it to another module moves both.

**Re-syncs run one at a time.** The module registry is process-global, so two
overlapping writes could each register and the older snapshot be the one
synced while the newer write reported success. `resyncDiscoverySlots()` queues
them, the way Daybreak queues its own global slot sync. A re-sync whose read
of the module names fails keeps the names already registered, so a save
never undoes the names boot read.

A failure on a save (a question's or the set's), add or removal is reported on the page, as the slot editor
does. An import and a history restore only log it: the import has nowhere to
carry the outcome, and the history dialog is shared by every content
collection. The next question save, import or boot repairs either.

## Anti-patterns

- **Reading an unfinished reflection anywhere but the person's own screen.** They
  have not said it yet. Not the AI, not a count for an admin, not a reminder.
- **Letting a client say what the opening says.** Its words are the
  server's; the route reads no body.

- **Grading a discovery question `special_category`** to protect it. That
  destroys the answer. See above.
- **Letting the agent `fill_slot` a discovery slug**, to "keep the baseline up
  to date". What it learns goes in the taxonomy's slots. The answer stays the
  person's.
- **Reusing a question id**, even for a question on the same theme. The old
  answers would read as answers to the new words.
- **Putting the discovery slots in `app_slot_definition`.** That gives them two
  editors and two wordings.
- **Making them global slots again**, or adding a Core Set column to our
  tables. They are Onboarding's: its slots and its config.
- **Using `priorityWeight` to mean core.** It is Daybreak's sequencing field.
- **Keeping a person's place in browser storage.** Where they are is derived
  from their answers and the node's beats, which survive a new device.
- **Writing an empty value for a skipped question.** A skip leaves it
  unanswered; an empty value would read as an answer of nothing.
