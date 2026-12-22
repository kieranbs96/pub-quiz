# Infrastructure and operating limits

**Budget: £0, including overages.** This is a plan, not a deployment. No accounts, billing settings or available balances have been verified. Public provider documentation checked 21 December 2026 (Q63–68, Q71, Q73–77). Recheck the linked terms and the actual account before enabling any service. A free allowance on a paid plan is not a free tier.

Use only free plans with no payable spillover. No paid trials, upgrades, automatic top-ups, paid add-ons or paid domains. If a hard stop cannot be confirmed, leave that integration off; if essential, block deployment and report the constraint. Alerts alone cannot enforce £0. Revisit provider eligibility before any commercial activity.

## Environments and delivery (Q73)

| Environment | Runtime and data | Isolation requirements |
| --- | --- | --- |
| Development | Local Next.js server; Neon development branch | Seed test quizzes, synthetic guests, non-production Ably credentials and media only. |
| Preview | Vercel preview for each trusted pull request; isolated Neon preview branch | Test with phones and a shared display. Separate room/channel namespace per preview, no production secrets, sessions or data. Reclaim branches when finished. |
| Production | Vercel deployment from `main`; explicitly selected Neon production branch | Production-only Ably app/key, private Blob store, host passcode and session secrets. No test guests or fixtures. |

