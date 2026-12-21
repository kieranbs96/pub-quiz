# Working in Pub Quiz

**Never commit or push on the user's behalf.** Leave changes unstaged for the owner. Preserve unrelated work. 

M01 foundation exists. The initial Neon link targets production: never use it for fixtures, migrations or destructive testing. Use an isolated branch for development. Wait for explicit instructions before provisioning additional services or deploying. Budget is strictly £0; block any step without a confirmed no-charge path.

- Start resumed work at [progress](docs/PROGRESS.md) and the applicable [milestone](docs/IMPLEMENTATION.md). Check [decisions](docs/DECISIONS.md) for agreed scope; a proposed implementation is not a new product decision. Ask unresolved questions individually with a recommendation.
- For play or scoring, read [gameplay](docs/GAMEPLAY.md) and [questions](docs/QUESTIONS.md). For UI, use [design](docs/DESIGN.md). Use British English. Do not generate AI images.
- Before state or data changes, read [architecture](docs/ARCHITECTURE.md), [schema](docs/DATABASE.md), [synchronisation](docs/REALTIME.md) and [security](docs/SECURITY.md). For hosting or CI, check [free-tier gates](docs/INFRASTRUCTURE.md). Verify installed Next.js documentation once available.
- For implementation, write a failing test first. Run the relevant [checks](docs/TESTING.md), review the diff and record measured results and blockers in progress. Do not claim unrun tests, unverified quotas or completed milestones. Update the relevant specification when a decision changes.
