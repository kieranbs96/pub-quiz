# Gameplay

The host runs a traditional pub quiz. No reaction-time scoring, automatic question timer or compulsory shared screen. This is the target experience; see [delivery phases](ROADMAP.md) for what ships first. [Questions](QUESTIONS.md) covers content and selection, [Design](DESIGN.md) covers presentation, and [Realtime](REALTIME.md) covers synchronisation.

## People, devices and information

A **room** lasts for the evening. Each **quiz** in it has its own rounds, scores and jokers. A **team** is one scoring entry, including a solo player. The host chooses individual or team play; both use one controlling device per entry. Allow 1–20 teams (including a playing host); a non-playing quizmaster and displays don't use team places.

| Role | Can see and do | Must not see |
| --- | --- | --- |
| Playing host (default) | Compete on the same terms as others; configure, advance, pause, mark and close rounds; see progress counts | Future questions, unrevealed answers, others' private answer sheets or joker choices before results |
| Dedicated quizmaster | Run without competing; preview the questions and key, replace individual questions and adjudicate all disputes | Private material on any audience-facing output |
| Player | Edit their team's sheet, see team status and public information, vote when eligible | Other teams' submissions except anonymised items requiring a vote |
| Shared display | Join as Display using the room code; show lobby, QR, teams, round and question numbers, prompts, images, reveals, standings and ceremony | Private controls, individual submissions, keys before reveal or unreleased prompts |

All essential gameplay must work on phones alone. A separate display is preferred; ordinary casting or mirroring copies the source screen, so mirror **display mode**, not a private host view.

## Prepare the quiz

1. A guest uses the shared host passcode for first-time authorisation on a device; no player accounts or host passcode for joining. Target a ready-to-share lobby in under 30 seconds via **Quick Start** (Classic defaults). **Custom Quiz** walks through length and difficulty, categories and order, gameplay rules, then review.
2. Choose a preset or customise individual rounds: Short & Sweet (3 × 5), Classic (5 × 10, default), Full House (8 × 10), or Custom (1–10 rounds, 5–15 questions each). Respect [format and inventory limits](QUESTIONS.md); 150 slots is a configuration ceiling, not a promise of available questions.
3. Either host can see category, type and difficulty distributions and regenerate whole rounds. A dedicated quizmaster who has previewed any question or key must regenerate the quiz before becoming a competitor. A playing host must not receive a hidden preview in client data.
4. Allow full edits in the lobby. At start, lock categories, order, difficulty, scoring and joker rules. Keep standings visibility, sound and late-entry controls adjustable. Skipping an upcoming round or ending early needs confirmation. Honour content restrictions through every regeneration.

## Join and wait

- Join by six-digit code (display as `482 916`), QR code or direct invitation. Offer copy link and native share on supported devices. Rate-limit attempts; a code is not proof of host or team identity. Expire after 24 hours of inactivity; hold closed codes out of reuse for 24 hours. A stale invitation must never follow a recycled code.
- Choose and edit a unique team name, emoji and colour. Provide random name and randomise-all options; no uploads. Show connected teams, readiness, upcoming categories and temporary emoji reactions. No chat or lobby mini-games.
- The host may remove teams, lock entry and start without unanimous readiness. Readiness and finishing a round are distinct signals, not access controls.
- During a quiz, late joiners wait for host approval unless entry is disabled. Admit approved teams with zero points and an unused joker if enabled. They can answer already presented questions in an open round; no retroactive participation in closed rounds. Do not let them play a joker after that round's first question. Reconnection to an existing team is not late entry.

## Run a round

**Introduction → questions → optional last call → finalising → reveals and adjudication → results.** Repeat until the final results or confirmed early end. The host controls progression, not the fastest team.

### Introduction and jokers

When jokers are enabled, each team gets one double-points round per quiz. Reserve any upcoming round from the lobby, change that reservation before it starts or decide on the introduction screen. Show the host who has **decided**, not which choice they made. Lock before the first prompt (or entire picture sheet) appears. Keep choices private until round results. Return a reservation if its round is skipped. Automatically use any remaining joker on the final round. The host can disable jokers during setup, not mid-quiz.

### Questions and submission

- Release one question at a time, except a full picture sheet. Everyone may revisit and edit any released answer in the current round. Future prompts stay hidden. The shared display follows the host, not a player's navigation.
- Save selections immediately. Save text and numbers after 500 ms of inactivity and flush on navigation or Finish Round. Distinguish saving, saved and offline; retain unsent drafts locally and retry while eligible. Never treat a draft as acknowledged. Reject stale writes and duplicate effects.
- **Finish Round** signals readiness, not final submission. Allow edits until closure. Host sees answered counts and ready status, not answer contents. Close immediately if ready, or start a 30-second final countdown (extend or cancel). Confirm forced closure when answers are missing. Include saved answers even for teams that never selected Finish Round.
- On close or countdown expiry, make connected sheets read-only immediately, flush pending submissions and show **Finalising answers…**. Allow three seconds for pending writes; then lock accepted submissions atomically and reject later changes. No answer reveal during this window. A server deadline, not the device clock, governs acceptance. See open questions below for the distinction between pending and new edits.