- [Vercel Git restrictions](https://vercel.com/docs/git#deploying-private-git-repositories): Hobby requires the commit author to own the Hobby team for a private GitHub repository. Private GitHub **organisation** repositories are ineligible. Confirm personal ownership and linked identities before connecting; do not make the repository public to bypass the restriction.
- [Neon integration options](https://neon.com/docs/guides/vercel): verify billing ownership before connecting. The [Neon-managed integration](https://neon.com/docs/guides/neon-managed-vercel-integration) creates previews from the **default branch**, regardless of the production selection. Keep that parent sanitised and select a separate live branch if using this path. Confirm branch cleanup; a closed PR need not delete the Git branch. Cap simultaneous previews, reserving capacity for gameplay. If isolation or capacity fails, skip the preview, never point it at production.
- Validate environment-specific values with Zod before serving traffic. Keep database credentials, signing secrets, host passcodes, Blob tokens and Ably keys server-side. Only supply scoped, short-lived Ably tokens to clients. Fail closed on missing credentials. Untrusted changes must not run with deployment secrets.
- Run [quality gates](TESTING.md) in GitHub Actions. Test Drizzle migrations and content validation on disposable data first. Apply reviewed migrations once per target through a controlled release step, not per request or in concurrent builds. Verify the target, migration outcome and app compatibility before promotion; halt on failure. Automatic deployments are a future workflow, not permission for agents to commit or push.

## Provider checks and failure modes (Q75)

**Provisioned for development (21 December 2026):** Ably app `pub-quiz-development`, Free package as reported by the owner (no card). Both keys were checked against Ably's token endpoint without printing them; the dashboard plan was not inspected by an agent. The account is MAU-billed, so device connections must carry a client ID (Q85).

These are selected limits, not a capacity guarantee. Account-wide usage includes other apps, environments and tests where applicable. Check each meter separately; do not assume all windows reset together.

| Service and primary evidence | Free-plan constraints | Operational consequence |
| --- | --- | --- |
| [Next.js on Vercel](https://vercel.com/docs/frameworks/full-stack/nextjs), [Hobby allowances](https://vercel.com/docs/plans/hobby), [terms §4](https://vercel.com/legal/terms) | Personal or non-commercial use only. Monthly allowances include 1M function invocations, 4 active CPU hours, 360 GB-hours provisioned memory, 1M CDN requests, 100 GB fast transfer and 10 GB fast origin transfer. | Hosting may pause; most exhausted features can be unavailable for 30 days. Serve short requests, not a permanent game loop. Budget fallback polling and media serving as well as normal writes. |
| [Private Blob](https://vercel.com/docs/vercel-blob/private-storage), [Hobby limits](https://vercel.com/docs/vercel-blob/usage-and-pricing) | 1 GB storage per month, 10,000 simple and 2,000 advanced operations, 10 GB Blob transfer. CDN allowances shared with other services. Hobby excess means 30 days without Blob access, not overage charges. | Separate production and non-production stores. Authorise each private image against reveal state. Optimise before upload. If unavailable, warn before starting image-dependent rounds; offer an explicit alternative rather than silently changing questions. |
| [Neon Free](https://neon.com/docs/introduction/plans), [compute limits](https://neon.com/docs/manage/computes#concurrently-active-compute-limit) | Per project: 10 branches, 100 CU-hours/month, 5 GB public transfer/month, 1 GB storage; 20 GB storage total per account. Scales to zero after five idle minutes. No Free spending notifications. | Compute or transfer exhaustion can suspend access until reset; storage pressure can block writes. Branch count does not guarantee concurrent computes; confirm actual active endpoint limits. Avoid idle polling and clean up before space runs out. |
| [Ably Free](https://ably.com/docs/platform/pricing/free), [limits](https://ably.com/docs/platform/pricing/limits), [user counting](https://ably.com/docs/platform/pricing) | Hobby use, no card required. 500 monthly active users, 500 concurrent connections and 500 concurrent channels. Messages: 500/s, 250,000/hour, 6M/month across account. Above the monthly message allowance: 1,600/hour until next month. Other excesses can restrict connections and rates. | Assign each anonymous user a random, stable, server-issued client ID, not a new identity on every socket reconnect. Count displays, test clients and distinct Ably apps. Check for legacy plan differences. Broadcast only relevant, compact updates. |
| [Web Analytics](https://vercel.com/docs/analytics/limits-and-pricing), [Speed Insights](https://vercel.com/docs/speed-insights/limits-and-pricing) | Hobby: 50,000 analytics events/month; collection pauses for seven days after a three-day grace period if exceeded. Speed Insights: 10,000 events over the last 30 days shared across the team; pauses at limit. | Optional. Do not enable paid Plus features. Loss of telemetry must never block a quiz. |
| [Sentry Developer](https://sentry.io/pricing/) | One user, 5,000 included errors per month; no additional volume on Developer. | Use only free error monitoring with scrubbing. Disable replay and unnecessary telemetry. Do not depend on complete event delivery. |
| [GitHub Actions billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions), [budget controls](https://docs.github.com/en/billing/how-tos/set-up-budgets) | GitHub Free private repositories: $12 equivalent included monthly compute usage (about 2,000 standard Linux minutes at $0.006/min if otherwise unused), 500 MB artifact storage, 10 GB cache per repository. Included compute may be shared. | Without a valid payment method, usage is blocked at quota. Otherwise confirm enforceable zero paid usage for **all** applicable meters, not just notification budgets. If uncertain keep Actions off and run checks locally. Use standard Linux, cancel superseded jobs and expire test artifacts promptly. |

## Usage and admission policy (Q71, Q76–77)

Require the shared host passcode for new hosts; rate-limit hosting, joining and retries. Allow existing authorised teams to recover ahead of admitting new rooms. Evaluate each relevant resource against its own allowance and reset window. These are **application targets**, not promises of provider APIs or live alerts. Where meters are delayed or unavailable, check dashboards manually before sessions and conservatively estimate headroom. Treat unknown capacity as unknown, not zero usage.

| Usage | Planned response |
| --- | --- |
| Below 70% | Normal operation. |
| 70% to below 85% | Notify the administrator where supported; review burn rate and remaining capacity. |
| 85% to 95% | Reduce optional work consuming that resource first: analytics, reactions, results image generation, non-essential builds. |
| Above 95% but below limit | Restrict new rooms if essential capacity is threatened. Reserve headroom for current answers, scoring and reconnection. |
| At limit or service refusal | Disable affected functionality and explain availability and recovery. A telemetry limit alone must not close gameplay. Never buy extra capacity. |

**Estimate before testing:** With 20 teams including the playing host and one display, a small room-wide Ably publish to 21 subscribers costs at least 22 [message units](https://ably.com/docs/platform/pricing/message-counting) including ingress. A 21-client HTTP fallback polling once every 3–5 seconds for one hour would generate 15,120–25,200 requests before saves or retries. These are examples, not safe concurrency limits.

- If Ably alone fails, reconnect first, then use the [polling fallback](REALTIME.md) while application and database capacity allow. Slow background tabs, stop redundant polling on recovery and reconcile authoritative state. Polling shifts load to Vercel and Neon.
- If authoritative storage fails, do not acknowledge unsaved answers, finalise scores or reveal a round prematurely. Show degraded status if reachable; preserve local drafts and retry only while server rules still permit. A complete hosting outage may also prevent rendering the notice. No uninterrupted-play guarantee.
- Enforce 24-hour inactivity expiry, 24-hour code cooldown after closure and 30-day shared-result expiry on access, not only via cleanup. Reclaim expired data in bounded, repeatable batches. [Hobby schedules](https://vercel.com/docs/schedules/limits) have jitter and run limits; do not use them for round deadlines.

## M12 quota review

Measured on 22 December 2026 against a local production build (see [release readiness](RELEASE.md)); provider dashboards were not inspected by an agent.

| Resource | Measured or derived use | Free allowance | Headroom |
| --- | --- | --- | --- |
| Vercel function invocations | Worst case, every phone polling: about 1,400 requests a minute for a 20-team room during play; with Ably live, heartbeats fall to about 3 a minute per device plus coalesced refreshes. A two-hour 20-team night is roughly 10,000–30,000 requests with Ably working, up to about 170,000 if every phone polls throughout. | 1M a month | Several nights a month even in the worst case; polling-heavy nights consume it fastest. |
| Neon compute | Active only while requests arrive; scales to zero after five idle minutes. A two-hour night keeps one small compute awake for about two hours. | 100 CU-hours a month | Dozens of nights at the minimum compute size. |
| Ably messages | About 205 change notifications per 10-question round in a 20-team room, roughly 4,300 messages including every subscriber; about 25,000–45,000 for a five-round night. | 6M a month; 500 concurrent connections | Over 100 such nights a month. |
| Ably monthly active users | One client ID per guest session (HMAC of the session), so each device counts once a day at most. | 500 a month | About 20 full nights of new devices a month. |

Polling is the main cost driver: keep Ably healthy, and watch Vercel and Neon usage if a night falls back to polling for long periods.

## Privacy and pre-deployment checks (Q74)

Use Web Analytics for traffic and Speed Insights for performance. Record aggregate quiz starts/completions, team counts, duration, categories, accuracy by difficulty, disputes and connectivity outcomes in Neon. Keep team names, submissions, credentials, room codes, invite and results tokens out of analytics, error context, breadcrumbs and URLs sent to third parties. Suppress sensitive routes if redaction cannot be verified. No session recording or advertising trackers.

Before enabling a deployment, inspect each plan, account owner, existing usage, reset date, enforced stop and current limits. Confirm preview isolation, check telemetry payloads and simulate threshold transitions, provider failures and recovery without exhausting real quotas. Record any unverified controls or blocked deployments in [progress](PROGRESS.md); do not store billing details or secrets there.
