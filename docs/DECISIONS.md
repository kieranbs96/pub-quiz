# Pub Quiz decision register

These are the agreed product and delivery decisions, not a record of implemented features. Q78 assigns phases; Q83 limits the current work to documentation. Explicit user instructions supersede earlier recommendations.

**Standing Git rule: never commit or push on the user's behalf.** The user owns both actions. This overrides the earlier approval-before-commit workflow in Q82.

## Product vision

| ID | Decision |
| --- | --- |
| Q1 | Design primarily for friends and family hosting casual quiz nights, not commercial venues. |
| Q2 | Support both phones-only play and an optional shared display alongside player devices. |
| Q3 | The host selects individuals or teams. Treat an individual as a team of one. |
| Q4 | Traditional pub quiz only: themed rounds, discussion and end-of-round reveals. No quickfire mode or speed bonuses. |
| Q5 | Support multiple choice, true/false, free text, picture and numerical questions. |
| Q6 | Make hosting possible without preparation. Start with curated content, then add custom saved quizzes and later AI-generated questions. |
| Q7 | Personal project with commercial potential. Defer subscriptions, billing and premium tiers. |
| Q8 | Premium but playful: restrained setup, expressive gameplay, legible typography and celebratory reveals. |

## Gameplay

| ID | Decision |
| --- | --- |
| Q9 | Default to a competing host with a private answer sheet. Also support a dedicated non-playing quizmaster. |
| Q10 | Host reveals questions sequentially. Players may revisit and edit revealed questions until the round closes; future questions stay hidden. |
| Q11 | Offer Short & Sweet (3 × 5), Classic (default, 5 × 10), Full House (8 × 10) and custom quizzes (1–10 rounds, 5–15 questions per round). |
| Q12 | Suggest balanced categories. Hosts can swap, reorder, lock or shuffle them and select mixed-topic rounds. |
| Q13 | Global Easy, Medium, Hard or Mixed difficulty with per-round overrides. Default Mixed targets roughly 30% easy, 50% medium, 20% hard. |
| Q14 | One point per correct answer, no penalties. Hosts can disable the single double-points round joker available to each team. |
| Q15 | Automate clear marking using normalisation, accepted alternatives and minor spelling tolerance. Flag ambiguous answers for anonymous review. |
| Q16 | After answers lock, the host adjudicates anonymous disputes. Other teams decide the playing host's own disputes by majority vote. |
| Q17 | Host reveals answers individually or all remaining at once. Show the question, answer, team accuracy and optional fact; show submissions and marks privately. |
| Q18 | Host controls leaderboard frequency, defaulting to after each round. Show totals, round points, movement and joker usage; finish with a countdown and podium. |
| Q19 | For joint first, default to a closest-number tie-breaker, repeating if necessary. Only tied leaders play; conceal submissions until all answer. No jokers. Host may share victory. |
| Q20 | Optional performance and humorous awards based on relevant statistics during the ceremony; never affect scores. |

## Hosting and joining

| ID | Decision |
| --- | --- |
| Q21 | Guests only at launch. Accounts are a later possibility, not an initial requirement. |
| Q22 | Join by six-digit code, QR code or invitation link. Provide copy and native sharing from the lobby. |
| Q23 | One controlling device and one shared answer sheet per team at launch. |
| Q24 | Identity is a name, emoji and colour. No avatar uploads; use emoji instead of illustrated avatars. |
| Q25 | Live lobby with identity editing, ready toggles, temporary emoji reactions and category previews. Host can remove teams, lock joining and start regardless of readiness. |
| Q26 | Host may disable or approve late joins. Admitted teams start at zero with an unused joker and access to revealed questions in the current open round only. Reconnects need no new admission. |
| Q27 | Restore identity, answers, score and joker automatically on the same device. Host-approved transfers revoke the previous device's control. |
| Q28 | Pause on host loss and preserve state. After 60 seconds allow majority-approved replacement. Support voluntary transfer at any time. |
| Q29 | Dedicated read-only display joined by room code, plus ordinary casting or mirroring. The display view excludes host controls, individual submissions and unrevealed answers. |
| Q30 | Allow 1–20 teams per quiz, including a playing host; exclude non-playing hosts and displays from the team count. |

## Content

