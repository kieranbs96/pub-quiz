# Curated question bank

The question bank should let friends host a quiz without preparing one. Start with reviewed, evergreen content in British English. No live generation at launch. AI may assist with drafting text for editorial review; it cannot verify its own claims. **Do not generate images with AI**, including for future AI-assisted quizzes.

## Coverage goals

| Stage | Verified questions | Purpose |
| --- | ---: | --- |
| Development | 100 | Exercise gameplay and marking |
| Beta | 500 | Test variety and pacing with families |
| Launch | 1,000 | Support repeat play and broader choice |
| Later | 2,500+ | Expand the range of playable combinations |

Target roughly 40% UK-specific and 60% international or universal knowledge across the bank. Tag regional relevance; use British spelling, terminology, dates and suitable units. Prefer dated, verifiable events over changing records or current office holders. For example, ask who won the **2022** men's FIFA World Cup rather than who currently holds the title. Defer topical packs such as This Week or Year in Review until future generation and verification workflows.

The 15 core categories are **General Knowledge, Geography, History, Sport, Film, Television, Music, Science & Nature, Food & Drink, Literature, Technology & Gaming, British Culture, Entertainment & Celebrities, Arts & Culture** and **Brain Teasers**. Formats are not additional core categories.

## Assemble a quiz

The app suggests a balanced set of rounds. Hosts can swap categories, reorder, lock favourites before shuffling, randomise and use mixed topics. Playing hosts can see distributions, not actual questions or keys. See [gameplay](GAMEPLAY.md) for lengths, roles and locking.

| Control | Agreed behaviour |
| --- | --- |
| Difficulty | Choose Easy, Medium, Hard or Mixed globally, with round overrides. Mixed defaults to roughly 30% easy, 50% medium and 20% hard. |
| Classic question mix | Default standard round: 5 free text, 3 multiple choice, 1 true/false and 1 numerical per 10. This mix and the **Classic length** (5 × 10) are separate choices. |
| Casual | Increase multiple choice and true/false. |
| Traditional | Only free text and numerical. |
| Pot Luck | Mix categories rather than drawing from just one. |
| Picture Round | Default to one numbered sheet; offer host-paced individual images. Tap a tile to enlarge and answer. The display can show the grid or one enlarged image. Keep numbering stable. |
| Connections | Use groups of four ordinary prompts plus a fifth asking for the common link. Allow 5, 10 or 15 slots. Each answer including the link earns one point. Keep the key hidden until reveal. |

Both Picture Round and Connections have dedicated formats. An image-backed question in Phase 1 is distinct from a themed picture sheet in Phase 2. Curate connections with a specific, defensible link and acceptable phrasings. Treat a group as a unit when replacing content so its link still holds.

### Selection constraints

1. Restrict candidates to verified, eligible records matching the requested setup, including media availability. Check feasibility across the **whole quiz**, not just each round in isolation. Mixed rounds and repeated categories can compete for the same questions.
2. Never repeat a question in a quiz. Prefer questions absent from this host's local browser history; if needed, reuse previously played items oldest first and notify the host. Offer **Reset question history**. Guest history is not synchronised across devices.
3. Show availability during setup. If a selection is impossible, explain the shortfall and let the host widen difficulty, shorten the round within allowed limits, or change category. For 15 requested hard Literature questions with only eight eligible, offer eight hard, eight hard plus seven medium if available, or a different category. Never silently change settings or pad with duplicates.
4. Apply these checks to Quick Start, replacements, regeneration and rematches too. Keep the selected questions and their answer keys stable for the running quiz, even after editorial fixes.

**Capacity warning:** 100 unique development questions cannot fill a 150-slot custom quiz. Even 1,000 questions do not guarantee every type × category × difficulty combination. With a uniform category split, a category would have about 67 items, only about 13 hard if the bank mirrored Mixed. Prove a playable default configuration with actual content rather than relying on totals.

## Editorial record and marking

Version-controlled JSON is the editorial source, not a public static asset. Plan for `content/questions/<category>.json`, `content/connections/`, `content/picture-rounds/` and `content/tie-breakers/`. Validate with Zod before importing via Drizzle into Neon. Serve gameplay from Neon. Do not send a complete bank, unreleased prompts or premature keys to a player or display.

Every question needs a stable unique ID, prompt, type, category, difficulty, correct answer, regional tags, verification source and last-verified date. Record accepted alternatives and optional explanations or interesting facts where relevant. Validate the key against the question type and reject incompatible fields or missing references. A reference should allow another editor to verify the exact claim, units and date, not just find the topic.

