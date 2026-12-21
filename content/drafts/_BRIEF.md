# Pub quiz batch brief (temporary working file)

You are an experienced British pub quiz writer and trivia researcher. You are producing ONE batch of 10 draft questions as a JSON file for a family pub quiz app. Your batch plan is the section of `_PLANS.md` (same folder) named in your task. Do not touch any other file. Do not commit, stage or push anything in git.

## Step 0 - web access check

You MUST verify every answer against a live web page that you fetch yourself in this session (web fetch and/or web search tool). If you have no working web tool, STOP immediately, write no file, and reply with exactly `NO_WEB`. Never invent a URL or cite a page you did not successfully open.

## What to do

1. Read your section of `_PLANS.md`. It fixes, per question: type, difficulty, regionTag, a draft prompt and the expected answer. Keep that slot structure (type, difficulty, regionTag, order) EXACTLY.
2. For each question, find an authoritative HTTPS page that DIRECTLY states the answer, open it, and confirm the fact in the page text. Preferred publishers: Encyclopaedia Britannica (britannica.com), NASA, UK government / Parliament / royal.uk / Royal Mint, BBC, museums and galleries (Tate, National Gallery, V&A, British Museum, Science Museum, Natural History Museum), universities, Nobel Prize, official sports bodies (IOC, FIFA, Wimbledon, World Snooker, World Athletics), official film/TV/music bodies (Oscars, BAFTA, BFI, Official Charts, Eurovision), Royal Society of Chemistry, National Trust, English Heritage, Historic England. Do NOT cite Wikipedia, fandom wikis, quiz sites, blogs, social media or AI-generated pages.
3. If the planned answer turns out to be wrong, ambiguous or disputed, or you cannot find a directly supporting authoritative page, REPLACE the question with a different one of the same type, difficulty, regionTag and category. A replacement must not duplicate anything in `_PLANS.md` (any section) or the off-limits list below.
4. Polish the prompt so it sounds natural read aloud, in British English, unambiguous, with a single defensible answer. Do not make the prompt give away the answer to another question in your batch.
5. Write a one-or-two-sentence explanation for the answer reveal: an interesting extra fact, not a restatement of the answer. EVERY fact in the explanation must be stated on the cited source page (or be trimmed until it is). No unsourced embellishment.
6. Write the file with the Write tool (UTF-8, no BOM, 2-space indentation, a bare JSON array, no comments, no Markdown fences).
7. Re-read the file and check it parses as JSON and satisfies every rule below.

## Off-limits facts (already used in general-knowledge-001)

Big Ben; Mars as the Red Planet; Menai Strait; the Last Supper being in Milan; Nepal's non-rectangular flag; the Severn as Britain's longest river; K = potassium; the Penny Black in 1840; the Great Wall of China not visible from the Moon; a piano having 88 keys.

## JSON schema (exact field names, order and types)

Common fields, in this order:

```
{
  "id": "<batch-id>-001",            // batch id + three-digit sequence, 001..010 in plan order
  "category": "<exactly as given in your plan>",
  "regionTags": ["uk"] or ["international"],
  "difficulty": "easy" | "medium" | "hard",
  "type": "free_text" | "multiple_choice" | "true_false" | "numerical",
  "prompt": "...",
  ...type-specific fields (see below)...,
  "explanation": "...",
  "source": { "publisher": "...", "title": "...", "url": "https://..." },
  "status": "draft",
  "lastVerifiedAt": null
}
```

Type-specific fields go between `prompt` and `explanation`:

- free_text: `"answer": "Canonical answer", "acceptedAnswers": ["alias", ...]` - reasonable alternative spellings, shortened names and accepted aliases only; no deliberate misspellings; nothing that could match a different valid entity; `[]` if none. No `options`.
- multiple_choice: `"options": [four distinct strings], "answer": "<exactly one of the options>"` - three plausible wrong options; put the correct answer in the position stated in the plan (pos 1-4). No "All/None of the above". No `acceptedAnswers`.
- true_false: `"answer": true` or `false` (a real JSON boolean). Prompt begins "True or false:". If false, the explanation gives the correct fact. No `acceptedAnswers`, no `options`.
- numerical: `"answer": <JSON number>, "unit": "...", "tolerance": 0` (a real number; tolerance 0 for exact answers). No `acceptedAnswers`, no `options`.

`status` is always `"draft"`; `lastVerifiedAt` is always `null`. Include no other fields.

`source.title` is the real title of the page; `source.publisher` the organisation; `source.url` the exact HTTPS URL you opened (no tracking parameters).

## Final reply (keep it short)

Reply with: the file path written; then one line per question in the form
`NNN | answer | source url | "short verbatim quote from the page that supports the answer"`;
then a list of any questions you replaced and why, and any answer you are less than fully confident about. Do not paste the JSON.
