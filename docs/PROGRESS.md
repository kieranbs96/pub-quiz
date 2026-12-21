# Progress and decisions needed

**M02: interactive design preview ready. Database isolation still pending before write tests.** No gameplay, schema migrations, content import or Vercel deployment. No agent commits or pushes, ever.

**Next action:** review `/design` before M03 home and joining UI. Confirm an isolated branch before database-backed work. If clarification is needed, ask one question at a time with a recommendation. Items below are unresolved or proposed, not additional agreed scope.

## Review queue

| Before | Decision or check | Recommendation for discussion |
|---|---|---|
| M01 | Can the actual accounts and repository use the intended services for £0? | Verify ownership, hard stops, private repo eligibility and preview isolation against [provider evidence](INFRASTRUCTURE.md). Leave optional services off when uncertain. Never link a live dataset to preview. |
| M02 | How should an image-identification question work when a team cannot see the image? | Offer an equivalent non-visual variant or an explicit picture-free configuration; do not hide the answer in alt text. |
| M05 | The 100-item development target cannot supply 150 unique questions, nor guarantee every category mix. | Curate one complete Classic path with spare tie-breakers first. Show real availability. Decide mix rounding, grouping and replacement policy in [question rules](QUESTIONS.md). |
| M06 | What happens if the host never reconnects before Phase 2 migration exists? | Define a safe paused-state exit. Set late admission, election quorum, deadlock and former-host rights before enabling migration. |
| M07 | Polling can take 5 seconds but the grace period is only 3. Pending versus newly typed offline edits cannot be proven by browser timestamps. | Keep the authoritative cutoff; prefer advance countdowns when degraded. Confirm immediate close handling, readiness after edits and pause behaviour during finalisation. |
| M08 | Who rules on a solo playing host's disputed answer? What if votes tie or nobody responds? | Consider automatic marking only for solo play. Agree quorum, tie and abstention rules before coding; prevent overrides bypassing the host ballot. |
| M08 | Double points on unequal rounds favour longer rounds. Skips, voids, late entrants and an abandoned first round complicate fairness. | Keep the agreed raw double points unless changed. Resolve edge cases in [gameplay](GAMEPLAY.md), including what counts as an unused joker. |
| M10 | What if estimates repeatedly tie, questions run out or a tied team disconnects? | Offer the already supported shared victory and define how shared wins count. |
| Phase 3 | How can private reviews outlive the room without exposing licensed media or retaining excessive device data? | Decide local retention, clear-history controls, safe image handling, quota failures and report expiry. Avoid implying that a device is a person. |

## Delivery status

### M01 — 21 December 2026

- Installed Neon CLI 9.22.3. Confirmed organisation plan `free`. The expired login refreshed during init. Resolved pnpm's blocked esbuild postinstall by explicitly disabling it and using bundled binaries. Retried init successfully. `neon deploy` reported no production changes and pulled the ignored local environment. The CLI also installed agent integrations; the newly generated account-wide MCP key was revoked. App access uses only the pooled server URL.
- Red: `pnpm test` failed on the missing probe module. Green: eight Vitest tests including fail-closed endpoint pinning; 100% lines and 94.44% branches for `src/**/*.ts` and `app/api/**/*.ts`. `pnpm check` passed. `npm run build` passed on Next.js 16.5.3. Production-mode server on loopback returned HTTP 200 with `postgres: ok` from a real read-only query; all three Playwright tests passed including unauthorised access denial. See [reproduction steps](../README.md).
- Outstanding: GitHub CLI was unauthenticated; private deployment eligibility, other provider quotas, disposable database branch and CI have not been verified. Do not run write tests on production. The current one-shot check uses Neon HTTP per the [Next.js integration guide](https://neon.com/docs/guides/nextjs); reassess the Neon skill's pooled `pg` recommendation for Vercel Fluid compute and transaction workloads before deployment.

### M02 — 21 December 2026

- Added local fonts, theme and interaction tokens, shadcn Base UI button, device preferences and a sample player/TV comparison at `/design`. No real questions, private answers, live rooms or database writes.
- Red: missing settings parser; browser tests caught transition contrast and duplicate hidden answers. Removed the background transition and unmounted the inactive form. `pnpm check`, `npm run build` and `pnpm test:coverage` passed (14 tests, 100% lines and 96.66% branches on configured TS modules, not TSX).
- `pnpm test:e2e` against local production build: eight passed; opted out of the live Neon probe. Chromium checks include axe scans, keyboard, saved preferences, forced colours, denied storage, 200% root text at 320/768/1440px and a 1920px TV preview. Reviewed desktop and mobile screenshots. Physical TV, assistive technology and cross-browser review remain outstanding. No WCAG certification implied. Picture-equivalence policy is still open before implementing picture questions.

[M03–M12](IMPLEMENTATION.md) not started. Enhanced play, launch and future expansion are deferred per the [roadmap](ROADMAP.md).

For each future milestone add dated evidence: scope, checks and outcomes, known blockers, decisions changed and next action. Record omissions explicitly; never equate a documentation check with a passing application test.
