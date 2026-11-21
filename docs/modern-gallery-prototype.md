# Modern Gallery working prototype

Standalone review at `/gallery/index.html`; production product screens and data remain unchanged.

## Approved direction

Open gallery composition, original sky and field artwork, expressive Newsreader serif headings with Figtree functional text. Artwork is identity; controls remain conventional. Two-bar menu. The whole six-band speaking range stays visible, with current B1 placement marked. Color is restrained: warm white `#FBFAF6`, charcoal `#292929`, neutral `#E7E5DF`, olive `#626744` for current/selected states, muted grey `#74716C`, and natural blue/gold in artwork only.

```
Home:    level title | art + level scale | next practice
Review:  moment selection | question + clip | start practice
Practice: listen | choose a correction | record | compare | finish
```

Mobile keeps the same hierarchy without a large marketing introduction. The scale sits beside the art; review and practice reduce the art to a small crop. Left-aligned content, one clear next action. This evolves the approved concepts rather than adding another comparison dashboard.

## Prototype boundaries

- Fictional B1 estimate and meeting metadata. Audio is computer-voiced material from the repository's existing synthetic fixtures, not the owner's recordings. No external analysis or speech API calls.
- Actual audio playback, seeking, measured waveform and duration. Waveforms are computed from the synthetic audio; playback position follows the audio clock. The excerpt is displayed alongside its full clip, not presented as a word-aligned transcript.
- Optional local microphone retry with playback and deletion. No audio upload or scoring. Memory recording is discarded on leaving practice, changing moment, or closing the page.
- Quiet mode stops audio and keeps visible transcripts. Speaking can be skipped without penalty.
- Completion records prototype session state only. No proficiency increases or fabricated retry scores.
- Dialog-based menu with exactly two bars, focus management, escape, keyboard controls, reduced motion and narrow layouts.
- Original generated painting: `public/gallery/assets/sky-and-fields.png`. Built-in image generator prompt recorded alongside this document. Fonts are Google Fonts Newsreader and Figtree with accompanying OFL licenses.

## Design review

The warm ivory and serif are explicit owner choices. Avoid repetitive cards, banners, decorative arrows and brace-labelled schoolbook diagrams. Short directions and the actual sentence are learning content; optional explanation is progressively revealed. Do not let the artwork push the primary exercise below the first screen on common phone sizes.

## Assets and provenance

- Original painting generated with the built-in image tool. Exact prompt: `design/concepts/gallery-artwork-prompt.txt`.
- Newsreader font files and license: https://github.com/google/fonts/tree/main/ofl/newsreader. Figtree Latin font and license reuse the existing Talk prototype assets.
- Sample MP3s are converted from existing synthetic fixture cache entries `4c3e66e9ecd654c1` (original) and `26f922a9fa916115` (example), whose source scripts are in `scripts/make-fixtures.mjs`. No new speech API requests. The original clip is shared by two excerpt-based coaching moments; the full transcript is available in meeting review.
- `audio/waveforms.json` contains RMS envelope measurements from those exact cached PCM files. The clip's displayed duration is its measured media duration; meeting timestamps are fictional scenario labels.

## Verification

- Browser tests cover actual MP3 playback and seeking, both correction choices, incorrect-answer gating, optional explanations, retry capture and local playback, comparison, completion, deletion on leaving practice, and quiet mode for both sample and local audio.
- Microphone tracks stop after capture. Object URLs are revoked on disposal. Separate tests cover permission denial and permission arriving after navigation.
- All seven screens checked at 320, 390 and 768 CSS pixels without horizontal overflow. Desktop and phone screenshots inspected. Two-bar menu, modal escape, level descriptions and reduced-motion preference checked.
- Axe WCAG A/AA scans pass on all seven screens. This is automated checking, not a complete accessibility audit.
- Browser checks observed no runtime page errors and no write requests to any app API. Repository ESLint and JavaScript syntax checks pass.
- Local audio QA uses a byte-range-capable static preview server; Python's basic HTTP server alone does not support reliable seeking. Production Next.js serves range requests.
- Physical iPhone microphone/audio behavior and subjective audio quality still need review on the owner's device.
- Live HTTPS smoke check passed at `https://talk.estifanos.dev/gallery/index.html`: existing sign-in protects the preview; all assets load; sample audio playback and seeking work; correction/skip/completion works; MP3 byte-range requests return 206; the existing app still returns 200.