| Type | Required checks and scoring |
| --- | --- |
| Free text | Require a non-empty canonical answer and validate alternatives. Ignore case differences; accept listed forms and clear minor spelling mistakes. Flag uncertain matches for anonymous review rather than giving broad fuzzy matches automatic credit. |
| Multiple choice | Require distinct, non-empty choices and an unambiguous key matching an available choice. Mark by chosen answer, not screen position. |
| True/false | Require a clear binary claim and a boolean answer. An unanswered item is not `false`. |
| Numerical | Require a finite number; state units where relevant. Exact unless a question explicitly defines an inclusive range containing its key. Announce the tolerance before submission. Everyone in range earns a point. |
| Picture | Require a valid image reference, verified rights and a scorable answer with alternatives where relevant. The image, URL and accessible presentation must not give away the key. |

Example text key: **William Shakespeare**. Lower-case full name, listed alias **Shakespeare** and clear typo **William Shakespear** pass. **Will Shakesphere** goes to review; **Charles Dickens** fails. A one-letter difference can also describe a distinct valid entity; define conservative matching tests before choosing an algorithm.

Example numerical key: **775**, range **750–800**. Both endpoints pass, 749 and 801 fail. For a tie-breaker with key 775, guesses of 750 and 800 are equally close and both lose to 780. Tie-breakers use absolute distance only; see [reveals and disputes](GAMEPLAY.md).

## Images and rights

Use hand-selected, appropriately licensed photography or original illustrations. Possible sources include Wikimedia Commons, Unsplash and Pexels; verify the **individual asset**, not only the site. Possible themes: landmarks, famous faces, flags, logos, animals, films, food and drink, and country outlines. A theme is not permission to use a protected asset.

- Record source URL, creator, licensing terms, permitted reuse and required credit in Neon. Check attribution, derivative rights and commercial restrictions before inclusion or a change of use. Follow required credit placement; if it would spoil a question and cannot be deferred, choose another image.
- Prepare legible phone and TV versions in WebP or AVIF. Store dimensions and image references, strip answer-bearing metadata and use opaque filenames. Upload optimised copies to Vercel Blob through a repeatable media workflow. No runtime hotlinking or reliance on an external search API.
- Authorise access by game state; an opaque filename alone is not protection. Test pre-reveal access, display quality, zoom, non-spoiling descriptions, attribution and broken references. See [accessibility](DESIGN.md).

## Planned maintenance workflow

`pnpm questions:validate` and `pnpm questions:stats` now read top-level JSON arrays in `content/drafts/` and `content/questions/`. They check the four non-image question formats, reject repeated IDs and normalised prompts, and report category totals. They do not fetch URLs, verify facts, detect paraphrases or write to Neon. Group, picture and tie-breaker support and `questions:seed` are still planned. The table describes the full target.

After human review, **move** approved records from drafts to `content/questions/`, preserving IDs and setting `status` to `verified` and `lastVerifiedAt` to the actual ISO review date (`YYYY-MM-DD`). Do not leave duplicate copies or empty JSON arrays. Re-run both commands.

| Command | Expected evidence |
| --- | --- |
| `pnpm questions:validate` | Identify invalid records by file and ID; reject duplicate IDs, missing sources, invalid keys, incomplete groups, broken asset references or missing rights information before import. |
| `pnpm questions:stats` | Count unique records by category, difficulty, type and regional mix. Surface sparse combinations, potential duplicate wording, available complete groups and tie-breaker coverage. |
| `pnpm questions:seed` | Synchronise validated content to the selected Neon environment by stable ID. Re-running unchanged input must not duplicate content or change live quizzes. |

Conduct human review as well as validation: check accuracy, ambiguous wording, alternative answers, difficulty, age suitability, visual quality and rights. Route gameplay reports to editorial review with the affected question ID. A game-specific marking override never automatically changes the canonical record. Verify corrections before reseeding.

## Still to decide

- Rounding for non-ten-question mixes, exact Casual and Traditional ratios, and precedence if type and difficulty targets cannot both be met. Distinguish stated preferences from hard limits before allowing substitutions.
- When a viewed, skipped, discarded or replaced question enters host history; how grouped and tie-breaker items count towards content milestones; what happens if tie-breakers run out.
- Text normalisation and typo thresholds, acceptable numeric input formats, and the accessible alternative when recognising an image is itself the test.
- Scope of editorial revisions, retirement of removed records, and maintaining historical reviews after changes or image licence expiry.