| ID | Decision |
| --- | --- |
| Q31 | Target 100 development questions, 500 for beta and 1,000 verified for launch. AI may assist offline drafting of text subject to factual checks, not live generation at launch. |
| Q32 | British English and regional tags. Aim for 40% UK-specific and 60% international or universal content. |
| Q33 | Launch with 15 core categories plus Picture Round, Pot Luck and Connections. See [question bank](QUESTIONS.md) for the catalogue. |
| Q34 | Never repeat within a quiz. Prefer unseen questions using resettable local host history; warn before reusing oldest questions first. |
| Q35 | Show availability. If insufficient, offer explicit changes to difficulty, length or category. Never silently alter settings or duplicate questions. |
| Q36 | Default to a numbered picture sheet with tap-to-enlarge images. Also support sequential pictures and display zoom. |
| Q37 | Connections uses groups of four questions and a fifth asking for the hidden link. One point each; round lengths must be multiples of five. |
| Q38 | Use exact or question-specific numerical tolerances announced in advance. All qualifying teams score a full point; closest wins only in tie-breakers. |
| Q39 | Configurable distribution: Classic defaults to 5 free text, 3 multiple choice, 1 true/false and 1 numerical per 10. Offer Casual and Traditional presets. Picture and Connections have dedicated formats. |
| Q40 | Start with evergreen or explicitly dated facts. Defer current affairs until later verified generation workflows. |
| Q41 | Curate appropriately licensed images, keep optimised copies and attribution, and strip answer-revealing filenames and metadata. **No AI image generation.** |
| Q42 | Players can flag problematic content. Host may accept extra answers for this game, void a question for everyone or uphold marking. Retain reports for review without editing the bank automatically. |

## Quiz management

| ID | Decision |
| --- | --- |
| Q43 | Quick Start uses Classic defaults; guided Custom Quiz covers length, difficulty, rounds, rules and review. Target a shareable lobby in under 30 seconds. |
| Q44 | Both host roles can inspect distributions and regenerate entire rounds. Only dedicated quizmasters may preview and replace individual questions. After preview, regenerate before switching to playing host. |
| Q45 | Fully editable in lobby. Lock rounds, difficulty, scoring and joker rules on start. Allow leaderboard, sound and admission changes, plus confirmed skips or early finish. |
| Q46 | Manual pauses and optional scheduled breaks (off by default). Offer 5-minute, 10-minute, custom and indefinite breaks. Suspend submissions, preserve progress and allow extension or early resumption. |
| Q47 | Finish Round signals readiness without locking answers. Host sees progress and can close immediately, run an extendable or cancellable 30-second countdown, or confirm closure despite unanswered questions. Submit saved entries automatically. |
| Q48 | Reserve or change a joker before the first question; keep choices private until results. Host sees confirmation status only. Return skipped reservations and automatically apply unused jokers in the final round. |
| Q49 | Confirm early finish with a summary. Finish or discard the active round; remove all joker bonuses if any team has an unused joker. Continue to normal results and tie-breaks. |
| Q50 | Play Again with fresh questions, return to lobby for a New Quiz, or End Night. Retain room, displays, identities, previous results and session wins between games; reset scores and jokers. |

## Results and retention

| ID | Decision |
| --- | --- |
| Q51 | Keep the last 20 quizzes locally with manual clearing, unlisted results links for 30 days, and active room data until 24 hours of inactivity. |
| Q52 | Offer results links, native sharing and downloadable branded winner, leaderboard and personal cards. No launch PDF export. |
| Q53 | Private review includes questions, images, own answers, marks, correct answers, explanations and team accuracy. Shared summaries exclude questions and submissions. |
| Q54 | After MVP, derive detailed statistics from device-local history, including category accuracy, awards, trends and records. These reflect teams on the device, not verified individuals. |

## Brand and experience

| ID | Decision |
| --- | --- |
| Q55 | Defer naming. Use Pub Quiz as a replaceable working title. |
| Q56 | Playful Contrast palette: deep charcoal, warm white, coral, mint, yellow, lavender and sky blue. See [design tokens](DESIGN.md). |
| Q57 | Bricolage Grotesque for expressive headings, Geist for questions and interface text, Geist Mono for codes and numerical details. |
| Q58 | Default dark; persist optional light mode on personal devices. Shared displays and results ceremonies remain dark. |
| Q59 | Subtle setup motion and expressive gameplay. Support reduced motion, disabling celebrations and skipping long sequences. |
| Q60 | **Basic configurable sound effects only.** No music, musical stings or dramatic audio sequences. |
| Q61 | Target WCAG 2.2 AA, including keyboard and screen reader support. Add text scaling, contrast, non-colour cues, comfortable touch targets, reduced motion and optional extended countdowns. Save personal preferences locally. |
| Q62 | Browser-first installable PWA with optional wake lock where supported. Live multiplayer requires internet access. |

