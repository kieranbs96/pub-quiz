# Pub Quiz

A traditional pub quiz for friends and family. Host from a phone, play along without seeing answers early, and put the questions on a TV if one is handy. One phone per team, no player accounts.

**M02 design system.** Pub Quiz is a working title. Visit `/design` to try a static sample question, appearance settings and an audience layout. The preview is local to the browser, not a multiplayer session. Hosting and joining come later. The operating budget is £0. The owner alone commits and pushes.

## Run locally

Use pnpm 12.29.0 with a supported Node.js version (tested on 26.7.0). Run `pnpm install --frozen-lockfile`, then `pnpm dev`. For a production build run `npm run build` and `pnpm start`. The homepage does not query Neon.

For content drafting, copy the [ChatGPT prompt](docs/QUESTION-PROMPT.md) into a browsing-enabled chat. Review its sources before accepting drafts. The importer is scheduled for M05.

## Verify Postgres

Use an isolated Neon branch for normal development. The initial owner-requested smoke check used **production**, not a disposable test database. Check the branch before pulling credentials. Keep the pooled `DATABASE_URL` in ignored `.env.local` on the server. Never use client-prefixed variables. No migrations or seed commands are needed for this check.

Run `pnpm check`, `pnpm test:coverage`, `pnpm exec playwright install chromium --only-shell` and `npm run build`. In Git Bash, from this directory:

```bash
# Enter the isolated branch's pooled hostname from Neon, not a connection string.
read -r -p 'Approved Neon pooled hostname: ' DATABASE_PROBE_HOST
export DATABASE_PROBE_HOST
export DATABASE_PROBE_TOKEN=$(node -p 'crypto.randomUUID()')
node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3179 &
server=$!
# Wait for Ready, then:
pnpm test:e2e
kill "$server"
unset DATABASE_PROBE_TOKEN DATABASE_PROBE_HOST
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
