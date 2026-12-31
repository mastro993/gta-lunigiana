---
status: accepted (2026-12-31)
---

# Every device feeds one input, and the aim reaches the sim in metres

Touch pressed the keyboard's keys, so it walked in eight directions, and nothing read a mouse or a gamepad. We decided that the keyboard with the mouse, the gamepad and the touch screen are merged by Ritmo's `Controls` into one snapshot of buttons, a movement vector and an aim. The host turns a pointer or a stick into the aim, a point in metres from the player with the view's yaw, because only the host knows the camera; the sim finds what lies under it. Tests and replays script the same snapshot.

## Considered

- **Keep touch as fake keys and add an aim beside them**: two ways in, and no light push or free direction on any stick.
- **The aim in screen pixels**: a replay would depend on the window's size and on the camera's easing.
- **The host picks the target**: the sim could not check it, and a replay would need the render.