## Technical architecture and operations

| ID | Decision |
| --- | --- |
| Q63 | Standalone Atlas-style project: Next.js 16 App Router, React 19, strict TypeScript, Tailwind 4, shadcn/ui with Base UI, Lucide, Zustand, Zod, Motion, pnpm, Vitest, Playwright, ESLint, Prettier and Knip. Feature-based organisation and shared design tokens. |
| Q64 | Vercel runs authoritative logic, Neon PostgreSQL persists state, Ably distributes updates and Zustand holds local interface state. Separate private and public data. |
| Q65 | Drizzle ORM, Drizzle Kit migrations and Neon's serverless driver. Keep database access separate from game rules. |
| Q66 | Neon-backed guest sessions with secure HTTP-only cookies, revocable permissions and short-lived scoped Ably tokens. No external account provider initially. |
| Q67 | Version-controlled JSON validated with Zod and seeded into Neon. Plan `pnpm questions:validate`, `pnpm questions:seed` and `pnpm questions:stats`. Serve from the server, not a bundled bank. |
| Q68 | Vercel Blob for protected question imagery, Neon for attribution and metadata, repository for static interface assets and basic effects. Repeatable uploads; generate result images on demand. |
| Q69 | Persist meaningful changes immediately; debounce text and numbers by 500 ms, flush on navigation and buffer offline. Show save status, reject stale or duplicate updates and keep reactions transient. |
| Q70 | Unique active six-digit codes with 24-hour inactivity expiry and 24-hour reuse cooldown. Separate UUIDs and high-entropy invitation links. Rate-limit joins; codes grant no team or host privileges. |
| Q71 | On prolonged Ably loss, poll every 3–5 seconds, less often in inactive tabs. Reconcile on recovery, preserve offline drafts and signal connection trouble. |
| Q72 | Make connected answer sheets read-only at closure. Allow three seconds for pending writes, then lock server-side before revealing any answers. |
| Q73 | Separate local, preview and production environments with isolated Neon branches, scoped credentials and media, Zod configuration checks, controlled migrations, GitHub Actions and production from `main`, subject to Q75. |
| Q74 | Privacy-first Vercel Web Analytics, Speed Insights, Sentry and aggregate gameplay metrics in Neon, subject to Q75. No replay, advertising trackers, team names, submitted answers or credentials in telemetry. |
| Q75 | **Strictly £0/month for now.** Free tiers only. No paid subscriptions or automatic overages. Verify provider allowances and stop before any conflicting setup. |
| Q76 | Where measurable, alert from 70%, reduce optional work from 85% and restrict new rooms above 95%. Protect answers, scores and active games first; explain hard limits. |
| Q77 | Require a server-configured shared passcode to create quizzes. Remember authorised devices securely, rate-limit attempts and allow future disabling. Joining requires no host passcode. |

## Delivery