## Single moment chooser update

The review now uses a compact borderless surface with current position, title, metadata and disclosure chevron. It opens a searchable native dialog, styled as a bottom sheet on phones and a centered chooser on larger screens. Only the open sheet lists the moments. The large editorial heading and artwork are preserved. Search matches title, type or timestamp; the selected item and practice state remain visible. Selecting a moment stops playback, closes the sheet and restores focus to the updated trigger. The list has bounded scrolling and an empty-results state.

The full site design inventory and proposed review order are in `docs/site-design-inventory.md`.

Chooser verification: browser tests passed for phone bottom alignment, title/type filtering, no results, choosing a moment, focus return, Escape, and a temporary 52-item sample list. Layouts checked at 320/390/1280 pixels. Axe scans passed for the open sheet and the review screen after strengthening metadata contrast. The full sample practice and audio regression checks also passed.

## Approved editorial navigation

- Header reads `talk | Current section`. The section label is noninteractive. The logo returns to Today.
- Menu has a long upper stroke and shorter lower stroke, right-aligned. It opens a full-page editorial index with the current section marked, four primary destinations (Today, Recordings, Learning, Progress), Connect and Settings, and a short Close action. No bottom tabs or extra breadcrumb row.
- Review uses a small back chevron beside the meeting metadata. Practice uses the same treatment beside its meeting or lesson name. Returns preserve selected moment and, on explicit contextual return, source-page scroll position. The sample recordings search also survives returns.
- A meeting practice remains under Recordings; a lesson launched from Learning remains under Learning. Direct practice links default to Learning; direct meeting links default to the Recordings parent.
- Closing the index does not route, rerender the exercise or discard a local retry. Sound mode remains available in the index and Settings, keeping the page header clear.
- The index destinations have lightweight, explicitly labelled sample previews so the navigation can be evaluated. Recordings contains the single sample meeting; Learning exposes the two sample activities. Progress and Connect explain their not-yet-connected status, and Settings exposes the actual prototype sound control and recording policy. These are not complete product integrations or newly approved detailed designs.
- No account, audio retention, backend, production product page or native app behavior changed.

Navigation validation covers all 12 preview routes at 320, 390 and 1280 pixels, two-bar geometry, source-specific returns, selected moment/filter preservation, index close and keyboard focus, and automated WCAG A/AA scans of pages and the open index. Original audio/practice and microphone lifecycle checks are also rerun after moving the sound control.

## Labelled return control

The return chevron now includes its visible destination and appears once below the main logo header, before any practice-step tabs. The label and URL share the same target: Home for Today, Learning for the lesson library, Recordings for the recording library, or Product standup for the sample meeting. Meeting/lesson metadata remains a separate line after the step indicator. This replaces the previous bare chevron beside metadata; it does not change the return destinations, selected moment, or source-page scroll behavior.

## Compact return cue (approved)

Following `design/concepts/compact-back.png`: the return link is a footnote-sized "‹ Destination" (14px, muted charcoal,
6×10px chevron) in a 24px row directly under the header, 4px above the practice steps. Pages with a return link use a
shorter header (54px phone, 64px desktop). An invisible extended hit area keeps it easy to tap without adding layout space.
Header + return + steps now take about 117px on a 390px phone, down from about 200px. Checked at 320, 390 and 1280px on
the practice and meeting review screens: no overflow, no page errors.
