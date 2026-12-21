# Synchronisation contract

Neon is authoritative. Ably is a notification path, not storage. Commands use authenticated HTTPS. Each client bootstraps from a private snapshot with server time, role, capabilities, room revision, game ID, phase, deadlines and a permitted payload. Clients never subscribe to another team's private state.

## State machine

| From | Trigger and guard | To |
|---|---|---|
| Setup | Authorised host creates feasible quiz | Lobby |
| Lobby | Host starts with 1–20 entrants; snapshot settings | Round intro |
| Intro | Joker decisions, host presents first question or sheet | Answering |
| Answering | Advance visible index without hiding earlier items | Answering |
| Answering | Host starts, extends or cancels optional 30s countdown | Countdown or answering |
| Answering / countdown | Confirm closure or reach deadline | Finalising |
| Finalising | Three server seconds elapsed, lock submissions once | Locked |
| Locked | Host reveals one or all; resolve relevant flags | Reveal / marking |
| Reveal / marking | Every item resolved | Round results |
| Round results | More rounds, break, early finish or normal end | Intro / break / tie decision / ceremony |
| Tie decision | Shared win or closest estimate; repeat among remaining ties | Ceremony or next tie-break |
| Ceremony | Play again, configure another game, or end night | Lobby or closed |

Pause is an overlay: store the previous phase and remaining resumable timer duration. On resume establish new server deadlines. Do not reopen frozen answers. Handle overdue transitions idempotently on the next request or scheduled check; never rely on a long-running function or a background browser tab. Countdown is editable time; finalising is not. Clients freeze on closure, flush outstanding drafts and display “Finalising answers…”. Reject writes at or beyond the server cutoff. Under polling, use the original server deadline, not notification arrival. The server cannot prove when an offline edit was typed; see [open decisions](PROGRESS.md).

## Message catalogue (proposed)

M06 publishes two room-channel events: `changed` with the new revision only, and transient `reaction` with team ID and emoji. Every client then fetches its own view. Views refresh every 20 seconds as a presence heartbeat, every 3–5 seconds while realtime is down and every 15 seconds in hidden tabs. A team counts as disconnected after 45 seconds without a heartbeat.

M07 adds `progress` (answered-count changes, acted on by the host only). Devices coalesce notifications into one refresh per 750 ms and wake at each server deadline (countdown end, lock). Timed transitions are settled by the next request, never by a background job.

Use game-scoped event IDs and monotonic revisions per stream. Only send changes a recipient is permitted to know. Prefer invalidation plus a scoped fetch for private changes. Avoid per-keystroke fan-out.

| Stream | Example notifications | Data boundary |
|---|---|---|
| Room | roster.changed, phase.changed, item.presented, round.closing, result.ready | Approved identities, current phase, visible position, deadlines; no answer key or joker choices |
| Team | answer.saved, transfer.completed, vote.requested | Own revisions and eligible actions only; acknowledge saves over HTTPS when possible |
| Host | admission.requested, progress.changed, review.pending | Counts, readiness and permitted controls; fetch anonymous review separately |
| Display | presentation.changed, standings.ready | Only shared presentation, never a host snapshot |
| Ephemeral | reaction.sent, presence.changed | Short-lived, rate-limited, not evidence of authority or durable activity |

## Failure behaviour

- Duplicate or older notifications are ignored. On a gap, reconnect, page resume or new game, fetch a fresh authorised snapshot. A stale previous-game command cannot modify a rematch. Refresh occasionally or on missed expected transitions to recover from a lost final notification.
- Save discrete selections immediately; debounce text/numbers 500 ms. Flush before navigation and finishing. Show Saving, Saved or Offline using actual acknowledgements. Retry pending drafts with the same command ID only while eligible; discard stale generations. Report rejected saves, never imply an unsaved draft scored.
- Retry subscription on transient interruption. Fall back to jittered 3–5 second polling on sustained failure, slow hidden tabs, use revision checks and stop polling after resync. Warn the host if several teams are affected. Budget for the extra server requests. No pretend success when Neon is unavailable.
- Detect host loss independently of a single Ably outage, using authenticated activity and a bounded lease. Pause progression after confirmed loss, allow 60 seconds for return, then open a majority-approved transfer. A returning former host must refresh rights. A disconnected player does not block closure. See [game rules](GAMEPLAY.md).