| ID | Decision |
| --- | --- |
| Q78 | Four phases: polished playable MVP, enhanced quiz experience, launch readiness and future expansion. See [roadmap](ROADMAP.md) for scope. |
| Q79 | Design system first, then integrated vertical slices across 12 independently testable [milestones](IMPLEMENTATION.md). |
| Q80 | Standalone private repository [kieranbs96/pub-quiz](https://github.com/kieranbs96/pub-quiz) at `C:\Users\kiera\dev\pub-quiz`. Keep Atlas untouched and plan a separate Vercel project. |
| Q81 | Maintain structured Markdown specifications, a README and agent instructions. Record product rules, design, architecture, data, operations, tests, decisions and roadmap. |
| Q82 | Milestone-based development: review, plan, write failing tests, implement, verify, review and maintain [progress](PROGRESS.md). Git publication is user-only under Q83. |
| Q83 | **Documentation only now. Never commit or push on the user's behalf.** Verify assumptions, surface unresolved issues and stop for review before scaffolding or implementation. |
| Q84 | **Defer question approval until the initial plan is complete.** Nothing goes live before then. Build and test M06–M12 against development drafts through the labelled rehearsal path. Human approval, promotion to `content/questions/` and the 100 verified items become a pre-release gate, not a milestone blocker. Drafts never reach production. |
| Q85 | **Ably from M06.** Owner provisioned a free `pub-quiz-development` app. Browsers use `@ably/pubsub-device` and the server `@ably/pubsub-server`, because MAU-billed accounts refuse the classic `ably` package. A subscribe-only key signs 15-minute tokens for one room channel; the browser client ID is the guest session, so a device counts once towards monthly active users. Messages are invalidations; clients fetch their own view. Polling remains the fallback. |
| Q86 | **A missing host leaves the lobby waiting.** After 60 seconds without the host, others see "Waiting for the host to reconnect…"; anyone can leave and the room expires after 24 hours of inactivity. Paused-game exit and host transfer rules are settled before M07. |
| Q87 | **Strict server cutoff.** Closing starts a three-second server grace for pending saves, then locks; nothing later counts. Devices report whether they are on live updates or polling. If any team is polling, the host's immediate close recommends the 30-second countdown instead. Rejected late edits are reported to the team as not saved. |
| Q88 | **Finish Round stays set after edits.** It signals readiness only; teams may edit until closure and every saved answer counts. |
| Q89 | **Phase 1 host loss pauses play.** After 60 seconds without the host, answer sheets become read-only, any countdown freezes and everyone sees "Waiting for the host to reconnect…". When the host returns, play resumes with the remaining countdown. A pause never interrupts the three-second finalising step. Teams may leave; the room expires after 24 hours. Transfer and elections remain Phase 2. |
| Q90 | **Picture questions are deferred** until the owner approves image storage and the non-visual alternative (M02 review item). M07 builds and tests the four text-based types; the "all five types" check stays open. |
| Q91 | **Host ballot by majority of votes cast.** Eligible voters are the other admitted teams. The ballot stays open for 60 seconds and the host may extend it. A tie or no votes leaves the automatic result, where an uncertain answer counts as incorrect. A solo playing host with no other teams gets the automatic result only and never rules on their own answer. No host action can override the ballot, and answers the host accepts for everyone never change the host's own mark. |
| Q92 | **Predictable jokers; double points stay raw.** A team may reserve or change its joker until that round's first question appears. A reservation on a skipped or discarded round is returned. Any joker still unused when the final round's first question appears is applied to that round automatically, including for late arrivals. For an early finish (Q49), "unused" means not doubled on a completed, scored round. |
| Q93 | **Conservative spelling tolerance.** Ignore case, accents, punctuation, extra spaces and a leading "the", "a" or "an". Accept an exact match to the answer or a listed alternative, or a single typo in answers of five or more letters. Two typos, or a partial match such as a surname alone, go to anonymous review; anything else is incorrect. Answers containing numbers must match exactly. |
| Q94 | **No void once the host's ballot opens.** A playing host may void a question only before a ballot on their own answer to it has opened. A non-playing quizmaster may void at any time. The ballot's voters are fixed when it opens; later admissions, removals or departures do not change who may vote or which votes count. |
| Q95 | **Keep the one-typo rule for similar names.** "Gambia" for "Zambia" and "Austen" for "Austin" are accepted automatically under Q93. Numbers and Roman numerals (such as "World War II" or "George VI") must still match exactly. |
| Q96 | **Tie-breakers are unused number questions.** Draw numerical questions from the quiz's own pool (drafts in rehearsal, verified otherwise) that this room has not used. The closest absolute distance wins and any stated tolerance is ignored. If none remain, offer the host a shared victory. |
| Q97 | **Repeat ties; silence loses.** Equally closest teams play another tie-breaker and the rest are out. Each tie-breaker is open for 60 seconds and the host may extend it. A tied team that has not answered at close counts as furthest; if nobody answers, it repeats. The host may declare a shared victory at any time. |
| Q98 | **Joint winners.** A shared victory shows "Joint winners", with every tied team on the top step and ranked =1. Each counts as a win wherever wins are tallied later; session wins are Phase 2. |
| Q99 | **Phase 1 finish: countdown and podium.** The host reveals places from last to first, then a podium for the top three, ties included. The host may skip to full results, and reduced motion shows each step instantly with the same information. Phones and the TV show the same totals. Awards, Play Again and New Quiz stay in Phase 2; after the ceremony the host can end the night. |
