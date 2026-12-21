# Guest access and privacy

## Capabilities

| Principal | Permitted | Forbidden |
|---|---|---|
| Visitor | Request entry via live code or invitation; submit host passcode | Discover room lists, inherit a team or create rooms without authority |
| Approved entrant | Edit own team and eligible answers; vote when invited | Modify another team, self-award points, see future questions |
| Playing host | Control pacing, settings and admissions; adjudicate others anonymously | Preview keys, rule on own answers, see competitors' drafts |
| Dedicated quizmaster | Preview, replace and adjudicate; run controls | Compete using previewed content |
| Shared display | Read audience presentation | Write commands, receive credentials for control or access private answers |
| Results link holder | View the unexpired summary | Rejoin a room, retrieve question content or private history |

Treat every browser as untrusted. Check session, room membership, current role, device generation, game, resource ownership and phase on **each** request. A host passcode authorises creation, not administration of existing rooms. A room code is a locator, never a session token.

## Controls

- Compare the server-only passcode using established secure libraries. Rate-limit attempts, joins, reactions, commands and media access across instances. Rotate secrets and invalidate remembered creation grants when needed. Never put the shared passcode in browser storage, URLs, build output or logs.
- Issue opaque random session IDs with server-side expiry and revocation; store digests. Use Secure, HttpOnly, SameSite cookies, verify origin and protect mutations against CSRF. Reissue grants on promotion, revoke removed or replaced sessions and deny old writes immediately. Do not rely on a UI toggle for enforcement.
- Use high-entropy independent invitation and results tokens; exchange them without leaking them through referrers, telemetry or third-party assets. Expire links server-side even if a code is reused. Refuse indexing and shared caching. Keep temporary Ably tokens narrowly scoped and subscribe-only; only the server publishes trusted state.
- Validate identifiers, emoji, display names, colours, formats, lengths and payload sizes. Render user text as text, parameterise queries and reject unknown fields. Apply security headers and a restrictive content policy. Keep private values out of client bundles, hydration data, source maps, errors and public event streams.
- Serve unrevealed images only after server authorisation, with non-descriptive keys, stripped metadata and private caching policy. Check transformed image URLs too. A mirrored host screen can show private controls; recommend dedicated display mode and clearly distinguish it from OS screen mirroring.
- Redact names, raw submissions, passcodes, cookies, session IDs and invitation paths before analytics, error capture or logging. No replay recordings. Store only necessary aggregates. Local history is readable by someone using that browser, not an access-controlled account. Support local erasure. Refer to [expiry rules](DATABASE.md).

## Release checks

Exercise every role against allowed and denied actions, including direct requests after revocation. Inspect actual HTML, network responses and subscriptions before reveal. Review auth, storage, financial exposure and external integrations before release. Separate environments and use synthetic test data. No payment details, upgrades, paid overages or production provisioning as part of documentation work.
