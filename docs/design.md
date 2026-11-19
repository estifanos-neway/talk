# Talk design notes

**Subject**: a personal speaking coach that listens to your meetings. **Audience**: working professionals, often speaking English as a second language, who want to sound clear and confident. **Primary job of the app**: show where you stand and what to practise next at a glance, then let you practise right there.

## Tokens

| Name | Hex | Use |
|---|---|---|
| Sky | `#DCEEFF` | page background: bright, own colour, not white |
| Paper | `#F6FAFF` | raised surfaces (panels, bubbles) |
| Ink | `#17184A` | text; deep ultramarine-navy instead of black |
| Ultramarine | `#3B3BF0` | brand, primary actions, "you" in conversations |
| Marigold | `#FFC23D` | energy: streak, goal progress, highlights |
| Mint `#0E9F6E` / Amber `#E07B00` / Rose `#E3416A` | | score bands: good / getting there / needs work |

**Type**: Bricolage Grotesque for display and numbers (its variable width and optical size give headlines a spoken, characterful feel); Figtree for body. No monospace, no all-caps labels.

## Signature element

The **voiceprint**: a radial burst of rounded bars, one per skill, around your overall score, like a sound wave seen from above. Bar length is the score, colour is the band. Hovering or focusing a bar shows that skill's score, trend and what to do about it. It draws in once on page load; that is the only automatic motion.

## Layout

```
talk   Today  Lessons  Recordings  Desktop app          [Practise now]
┌──────────────────────────────┬───────────────────┐
│ You're speaking at B1        │    voiceprint      │
│ 64 overall, +5 this week     │   (interactive)    │
│ selected skill: detail       │                    │
└──────────────────────────────┴───────────────────┘
███ Next up: lesson title, why ████████ [Start lesson] ███  (solid ultramarine)
Goals (meters, marigold fill)       From your meetings (they asked / you said / try)
Sounds to practise (chips)          Recent recordings
```

Left aligned throughout. Hierarchy comes from colour blocks and scale, not identical cards with shadows. Radii vary by role: pills for actions and chips, large radius for the hero and bubbles, small for rows.

## Principles

- Every number has a next action next to it.
- Conversations look like conversations (bubbles), because that's how people remember meetings.
- Practice is one tap away from any lesson or weak sound.

## Tried / notes

- v1 (Phase 1): neutral grey cards with blue accent; read as a generic dashboard. Replaced by this direction.
