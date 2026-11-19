# Talk design notes

**Subject**: a personal speaking coach that listens to your meetings. **Audience**: working professionals, often speaking English as a second language, who want to sound clear and confident. **Primary job of the app**: show where you stand and what to practise next at a glance, then let you practise right there.

## Tokens

Palette chosen by the owner: **Soft Sand** and **Mocha Green**, plus muted, warm score colours.

| Token (role) | Hex | Use |
|---|---|---|
| sky (page) | `#F0E5DB` | Soft Sand: page background |
| paper | `#F8F2EC` | raised surfaces (panels, bubbles) |
| ultra (brand) | `#474329` | Mocha Green: primary actions, "you" in conversations, the Next-up block |
| ink | `#2F2C1B` | text: mocha, deepened for reading |
| marigold (highlight) | `#C2B47A` | khaki: goal progress, highlights |
| mint / amber / rose | `#5B7A3A` / `#A8711F` / `#A5402E` | score bands: strong / getting there / needs work |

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

- v1 (Phase 1): neutral grey cards with blue accent; read as a generic dashboard.
- v2: sky blue + ultramarine + marigold.
- v3 (current): owner's Soft Sand + Mocha Green. Token names kept from v2 (they describe roles now, not hues).
