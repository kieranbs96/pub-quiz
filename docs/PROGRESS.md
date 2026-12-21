# Progress and decisions needed

**Current state: documentation for owner review.** The previously empty remote was cloned locally. No implementation, content bank, packages, provider configuration, migrations, application tests or deployments. No agent commits or pushes, ever.

**Next action:** review these specifications. Wait for explicit approval before M01. If clarification is needed, ask one question at a time with a recommendation. Items below are unresolved or proposed, not additional agreed scope.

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

All [M01–M12](IMPLEMENTATION.md) are **not started**. Enhanced play, launch and future expansion are deferred per the [roadmap](ROADMAP.md). Public documentation cannot verify remaining quotas, credentials, account ownership or spending controls. No live usage has been measured.

For each future milestone add dated evidence: scope, checks and outcomes, known blockers, decisions changed and next action. Record omissions explicitly; never equate a documentation check with a passing application test.
