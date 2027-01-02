---
status: accepted (2026-12-31)
---

# Aiming slides the view, inside the 90 m the spawns keep clear

A sniper rifle reaches 80 m and the view on foot shows about 30 m each way. We decided that holding the aim slides the view toward the crosshair at the same zoom, stopped where its farthest corner would show ground over 90 m from the player (`VIEW_REACH`), so nobody appears in sight and no spawn distance moves. The slide is composed in `draw` in `src/main.ts` with the look-ahead, as [ADR 0001](0001-camera-and-teleport-stay-in-main.md) keeps the camera there: it is one more offset of the same camera, not a second one.

## Considered

- **Zoom out**: a person would shrink to half their texels just when the player aims at them.
- **Shorten the ranges to the view**: every class would reach about the same.
- **Raise `VIEW_REACH`**: people and traffic would spawn farther off, thinner on screen for the same count.
