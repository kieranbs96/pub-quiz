# Phase 1 implementation plan

**M01–M12 complete for development (22 December 2026).** Nothing is deployed; see [release readiness](RELEASE.md) for the gates before any hosted test. M01–M12 are ordered milestones, not commands to execute. Each row is a vertical slice after foundations. Dependencies are minimum prerequisites. Resolve relevant [open decisions](PROGRESS.md) first. Use failing tests, minimal implementation, refactor, review and [verification](TESTING.md) for each slice. The owner handles Git publication.

| ID | Depends on | Work | Acceptance evidence |
|---|---|---|---|
| M01 Foundations | Explicit implementation approval | Verify free plans and private repo eligibility. Set up independent pnpm, strict Next.js/TS, lint, formatting, Knip, tests, environment validation and isolated data. | Clean install, checks, fixture test and production build. Missing secrets fail safely; no production access in tests. |
| M02 Design system | M01 | Establish typography, tokens, light/dark surfaces, controls, focus, motion preferences and TV scale. Review key layouts before building flows. | Contrast checks, keyboard traversal, zoom and reduced-motion examples on phone and TV. |
| M03 Home | M02 | Build responsive Host a Quiz and Join a Quiz entry paths, accessible code input and error recovery. | Browser tests cover six digits including leading zero, pasted spaces, invalid entries and small screens. |
| M04 Guest access | M01, M03 | Migrate sessions and grants. Protect creation with a passcode, expiry, revocation and rate limits. | Integration tests show remembered access, denied unauthorised creation, secure cookies and guest joining without passcode. |
| M05 Configuration | M04 | Validate, seed and audit drafts (100 verified items deferred to pre-release under Q84). Implement presets, locks, formats, role-safe preview and shortages. | Repeated seed is stable. A supported Quick Start works; an impossible mix offers alternatives. Inspect competing host payload for spoilers. |
| M06 Lobby | M04–05 | Reserve room, invite via QR/link/code, manage unique teams, readiness, reactions, admissions and display credentials. | Two phones see changes; racing joins never exceed 20; a recycled code cannot revive an expired invitation. |
| M07 Play | M06 | Present and revisit eligible items. Persist private drafts, countdowns, closure and finalisation. | Simulate delay and retry across all five types; no future prompts, no cross-team reads, no post-cutoff writes. |
| M08 Marking | M07 | Add joker choices, preview guards, automatic marks, anonymous review, host ballot and score recalculation. | Run a disputed round end to end. Check voids, repeated commands, early stop, solo and two-team cases against approved rules. |
| M09 Display | M06–08 | Connect an independent read-only screen. Follow presentation, reveals and standings without private controls. | Run with and without TV. Deny writes by direct request; inspect audience traffic before and after reveal. |
| M10 Finish | M08–09 | Implement standings cadence, ties, shared wins and skippable ceremony. | Repeated equidistant estimates exclude eliminated teams. Same totals on all screens; reduced motion loses no information. |
| M11 Recovery | M07–10 | Reconcile after refresh, duplicate delivery, temporary host loss, offline drafts and Ably fallback. | Fault injection proves no duplicate points or stale overwrites; host can return; polling stops after resync. Migration to a different host is Phase 2. |
| M12 Verification | M01–11 | Run full quality gates, synthetic load, permissions, usability, accessibility and quota review. Prepare isolated deployment only with explicit permission. | Record measured setup time, coverage, private preview smoke test when authorised, outstanding risks and rollback procedure. No release with unresolved safety or cost blockers. |

## Handoff

For each milestone record the scope, reproducible checks, result, remaining failures and next safe action in [PROGRESS](PROGRESS.md). A failing or unavailable required check means blocked, not done. Deployment and migration approval are separate from code readiness. Before a release, identify a compatible previous build and test database recovery on disposable data; never roll back by deleting live game records.
