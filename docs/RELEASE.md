# Release readiness and rollback

Phase 1 is built and verified on the isolated Neon `development` branch only (M01–M12). **Nothing is deployed.** No agent may deploy, provision a service, migrate production or commit without the owner's explicit instruction ([agent rules](../AGENTS.md)). Budget remains £0 (Q75).

## Gates before any hosted test

All must be true and recorded in [progress](PROGRESS.md):

1. **Content (Q84).** At least 100 human-approved questions moved to `content/questions/` with `status: verified` and a real `lastVerifiedAt`, including enough unused numerical questions for tie-breaks (Q96). Fix the Menai, Lake District and Baikal explanations and change the Ottawa example on `/design`. Seed with `pnpm questions:seed` and confirm Quick Start works.
2. **Pictures (Q90).** Either approve image storage and the non-visual alternative, or keep picture rounds unavailable and say so in setup.
3. **Accounts and budget (Q75, [infrastructure](INFRASTRUCTURE.md)).** The owner confirms the Vercel Hobby, Neon Free and Ably Free plans on the actual accounts, with hard stops and no payment method that could incur overage. Private repository eligibility is checked for Vercel Hobby.
4. **Secrets.** Production gets its own Ably app with a **publish-only** server key (not the root key) and a subscribe-only key, a fresh `ROOM_INVITE_SECRET` and `HOST_PASSCODE`, and a production Neon branch. Nothing from `.env.local` is reused. `src/access/development.ts` currently refuses every non-development endpoint; replacing that allow-list with an environment-validated production configuration is a reviewed code change, not a configuration tweak.
5. **Manual checks.** Real phones (iOS Safari, Android Chrome), a real TV browser or casting, a screen reader on phone and desktop, keyboard-only hosting, and a QR scan from across a room.
6. **Rate limits.** The app-wide budgets in `src/access/store.ts` (for example 12 host unlocks a minute) suit a private beta; review them against expected use.

## Deployment outline (only with explicit permission)

1. Create the production Neon branch from a schema-only parent; never copy development data.
2. Apply migrations `0000`–`0007` once with `drizzle-kit migrate` against the direct production endpoint, after a dry run on a disposable branch created from the same parent. Record the outcome.
3. Configure Vercel environment variables (server-only) and deploy a preview first, pointing at an isolated preview branch, never production.
4. Smoke test: homepage, host unlock, open a lobby, one phone joins, one round with a reveal, a finale, close the room. Check Ably and Neon dashboards for usage.
5. Promote only after the smoke test passes and usage looks as expected.

## Rollback

- **Code:** redeploy the previous Vercel deployment (instant rollback). Every migration so far only adds tables, columns or constraints, so the previous build can run against the newer schema. Keep it that way: no destructive migration without an expand-and-contract plan.
- **Data:** never roll back by deleting live game records. Use Neon's point-in-time restore into a **new** branch, verify it, then repoint the app. Rehearse this on a disposable branch before the first hosted test and record the result.
- **Realtime:** if Ably is unavailable or over quota, the app already falls back to polling every 3–5 seconds; no action is needed beyond watching Neon and Vercel usage.
- **Stopping a night safely:** the host can end the quiz early or close the room; answers already locked stay scored.

## Measured at M12 (22 December 2026, local production build, development branch)

- Synthetic room (19 teams plus host, 10 questions, three edits per answer, every team polling every 3–5 seconds): 758 requests in 32 seconds, no failures or rate-limit refusals. Answer saves p50 56 ms, p95 157 ms. Views p50 77 ms, p95 246 ms. Joins p95 2.1 s (serialised per room by design). 205 change notifications, about 4,300 Ably messages for the round including all subscribers. Reproduce with `pnpm load` against a running local server.
- Homepage to a live lobby by automated clicks: about 1.0–1.2 seconds (three runs). Human reading and passcode entry are extra. Quick Start with verified questions could not be timed (none exist yet).
