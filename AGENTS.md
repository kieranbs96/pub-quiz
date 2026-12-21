# Working in Pub Quiz

**Never commit or push on the user's behalf.** Leave changes unstaged for the owner. Preserve unrelated work. 

Local Neon is now linked to the schema-only `development` branch. Verify the branch and endpoint before database work; never use `production` for fixtures, migrations or destructive testing. Keep `.env.local` and `.neon` private. Wait for explicit instructions before provisioning additional services or deploying. Budget is strictly £0; block any step without a confirmed no-charge path.

- Start resumed work at [progress](docs/PROGRESS.md) and the applicable [milestone](docs/IMPLEMENTATION.md). Check [decisions](docs/DECISIONS.md) for agreed scope; a proposed implementation is not a new product decision. Ask unresolved questions individually with a recommendation.
- For play or scoring, read [gameplay](docs/GAMEPLAY.md) and [questions](docs/QUESTIONS.md). For UI, use [design](docs/DESIGN.md). Use British English. Do not generate AI images.
- Before state or data changes, read [architecture](docs/ARCHITECTURE.md), [schema](docs/DATABASE.md), [synchronisation](docs/REALTIME.md) and [security](docs/SECURITY.md). For hosting or CI, check [free-tier gates](docs/INFRASTRUCTURE.md). Verify installed Next.js documentation once available.
- For implementation, write a failing test first. Run the relevant [checks](docs/TESTING.md), review the diff and record measured results and blockers in progress. Do not claim unrun tests, unverified quotas or completed milestones. Update the relevant specification when a decision changes.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
