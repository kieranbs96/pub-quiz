# Design and accessibility

**Pub Quiz** is a working title, not a final brand. Keep name, visual identity and metadata replaceable. Aim for premium but playful: a calm setup experience, highly legible play, then expressive reveals and celebrations. A player should be able to participate from a phone without looking at a TV. A TV audience should be able to read the current question from across a room.

## Colour and typography

The following are agreed palette values. The live token definitions are in [globals.css](../app/globals.css); `/design` demonstrates their use with a sample question. Use semantic roles in the shared Tailwind CSS 4 and shadcn/ui (Base UI) theme so light, dark and high-contrast treatments can vary independently.

| Role | Colour | Hex | Use |
| --- | --- | --- | --- |
| Background | Deep charcoal | `#131318` | Main dark canvas |
| Surface | Elevated charcoal | `#1E1E26` | Cards, panels and controls |
| Foreground | Warm white | `#FAF9F6` | Primary dark-theme text |
| Action | Coral | `#FF6B6B` | Primary actions; incorrect feedback only with a distinct label and icon |
| Success | Mint | `#54E3B2` | Correct answers and success |
| Highlight | Yellow | `#FFD166` | Joker, awards and emphasis |
| Secondary | Lavender | `#B39DFF` | Secondary accents |
| Information | Sky blue | `#69B7FF` | Informational elements |

**Contrast matters more than palette fidelity.** Coral and warm white contrast at only 2.64:1. Use deep charcoal text on coral (6.67:1), not white. Each solid accent against elevated charcoal exceeds 5.9:1, but none meets 3:1 against warm white. For light mode, use dark labels, sufficiently contrasting outlines or darker semantic variants rather than simply inverting dark-mode colours. The two charcoal surfaces are too similar to identify a control boundary by themselves. Check actual rendered states, including focus, hover, overlays and errors. Team colours are decorative, never the sole means of identification.

| Typeface | Where to use it |
| --- | --- |
| Bricolage Grotesque | Expressive headings, oversized round introductions, scores and celebrations |
| Geist | Questions, answers, labels, instructions, buttons and body copy |
| Geist Mono | Six-digit room codes, timers and numerical details; align digits in score columns |

Self-host fonts through Next.js. Use Lucide icons for interface actions with accessible names. Team identity is a **name, emoji and colour**, not a custom image upload. Keep the name visible even if the emoji cannot render. Avoid replacing text with an emoji or relying on identical emoji rendering across devices.

## Appearance by device

- Default to dark. Offer an accessible light/dark toggle on personal devices for home, setup, lobby, answer sheets, history and statistics. Persist preferences on that device, not the room.
- Keep dedicated shared displays and the results ceremony dark. Continue respecting text size, contrast, reduced motion and mute preferences in these views.
- Build mobile-first for browsers, with optional PWA installation later. No install prompt should obstruct an invitation. Live play needs connectivity. Where supported, offer screen wake lock during play; denial or lack of support must not block the quiz.
- Make a clear distinction between **Join as Display** and a private host screen. When casting or mirroring, use the display view to keep private controls, submissions and keys off the TV.

## Screen contracts

| Screen | Information hierarchy and actions |
| --- | --- |
| Home and setup | Prominent **Host a Quiz** and **Join a Quiz**. Keep Quick Start short. Guide custom hosts through length and difficulty, categories, rules and review. Surface availability problems next to the relevant choice. |
| Lobby | Large grouped room code and scannable QR, copy/share actions, connected teams and readiness, category preview and transient emoji reactions. Distinguish ready, waiting for approval, disconnected and removed states. |
| Introduction | Show round position, category and joker decision before releasing any prompt. Keep the reservation private. |
| Player sheet | Keep question, answer control, save status, progress and navigation clear even with a software keyboard open. Identify unanswered items and allow revisiting released questions. Label Finish Round separately from the host's final close. |
| Picture round | Number images consistently between the grid, enlarged image and answer field. Return focus to the originating tile after enlargement. Provide an explicit close action and keyboard navigation. |
| Host controls | Group progress and ready counts apart from any personal answer sheet. Confirm destructive actions, skipped rounds and early ending with the consequences. Never use a TV-facing screen as a private control panel. |
| Shared display | Use large readable prompts and imagery, with round and question position. Fit long text without clipping. Show no personal input controls or private team answers. |
| Interruption | Distinguish saving, saved, offline, reconnecting, host missing, finalising and scheduled breaks. State what players can do next. Show remaining break time when known; a playful “Back in 5” is fine if accurate. |
| Reveals and marking | Prioritise correct answer, percentage correct and optional explanation; privately show the player's own submission and credit. Keep review anonymous and provisional decisions distinct from final marks. |
| Standings and finish | Show names, emoji, points, rank change and joker status. Finish with a countdown to the podium and optional awards. Let the host skip longer sequences. Offer rematch, new quiz and end-of-night actions. |
| Later results sharing | Design winner, leaderboard and personal image cards for download or native sharing. Never put private submissions or an answer key on a card. Retain accessible text summaries; an image is not a substitute for the results view. |

