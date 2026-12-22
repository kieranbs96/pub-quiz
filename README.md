# Pub Quiz

A traditional pub quiz for friends and family. Host from a phone, play along without seeing answers early, and put the questions on a TV if one is handy. One phone per team, no player accounts.

**M04 guest access.** Pub Quiz is a working title. At `/`, enter a six-digit room code to start a guest session or open Host a Quiz to unlock hosting on this device. The code check validates format only, not room existence. Quiz creation and live rooms are not available yet. Try a static sample question and the TV layout at `/design`. The operating budget is £0. The owner alone commits and pushes.

## Run locally

Use pnpm 12.29.0 with a supported Node.js version (tested on 26.7.0). Run `pnpm install --frozen-lockfile`, then `pnpm dev`. For a production build run `npm run build` and `pnpm start`. The homepage does not query Neon.

For content drafting, copy the [ChatGPT prompt](docs/QUESTION-PROMPT.md) into a browsing-enabled chat. Review its sources before accepting drafts. Place JSON batches in `content/drafts/` and run `pnpm questions:validate` and `pnpm questions:stats`. These are read-only structural checks. Database import is still pending.

## Guest access (development only)

Run `pnpm dev` and use `http://localhost:3000`. For any different port or hostname set `APP_ORIGIN` to the exact origin without a trailing slash. Use HTTPS except on loopback. The server requires a random `HOST_PASSCODE` (12–128 characters) in ignored `.env.local`; this checkout has one generated locally. Keep it out of source and chat. Restart after changing it. Hosts enter it once for a 24-hour session. Forget this device revokes that session. Guest entry requires no passcode.

## Rooms and live updates (development only)

A host prepares a quiz in `/setup` and opens a lobby. Teams join at `/join` by code, QR code or invitation link, and the TV joins as a display. Rooms need three more server-only values in `.env.local`:

| Variable | Purpose |
| --- | --- |
| `ROOM_INVITE_SECRET` | Signs invitation links (at least 32 characters). This checkout has one generated locally; changing it invalidates every open link. |
| `ABLY_SUBSCRIBE_ONLY_KEY` | Signs 15-minute, subscribe-only browser tokens for one room channel. |
| `ABLY_ROOT_KEY` | Publishes change notifications from the server. Replace it with a publish-only key before any shared deployment. |

Both Ably keys belong to the free `pub-quiz-development` app. The account is billed by monthly active users, so the app uses `@ably/pubsub-server` on the server and `@ably/pubsub-device` in browsers; the classic `ably` package is refused. Without Ably keys, lobbies still work by polling every 3–5 seconds.

`pnpm load` simulates a 20-team room against a running local production server on development; see [release readiness](docs/RELEASE.md). `pnpm test:integration` runs the room store against real Postgres on the development branch, including racing joins and code reuse. It also runs games and marking: guarded saves, the lock, host-loss pauses, late admission, review groups, host ballots, voids, jokers and early finishes. It creates and deletes synthetic sessions and rooms. Add `--coverage` to measure the store.

The access API and Drizzle migrations are pinned to this project's `development` branch, not production. Use `neon link -y --project-id still-hat-88605052 --branch development --no-config` to reconnect after checking the intended project. Check both endpoint identities before any writes. `pnpm db:generate` creates migration files for review; `pnpm db:migrate:dev` applies reviewed migrations on the direct endpoint. The running application uses the pooled endpoint. Do not run migrations in the app build.

## Verify Postgres

Use an isolated Neon branch for normal development. The initial owner-requested smoke check used **production**, not a disposable test database. Check the branch before pulling credentials. Keep the pooled `DATABASE_URL` in ignored `.env.local` on the server. Never use client-prefixed variables. No migrations or seed commands are needed for this check.

Run `pnpm check`, `pnpm test:coverage`, `pnpm exec playwright install chromium --only-shell` and `npm run build`. In Git Bash, from this directory:

```bash
# Enter the isolated branch's pooled hostname from Neon, not a connection string.
read -r -p 'Approved Neon pooled hostname: ' DATABASE_PROBE_HOST
export DATABASE_PROBE_HOST
export DATABASE_PROBE_TOKEN=$(node -p 'crypto.randomUUID()')
# Only on the isolated development branch: test with a disposable passcode.
export TEST_DEVELOPMENT_ACCESS=1 APP_ORIGIN=http://127.0.0.1:3179
export HOST_PASSCODE=$(node -p 'crypto.randomUUID()')
node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3179 &
server=$!
# Wait for Ready, then:
pnpm test:e2e
kill "$server"
unset DATABASE_PROBE_TOKEN DATABASE_PROBE_HOST TEST_DEVELOPMENT_ACCESS APP_ORIGIN HOST_PASSCODE
```

The opt-in POST probe performs only `SELECT 1` through Drizzle and Neon's HTTP driver. Leave the temporary token unset on deployments: missing or invalid authorisation returns 404 without querying. Without a test token Playwright skips the live check; a skipped check is not evidence of connectivity.

Start with the [product brief](docs/PRD.md), then review [open decisions and project status](docs/PROGRESS.md). The [decision register](docs/DECISIONS.md) records Q1–Q83, including later overrides.

| For | Read |
|---|---|
| Playing and hosting | [Rules and lifecycle](docs/GAMEPLAY.md) · [Question bank](docs/QUESTIONS.md) |
| Screen design | [Visual system, motion and accessibility](docs/DESIGN.md) |
| Engineering | [Architecture](docs/ARCHITECTURE.md) · [Data model](docs/DATABASE.md) · [Real-time contract](docs/REALTIME.md) |
| Operating safely | [Guest permissions](docs/SECURITY.md) · [Free-tier limits and sources](docs/INFRASTRUCTURE.md) |
| Delivery | [Four phases](docs/ROADMAP.md) · [Twelve milestones](docs/IMPLEMENTATION.md) · [Test plan](docs/TESTING.md) |
| Future coding sessions | [Agent instructions](AGENTS.md) |
