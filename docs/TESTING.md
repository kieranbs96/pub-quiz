# Verification plan

Vitest and Playwright are installed. See [M01 results](PROGRESS.md) for actual coverage. The gameplay scenarios below are future gates, not passing results. Start each change with an observable failing test, implement the smallest passing change, refactor, then rerun. Keep fixtures deterministic with injected time and seeded selection. Use synthetic records and isolated storage, never production rooms.

## Unit — Vitest

- Generate every preset and impossible combinations. Check rounding, locks, unique stable IDs, oldest-first reuse, valid picture sets and groups of five. Confirm shortages never silently change settings.
- Test aliases, spelling boundaries, ambiguous referrals, numeric tolerance endpoints and exact years. Void, correct and rescore twice; results must not compound. Check joker reservations, automatic use, early finish, repeated ties and no speed bonus.
- Test role projections and redaction. Simulate 500 ms debounce, 30 s countdown, 3 s grace, 60 s host recovery, 24 h inactivity and cooldown, and 30-day share expiry at either side of the boundary.

## Integration — real PostgreSQL in isolation

- Import the bank twice with identical counts. Reject invalid media references and conflicting revisions. Check isolation from live game snapshots during an editorial update.
- Race the 20th and 21st admissions, two code reservations, duplicate close commands, two tabs editing, delayed writes and a transfer against an old queued command. Assert one valid outcome and no cross-room access.
- Deny unauthorised mutations and wrong-origin requests. Verify room and results token separation, anonymous votes, link expiry before cleanup, redacted reports, and safe retries after commit but before publish.
- Simulate quota exhaustion without consuming an actual allowance. Verify degraded features and admission gates, no automatic billing fallback.

## End to end — Playwright and real devices

1. Build then run against a production-mode test server. Isolate browser contexts for a competing host, two teams and a TV. Time first and repeat Quick Start. Join by code, link and real phone QR scan. Repeat without the display.
2. Edit, revisit, reserve a joker, finish, reopen and close. Confirm future prompts and answers are absent from all unauthorised payloads. Review a disputed host answer; verify final scores across clients. Exercise a dedicated preview and reject an unsafe role switch.
3. Drop Ably connectivity, verify polling and resynchronisation. Disconnect a player mid-save, reload the host and restore. In Phase 2 test replacement device and host transfer. Simulate one 20-team game locally before bounded live smoke tests.
4. Check a tied finish, rematch, room closure and recycled code. Verify results sharing excludes questions. Clear history; ensure the shared summary expires independently.
5. Cover narrow phone, tablet, desktop and TV distances. Check keyboard-only play, screen reader announcements, focus order, zoom, contrast, reduced motion, muted sound and unsupported wake lock. Automated accessibility scans supplement manual WCAG 2.2 AA review.

## Commands now available

`pnpm test:integration` runs the stores against the development branch (add `--coverage`); `pnpm load` runs the synthetic 20-team room against a running local server (development only). Results for M12 are in [release readiness](RELEASE.md) and [progress](PROGRESS.md).

## Evidence per milestone

Record exact commands, exit codes, test counts, coverage, limitations and reproduction notes in [PROGRESS](PROGRESS.md). Configured pnpm scripts: `check` (type generation, strict tsc, ESLint, Prettier check, Knip), `test:coverage` (Vitest unit tests; live probe covered separately by Playwright), `build`, `test:e2e` (Playwright after build). Require at least 80% coverage for application code; document exclusions. Run question checks separately. See [local verification](../README.md) for prerequisites. Do not mark blocked or failing work complete.