## Motion and sound

Use Motion selectively. Keep navigation, button feedback and saves brief. Give lobby arrivals, introductions and reveals more character, with a tick and mint highlight for correct answers and an explicit incorrect label and icon for misses. Joker flips, animated score counters, position changes and podium confetti are optional flourishes, not steps that gate interaction. Never reveal a hidden joker through a transition on another device.

Respect system reduced-motion preferences, provide local reduced motion and a separate way to disable celebrations, and allow longer sequences to be skipped. Replace shakes, spatial transitions, animated counters and confetti with static states when reduced. Always render the final order and score independently of animation progress. Check responsiveness on older phones.

**Basic configurable effects only.** Use short, original or appropriately licensed cues, for example a confirmation click or a round-close chime. Provide mute and effects controls. No music, musical stings, voiceovers or dramatic sound sequences. Keep players silent by default; prefer one output on the shared display or, if none, the host. Respect browser playback restrictions. Use visible status and accessible announcements whether audio works or not.

## Accessibility acceptance checks

Target [WCAG 2.2 AA](https://www.w3.org/TR/WCAG22/) plus game-specific preferences. These are checks to run against the future application, not a claim of conformance.

- Complete host, join, joker, editing, review and voting flows by keyboard. Use semantic labels and groups, visible unobscured focus, logical tab order, dialog focus return and non-drag alternatives for reordering. Supply typed-code entry alongside QR joining.
- Test with a screen reader. Announce meaningful changes such as a new prompt, save failure, final call, locked round and updated results without reading every timer tick or reaction. Do not expose hidden answers through accessible names, metadata or visually hidden content.
- Provide meaningful alternatives for informative imagery and omit decorative imagery from the accessibility tree. If the image itself is the test, identify its purpose without naming the answer. The equivalent accessible gameplay path still needs product review.
- Target at least 4.5:1 for regular text, 3:1 for large text, and 3:1 for essential graphical information and control boundaries. Verify high-contrast and colour-blind use without relying on hue, motion or audio. Use names, labels and icons alongside colours.
- Offer locally adjustable question and answer sizes. Test 200% text enlargement, narrow layouts at 320 CSS pixels, landscape phones and a living-room TV. Keep touch targets large and comfortably separated; meet the AA minimum of 24 × 24 CSS pixels or its defined exceptions. Avoid clipping long names, labels, error messages or large digits.
- Avoid compulsory timed question play. Allow an extended final countdown and ensure time warnings remain understandable without sound. A personal preference must not silently change another team's server deadline.
- Verify light, dark, forced colours, reduced motion, mute, denied wake lock and connection recovery. Test a complete phones-only round and another with a separate display. Confirm that personal preferences survive refresh on that device.

## Open design details

M02 uses a warm white canvas with dark text in light mode and black/white surfaces in high contrast. Answer choices switch to two columns at 40rem, and the settings column moves alongside at 64rem. Use 3rem minimum button height, 4rem answer rows and 0.75rem answer gaps. Questions scale from 1.5rem to 2.4rem on personal devices and up to 5rem on the display. The larger-text preference multiplies questions and answers by 1.35. Border feedback lasts 140ms, or zero with either reduced-motion setting. The preview uses CSS transitions only; reserve Motion for richer sequences. Confirm how an extended-countdown request affects the shared host-controlled timer, how multiple displays select a single sound source and how to provide an equivalent non-visual picture round. The final name and logo remain deferred.
