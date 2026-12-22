# Logical PostgreSQL schema

Design for Drizzle ORM, Drizzle Kit migrations and `@neondatabase/serverless`. These are proposed relations, not applied migrations. Use UUID primary keys unless a composite is shown, UTC instants for deadlines and integer points. Scope foreign keys through room/game membership to prevent cross-room references. Select a driver mode that supports the required transaction semantics before coding.

## Relations and invariants

M06 implements `rooms`, `code_leases`, `teams` and `memberships` on development (migration `0002_lobby`). The room holds the frozen plan privately; projections never select it. M07 adds `games`, `game_items` (frozen question revisions), `entrants` and `answers` (migration `0003_play`), pending memberships for late arrivals and each device's live/polling flag. M08 adds `rulings`, `votes` and `ballot_voters` (voters fixed when a ballot opens; votes survive a team leaving), game-only overrides and ballot deadlines on `game_items`, joker reservations on `entrants`, and reveal and early-finish fields on `games` (migrations `0004_marking`, `0005_ballot_voters`). Marks and scores are never stored: they are rebuilt from answers and decisions on read. M10 adds `tiebreaks` and `tiebreak_guesses`, plus finale stage, ceremony step, winners, a shared flag and frozen final places on `games` (migrations `0006_finale`, `0007_finale_places`). Device generations arrive with Phase 2 transfer.

| Relation | Principal fields and constraints |
|---|---|
| GuestSession | token digest unique, expiresAt, revokedAt, host authorisation expiry; no account or plaintext cookie |
| Room | code as six-character digits, unique invitation digest, phase, host membership, revision, lastActivityAt, closedAt; one live game at most |
| CodeLease | code primary key, roomId, reusableAt; reserve atomically, retain lease after deletion through cooldown |
| Team | roomId, normalised name unique within room, display name, emoji, colour, current device generation; stable across rematches |
| Membership | roomId, sessionId, optional teamId, role, approval state, generation, revokedAt; one active controller per team; display has no team |
| Game | roomId, sequence unique per room, settings snapshot, status, preview exposure, startedAt, endedAt, end reason, revision |
| Entrant | gameId + teamId, name/emoji/colour snapshot, joinedAt, joker reservation and activation; reset per game |
| QuestionRevision | permanent question key + revision unique, prompt, kind, category, difficulty, region, source, verification date, explanation, protected answer specification, mediaId, active flag |
| Media | opaque object key unique, dimensions, MIME type, licence, attribution, source, safe description |
| Round | gameId + position unique, format, category, target mix, status, visible index, countdown and finalisation deadlines, paused remainder |
| GameItem | gameId, roundId, position unique per round, frozen question revision, stable question key unique per game, group/connection and tie-break markers |
| Answer | itemId + entrantId unique, typed submission, device generation, revision, server receipt time and frozen status |
| Decision / Vote | item and anonymised submission group, provisional result, ruling, reason, adjudicator; one vote per eligible team per ballot |
| RoundScore | roundId + entrantId, base, bonus, effective total, calculation revision; rebuildable from decisions |
| CommandReceipt | actor + game scope + action ID unique, request fingerprint, outcome revision and expiry; reject reuse with different content |
| ResultShare | unique token digest, redacted summary, expiry time independent of live room; no dependency on room survival |
| QuestionReport | question revision, reason, review state, timestamp; separate editorial queue, no raw answers by default |

## Write paths

- Reserve the room and lease together; retry collisions. Serialise admissions at the room boundary so concurrent joins cannot exceed 20. Advancing device generation invalidates the previous writer, including queued writes.
- Materialise a feasible, non-repeating set before play. Freeze scoring data for that game. Never edit historical answer keys in place; imports create revisions only for changed content. Index active category, difficulty and kind.
- For writes validate the phase and server deadline in the same transaction as the update. Use per-answer optimistic revisions, not a global lock for every keystroke. Make round transitions mutually exclusive with late saves. Store an idempotency receipt and advance the relevant version on success.
- Recompute awards and standings after rulings, voids or early termination. Publish only settled results. Preserve completed games for session win counts; do not carry joker use into a rematch.

## Expiry

Index room activity, lease release and share expiry. Enforce expiry on reads even if cleanup is late. Retire rooms after 24 hours of inactivity; a background poll is not gameplay. Closing immediately invalidates the invite. Keep the code unavailable for 24 hours after closure. Purge dependent private game data separately from redacted shares (30 days). Bound cleanup batches and retry safely. Do not delete curated media while referenced. Store personal reviews locally before room expiry; see [open retention questions](PROGRESS.md). Never copy production player data into preview branches.
