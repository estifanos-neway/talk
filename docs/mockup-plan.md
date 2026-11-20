# Talk interaction prototypes

Three standalone prototypes for review, before changing the product UI. Sample meetings, levels and feedback are fictional. No production data, analysis APIs or clip retention are used.

## Visual plan

Preserve the owner's Soft Sand `#F0E5DB`, Paper `#F8F2EC`, Mocha Green `#474329`, Ink `#2F2C1B`, Khaki `#C2B47A`, and accessible positive green `#44632C`. Bundle the app's Bricolage Grotesque and Figtree Latin fonts with their SIL Open Font Licenses; system fonts remain fallbacks.

Use three distinct compositions instead of three interchangeable dashboards:

```
The Climb              Replay Studio              Coach in Your Ear
intro | large ladder   intro | visual level       large listening visual
      | milestones     meeting waveform           one guided action
today's practice       selected moment + retry    short session steps
```

The ladder, meeting timeline and listening visual respectively carry each direction. Explanations stay short; target words remain visible. All three include a home, a meeting review, a complete practice sequence and an explorable level scale. Left alignment supports scanning; only the voice-led home centres its main action.

## Review against the brief

Keep the beige palette because it is an explicit owner choice. Avoid a score surrounded by identical metric cards: show concrete workplace milestones and position on a scale. Waveforms indicate sample meeting moments, not invented measurements. No proficiency increase follows a simulated drill. The voice-led view uses an abstract listening visual instead of an invented tutor portrait. Respect reduced motion and provide captions and a quiet option.

## Interaction contract

- Directions and screens have shareable URL fragments.
- Meeting pins select a sample clip; browser speech synthesis plays a clearly labelled reenactment, never claimed to be the user's recording.
- The guided sequence is listen, spot the issue, retry, compare, finish. A local microphone retry is optional; audio stays in browser memory and is discarded when leaving the screen. Example feedback is labelled as simulated and never presented as scoring the user's recording.
- Quiet mode stops narration and exposes the same content visually. Listening and speaking can both be skipped without penalty.
- The level scale is illustrative, with workplace descriptions rather than unsupported IELTS equivalence or a precise percentage to the next CEFR level.
- The upload interaction demonstrates selecting a video filename only; no file is uploaded or processed.
- Short-clip retention is a proposed dependency, not a changed setting. No real recordings are retained.

## Research caveats

The inherited report and notes are background, not independently verified evidence. Pooled subgroup effect sizes do not predict a particular learner's timeline or prove a five-week threshold. Competitor omissions are not proof no competitor offers a feature. These prototypes test the interaction ideas without making those claims to learners.

## Review and hosting

Entry point: `public/mockups/index.html`. These buildless files can be previewed independently with `python3 -m http.server 3105 --bind 127.0.0.1 --directory public`. They may be served under `/mockups/index.html` on the existing domain. Keep the production app's UI, API, database and audio policy unchanged.

## Validation

- JavaScript syntax check and repository ESLint pass.
- Playwright exercises all three complete practice flows, selecting and revealing meeting moments, the level dialog, a video filename preview, quiet mode, and a local microphone retry using a simulated device.
- Screenshots reviewed at desktop and phone sizes. All nine direction/screen combinations checked for horizontal overflow at 320px; phone views also checked at 390px.
- Coach narration dispatch and quiet-mode cancellation/suppression verified with a speech-synthesis test double. Audible browser voice quality needs review on the owner's device; no cloud speech service is called.
- Reduced-motion setting exercised. No runtime page errors in the main interaction checks.

Font files are copies of the Latin assets already used by Talk's Next.js build. The accompanying licenses come from the respective Google Fonts family directories: https://github.com/google/fonts/tree/main/ofl/bricolagegrotesque and https://github.com/google/fonts/tree/main/ofl/figtree.
