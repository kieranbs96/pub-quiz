# Proposed architecture

No services are provisioned by this specification. Use a standalone pnpm project, aligned with Atlas, not a route in Atlas. Confirm compatible versions against installed documentation when implementation starts.

## Trust boundary

```text
Host controls  /  team answer sheet  /  dedicated display
    | HTTPS commands and role-specific snapshots      ^ invalidations
    v                                                 |
Next.js App Router on Vercel ---> Neon PostgreSQL    Ably
    |                                |                ^
    +-------- publish only after successful commit ---+
    +-------- authorised media read ---> private Vercel Blob
```

Next.js 16, React 19 and strict TypeScript (including unchecked index access and exact optional properties). Render the shell and static content on the server. Use client components for interactive controls, connectivity and local drafts. Tailwind 4, shadcn/ui with Base UI, Lucide and Motion implement the [design](DESIGN.md). Zustand stores disposable view state, never authority. Zod validates request bodies, environment, question imports and external messages.

## Responsibilities

| Boundary | Owns | Must not do |
|---|---|---|
| Quiz selection | Filter tagged revisions, honour locks and prior use, explain shortages | Send the candidate bank to a playing host |
| Game rules | Pure transitions, scoring, jokers, dispute outcomes and tie resolution against an explicit clock | Call providers or use browser time as a deadline |
| Server commands | Validate session, actor, membership, state, limits, revision and command identity | Accept client scores or arbitrary role changes |
| Persistence | Drizzle plus Neon, atomic transitions, constraints, idempotent imports and pruning | Depend on process memory between requests |
| Projection | Build separate allowlisted views for team, host, adjudicator, display and shared result | Serialise raw database rows into pages, errors or events |
| Delivery | Ably notifications, snapshot reconciliation, polling, buffering and retry | Treat notification delivery as proof of persistence |

A playing host has control rights plus ordinary team visibility, never quizmaster visibility. A non-playing host can preview and replace content. Exposure is recorded before returning private previews. Rebuilding a quiz must invalidate old revisions and prevent reusing previewed answers for a competing host.

## Example: last answer and reveal

1. Team sends a draft revision to the server. Check the current device grant, game and presented item. Save once and return the accepted revision privately.
2. Host closes the round. Serialise closure against writes to that round; record the server deadline. Notify clients to freeze and flush pending saves.
3. At or after the deadline a server request finalises once. Compute provisional marks against the frozen question revisions. Reveal only the authorised items. Store rulings and recompute scores from the ledger rather than incrementing twice on retries.
4. Other devices learn that the room revision advanced and refresh their view. If publication fails, the committed state still wins. See [REALTIME](REALTIME.md) for recovery.

## Installation and offline behaviour

Later provide a manifest, icons, standalone layout and install guidance for supported browsers. Request wake lock while visible and playing; tolerate refusal and reacquire on return. Cache static shell assets only, not confidential responses, invitations or results. Offline is draft preservation, not an offline multiplayer mode. A reloaded client must reauthorise and reconcile before enabling edits.

[Schema](DATABASE.md) · [Access controls](SECURITY.md) · [Infrastructure](INFRASTRUCTURE.md)