### Reveals, marking and disputes

1. Reveal one answer at a time under host control, or reveal all remaining answers. Show prompt, key, optional fact and percentage correct. Show each team its own submission and credit privately. Avoid presenting unresolved marks as final. Never show the sheet of another team on the shared screen.
2. Use automatic marking for clear cases and anonymous review for ambiguous cases (see [marking rules](QUESTIONS.md)). Show the adjudicator the submitted answer alongside the correct one. A non-playing host adjudicates all disputes. A playing host adjudicates other teams' answers; the other teams decide disputes concerning the host's own answers by majority vote, excluding the host.
3. During reveals, allow reports of incorrect answers, ambiguous wording, missing alternatives, outdated information, broken or incorrect imagery, or language errors. Record for editorial review. The host can accept additional answers for this quiz, void the question for everyone or uphold the marking. Respect the vote requirement for the playing host's own disputes. Never silently rewrite the question bank.
4. Resolve disputes before publishing final scores. Award one point per correct answer, zero for blanks, errors or voided questions; no partial, negative or speed points. Double the team's earned points on its joker round. Recalculate affected totals rather than applying a correction or bonus twice. Example: eight correct answers, including one later voided, give seven base points or fourteen with a joker.

### Standings, pauses and disruptions

- Default to standings after each round. Also support always visible or final only, honouring answer and joker secrecy. Show identity, total, latest round points, rank changes and joker status. Finish the last round with the ceremony instead of an ordinary leaderboard.
- Allow manual pauses and optional scheduled breaks (off by default). Offer five minutes, ten minutes, a custom countdown or indefinite pause. Preserve progress, disable answer entry, allow review of previous reveals and permitted scores, and show a break screen. Host can extend or end a break early.
- On player refresh or reconnection, restore identity, acknowledged answers, score and joker state. Host-approved device transfer ends the old device's ability to submit. A transport interruption alone is not proof that the host has left: retry, then poll every 3–5 seconds with slower inactive-tab updates, reconcile and resume real-time delivery on recovery. Warn the host if several teams are affected.
- On host loss, automatically pause and preserve progress. Show **Waiting for the host to reconnect…**. After 60 seconds, another player can request hosting subject to a majority vote. Allow voluntary transfer at any time. Recovery must not create two active hosts or reveal the key to a competitor.

## Finish the night

- **Early end:** confirm completed and skipped counts, whether the active round counts and how many jokers remain. Finish and mark the active round normally or discard it. If any team has an unused joker on early termination, remove all joker bonuses and rank by base points. Then apply the normal finish procedure.
- **First-place tie:** the host may declare a shared victory or run a closest-number tie-breaker (default). Only joint leaders submit, hidden until all have answered. Compare absolute distances, not speed or standard numerical tolerance; no jokers. Repeat with those still equally closest until resolved or a shared victory is declared.
- **Ceremony:** count down from last place to a podium and winner. Optional, relevant awards do not affect scores: The Mastermind (highest score), Clean Sweep (perfect round), Comeback Kings (biggest climb), Joker Genius (largest bonus), One of a Kind (most sole correct answers), Wooden Spoon (lowest score), So Close (near numerical misses). Respect motion and basic sound preferences.
- **Play Again** keeps settings, categories and teams with fresh questions subject to availability. **New Quiz** reopens setup and the lobby. Both keep the code, connected displays, identities, session results and wins; reset quiz scores and jokers. **End Night** closes the room and returns everyone home.
- Retain the last 20 quizzes locally with manual clearing. Private review includes each prompt, image, own answer, key, credit, explanation and percentage correct. Unlisted results links expire after 30 days; expose only score summaries, round performance, podium, joker use, awards, date and duration, never questions or individual submissions. Offer branded winner, leaderboard and personal results cards via download or native sharing, not PDF. Later statistics describe the device's teams, not a verified person.

## Unresolved rules to settle before the affected milestone

- **Votes and solo play:** define quorum, ties, abstentions, no eligible voters, absent tie-break entrants and what happens if no host is elected. Clarify transferred hosting privileges after previews or when a competitor takes over.
- **Timing:** decide whether edits clear readiness, how pauses intersect with countdowns and finalisation, and how to distinguish already pending writes from new edits during grace. A client timestamp alone cannot prove that an answer was pending.
- **Scoring:** specify treatment of a joker on a discarded round, a skipped last round, late arrivals after the last joker opportunity, and early termination before any scored round. Define percentage denominators, tied ranks, award ties and near-miss criteria, and shared wins in the session tally.
- **Scope:** clarify which controls are available before the enhanced host controls phase. A phased omission is not a change to the intended rules.
