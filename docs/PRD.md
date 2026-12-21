# Pub Quiz — product requirements

**Promise:** Put a traditional pub quiz on the table in under 30 seconds of setup. A family member should be able to organise the night and still compete without seeing a single answer early. No app download, player account or question writing required. This is a design target, not measured performance.

## First night

1. On a phone, select **Host a Quiz**, authorise with the shared host passcode if needed, and choose **Quick Start**. Start with five ten-question rounds, Mixed difficulty, Classic question mix, playing host, optional joker enabled and standings after each round. Show the invite lobby; the 30-second target ends here, not when everyone joins. Measure first-time and returning hosts separately.
2. Alternatively **Custom Quiz** walks through length/difficulty, categories and ordering, rules, then review. Keep settings editable in the lobby. Never silently change unavailable selections. Offer a feasible setup if the development bank cannot supply Classic.
3. **Join a Quiz** accepts a six-digit code, QR destination or invitation. An entrant is one individual or a team sharing one device; the room supports 1–20 including a competing host. A separate read-only display is optional. Nothing essential depends on a TV, sound, installation or everyone finishing at once.
4. Present questions together. Let teams confer and revise. Lock answers before revealing them, resolve disputed marks and show standings. Finish with a tie-break if needed and celebrate the winner. No speed bonus, elimination or quickfire mode.
5. Offer a rematch, a fresh configuration in the same room, or End Night. Keep the results of each game distinct. See [game rules](GAMEPLAY.md) and [delivery phases](ROADMAP.md) for scope.

## Results and privacy

- A device retains its last 20 games with manual deletion. Private review includes the original prompt and image, that team's submission and outcome, correct answer, explanation and percentage correct. Do not include other submissions. A device is not a verified individual; explain shared-device visibility before saving history.
- The unlisted 30-day results page is a separate summary: podium, standings, round performance, awards, joker usage, date and duration. Anyone with the link can view it. No prompts, answer text, private review links, cookies or room credentials. Offer native sharing and downloadable branded winner, leaderboard and personal performance cards. No PDF.
- After MVP, derive statistics locally from retained games: plays, wins, win rate, accuracy, strongest/weakest categories, high scores, perfect rounds, trends and awards. Label the sample window and team context; never claim all-time personal identity. Separate the host's question avoidance history from the review list.

## Evidence of readiness

Time Quick Start with a fresh and returning host. Finish a phones-only game and a shared-screen game; check score agreement on all devices after a reconnection. Inspect the playing host's network responses for spoilers. Test a full 20-team session on isolated infrastructure within budget. Do not call launch ready without the checks in [TESTING](TESTING.md).

## Boundaries

Friends and family first. £0 total, including previews and tests. No public hosting by default, paid tiers, subscriptions, native apps, chat, uploads, multi-device team collaboration, live AI or commercial launch now. No AI-generated imagery. Future custom creation precedes AI question generation. Branding remains provisional. Unsettled trade-offs are listed in [PROGRESS](PROGRESS.md), not implicit requirements.
