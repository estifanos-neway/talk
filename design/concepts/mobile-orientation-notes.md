# Mobile orientation concept

Image-only proposal; app code and existing navigation remain unchanged. Built-in image generator, using the approved mobile master sheet and practice sheet as visual references. Exact prompt in `mobile-orientation-prompt.txt`.

## Three layers

- Global place: Today, Recordings, Learning and Progress as labelled bottom destinations. Active destination identifies the current area's ownership.
- Object context: a compact parent/name path identifies the meeting or lesson without competing with the editorial heading.
- Task position: Listen, Change and Retry identify the current practice step.

## Scenario shown

Today recommends a meeting. Opening it selects the Recordings destination (the recording's home) while “Back to Today” retains the actual entry point. Starting practice keeps the recording name and moment position, hides the global tabs during the focused task, and provides “Back to meeting”. This division between object location and entry history is a proposal to evaluate, not an already approved navigation behavior.

## Interaction decisions to resolve

- Preserve list filters, scroll, selected moment and entry point on return. A direct link without entry history falls back to the object's parent.
- Make the parent in the context path actionable if it is intended as navigation. Use a consistent link treatment; avoid decorative text that pretends to be a control.
- The generated Today recommendation includes a play icon. In implementation, opening a meeting and playing audio must remain distinct actions; no autoplay is implied by opening a meeting.
- Keep tap targets accessible, allow long meeting names to wrap/truncate with an accessible full name, and reserve device safe areas for bottom navigation.
- Define leaving a recording or unsaved task explicitly; do not silently lose a live recording or publish it. The existing prototype's local recording behavior is unchanged.
- Settings, account, connection and voice controls belong in the two-bar menu in this proposal.
- Desktop navigation adapts separately to the same information architecture.

The image is a composition study with sample data, not an exact UI or scoring specification. Review this navigation model before extending it to the rest of the master sheet.
