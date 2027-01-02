# Input, host loop and audio schedule

## Input

1. `src/main.ts` merges the devices into one source, the `PlayerInput` service: `mergeControls`
   (`src/sim/controls.ts`) over Ritmo's `Keyboard`, `Gamepad`, in mobile mode ([HUD](hud.md))
   `Touch`, and in a game with guns outside it the mouse (Ritmo's `Pointer`, `makeMouse` in
   `src/hud/aim.ts`) ([ADR 0017](../adr/0017-one-input-with-the-aim-in-metres.md)). Its snapshot
   holds every button action, held while any device holds it, `move`, one vector no longer than 1, y
   down the screen: the keys give it eight directions, a stick any direction and any length, and the
   `aim` ([The aim](#the-aim)). The gamepad lacks the `gas`, `brake` and steering buttons: `driveOf`
   reads its triggers and its stick from the snapshot's `devices` instead, for analog pedals.
2. `CaptureInput` (Ritmo's `InputCapture.system`) copies its snapshot into the `Input` resource
   at the start of each step.
3. Systems read `Input`: `move` for walking, `driveOf` for driving, `held` for sprint, handbrake and
   guard; `pressed` (once per press) for the action, grab, insult, turn, punch and heavy-punch
   controls (the turn ones through `TurnView`); `meleeOf` and `gunOf` for what the triggers do,
   which a gun in hand changes. No sim system reads `horn` or `lowHorn`: only the audio schedule
   does. `PlayerView` says when the device used last is a gamepad (`gamepad`), for the HUD's
   prompts.

`src/sim/controls.ts` is the only list of the controls and their bindings. Tests and replays use the
same path: `scripted` (`src/sim/testing-controls.ts`) merges the devices' scripted timelines in place
of the live ones, and what Ritmo's `Keyboard.recording` and `Gamepad.recording` record replays to the
same save.

### The aim

`Aim` is where a gun points, in metres east and north of the player at their own level, with the
view's yaw and whether a pointer or a stick says so. Only the host knows the camera, so it works the
point out each step (`aimOf` in `src/hud/aim.ts`, handed to `mergeControls`): while the mouse or the
keys were used last and the mouse has been over the canvas, the ground the picture drawn last shows
under the pointer (`groundAt`); else the way the aiming stick leans, turned with the view. The sim
finds what stands there ([Aiming](../gameplay/guns.md#aiming)).

`makeMouse` mends five things on the way to Ritmo's `Pointer`. A browser tells of a button that goes
down or up while another is held as a `pointermove`, which `Pointer` takes for a move alone, so the
left button would not fire while the right one holds the gun up: it is handed on as a `pointerdown`
or a `pointerup`. Off the page the buttons count as let go and the aim stays where it was. And a
button held as the map or the settings open must be pressed again (`letGo`), as a thumb on the
aiming stick must be put down again: `main.ts` reads the controls once as they open. And `Pointer`
counts the wheel in steps of 100 px, while one notch can scroll 4 px and a trackpad's flick 700: each
burst of wheel events, those nearer than 50 ms to the one before (`BURST`, TUNED, not measured on
real hardware) and turning the same way, is handed on as one step. macOS turns a wheel rolled with
Shift, the sprint key, into a sideways scroll, so with Shift held and no `deltaY` the way is
`deltaX`'s. With Ctrl or Cmd the wheel stays the browser's. `Pointer`
captures a held button, so the aim goes on over the minimap, and keeps the browser's menu off the
canvas; a right button let go over the minimap would still open it there, so a press that began on
the canvas opens none anywhere.

The guns' keys, R, 1–4 and 0, are the browser's with Ctrl or Cmd (reload the page, its full size, its
first tab), and Ritmo's `Keyboard` keeps a bound key from the browser whatever is held with it:
`keyHost` passes those presses by.

`src/hud/gunplay.ts` holds all of it for `main.ts`: the mouse and the aim, how far the view slides
([Aiming slides the view](render-camera.md#aiming-slides-the-view)), and the crosshair and the
corner ([The crosshair and the gun's corner](hud.md#the-crosshair-and-the-guns-corner)).

### The gamepad's menus

`src/hud/gamepad.ts` reads the pads a second time, once a frame and outside the sim's input, for what
the keys M and Esc and the pointer do: the title card, the map and the settings (`makePadMenus`; the
buttons are in [Controls](../controls.md#gamepad)). Select and Start go through `overlayFor`, the
rule `overlayKey` applies to M and Esc. The game's own pad reads through `padInPlay`: a button that
is down while the card, the map or the settings are up reads as up until it is let go and pressed
again, so the B that closes the settings grabs nobody. Its sticks read as at rest there too, since the
sim steps on behind the card. The menus follow the pad used last, each pad read on its own
(`Gamepad.pads`): when it disconnects, another still plugged in or not, the settings open if the
player's last input came from a gamepad and neither they nor the map are open. A stick or a trigger
held as the map opens moves it only once let go, as a stick held as the settings open steps only then.

A gamepad's buttons send the page no event, so only reading it hears one: `speaker.unlock` and the
title card's `dismiss` are called from there, and the loop does not [rest](#resting-the-loop) while
one is connected.

## Host loop

### The frame

`src/main.ts` drives everything from one `FixedLoop`: 60 Hz steps, at most 5 steps per frame, and
frames clamped to 0.25 s. Before the loop starts it ticks `setup`, holds the game clock, ticks the
`audio` schedule once, and draws the first frame (after the `render` schedule's first run, a task of
its own): a system reads the events published since its own last run, so a reader that has never run
would miss the first steps' `Impact`, `Honk`, `Cry`, `Skid`, `Lightning`, `Explosion`, `MeleeSound`,
`Shot` and `Whistle` events. Each animation frame it:

1. reads `PlayerView` once and runs the tile stream ([Tile streaming](tile-streaming.md)) for the
   player's pose after the last step: `stream.update(pose, extra, world.wanted())`, `extra` being
   `MAP.spawns.player` while the player is dead (`Respawn` brings them back there) or a dev
   teleport's goal. It then sets `waiting` while a tile the next step reads is not in memory
   (`!stream.ready(pose, extra)`; the start's tiles count only in the last second before the
   respawn, `PlayerView.respawnIn` ≤ 60 steps). This and the
   gamepad's menus ([The gamepad's menus](#the-gamepads-menus)), read right after, come before the
   pause check, so the tiles keep coming in, and the pad works, while the game is paused. A tile the stream gives up on (`gone`) puts the title card
   back up with a reload (`stopped` in `src/hud/title.ts`);
2. writes the loop's `alpha` (fraction of a step since the last one) into `RenderClock`;
3. ticks the `render` and `audio` schedules (`runtime.tick(render, audio)`); the render's `DrawSky`
   hands the sky host the clock, the weather, the steps' lightning and the cars and trains with
   lamps on, and its `FollowPlayer` hands the see-through cut the player as drawn;
4. moves and turns the camera from the `PlayerView` it read (this and step 1's tile wait and
   teleport stay in `main.ts`, not in modules of their own:
   [ADR 0001](../adr/0001-camera-and-teleport-stay-in-main.md));
5. draws the sky for the moved camera (`skyHost.draw`: light, shadows, fog, rain, bolts, night
   lights; see [The sky](render-sky.md#the-sky)), then writes the bodies that shade the lamps and the headlights
   (`actorShadows.update`, [Night lights and glow](render-sky.md#night-lights-and-glow));
6. streams the static world around the camera focus ([Rendering](render-schedule.md)), or builds all
   the view shows at once where the camera cut to it;
7. lays the blob shadows under the actors in view while the Shadows switch is Off
   ([Lights](render-sky.md#lights));
8. renders the pixel view, then updates the HUD with `PlayerView` and `SkyView`, in mobile
   mode the touch controls, and the gun's corner and crosshair.

### Pausing and waiting for tiles

The game is paused while the full map or the settings are open ([HUD](hud.md)) and while it is
`waiting`: the loop skips the sim's update and steps 2–7, and the sound is suspended, so nothing
reads a tile that is not there. `ready` is checked once a frame; at most 5 steps run before the next
check, moving the player a few metres (5 m at 60 m/s), well inside the 100 m between `STEP_REACH`
and `FROZEN_BEYOND`. After 300 ms of waiting the HUD shows "Loading map…" (`#hud-loading`,
`role="status"`, in the prompt's panel 120 px from the bottom, above the prompt). The stream asks for
every tile within 1 km, 400 m past what a step reads: 10 s of driving at 40 m/s. Measured in headless
Chrome (M-series Mac, the network throttled to 1.5 MB/s and 40 ms): a 2.9 km dev teleport showed the
hint at 354 ms and landed at 714 ms; with the tiles in the HTTP cache it took 172 ms, with no hint.

### Resting the loop

With the map or the settings open, a frame that leaves nothing to do is the last the page asks for:
the loop rests (`idle` in `main.ts`, `restingSource` in `src/hud/hud.ts`). Nothing is left once every
tile the player and the view need is in memory (`stream.settled()`) and no dev teleport waits to be
sent; while a tile is missing, offline too, or a gamepad is connected, whose buttons only a frame can
read, the frames go on. `frames.wake` sets the loop going
again, and does nothing while it runs:

- when the map or the settings open or close: a `MutationObserver` watches the attributes that say
  so (`hidden` on `#hud-map`, `open` on `#settings`), the ones `mapOpen` and `settings.open` read, so
  whatever closes them (a key, a tap, a button, a script) wakes the loop with no call of its own;
- when the view behind them changes (`redrawPaused`: a resize, a turned phone, another pixel ratio, a
  graphics change, a restored WebGL context), as it may need other tiles;
- at a dev teleport;
- when a gamepad is plugged in (`gamepadconnected`).

An overlay that is added to `paused` alone never lets the loop rest, which costs frames, not a stuck
game. The first frame after a wake reports 0 ms, as the loop's first does, so it steps nothing and
the next steps one frame's time, after a second at rest or an hour; the presses made meanwhile are
dropped, as a paused step drops them. A loop that stopped for good is not woken.

The full map's marker blinks by a timer (`BLINK` in `src/hud/worldmap.ts`) for the same reason: with
a CSS animation the page drew every frame of the screen by itself, though the loop rested.

Measured in production builds in headless Chrome (a 4-core container with no GPU; five 1 s samples of
each build, in turns; median and range):

| Per second paused | Main thread before | Main thread after | Frames asked for |
|---|---|---|---|
| Settings, 1280×720 | 33 ms (32–36) | 0.8 ms (0.8–2.1) | 59 → 0 |
| Full map, 1280×720 | 99 ms (99–102) | 4.5 ms (4.2–11) | 59 → 0 |
| Settings, phone profile, CPU slowed 4x | 123 ms (111–127) | 3.3 ms (2.0–7.6) | 59 → 0 |
| Full map, phone profile, CPU slowed 4x | 906 ms (840–931) | 40 ms (38–47) | 50 → 0 |

The closed map keeps its two canvases (24 MB at 844×390 with a pixel ratio of 3). Emptying them on
closing made the map take 335 ms (272–390) to open again against 259 (198–273) with the CPU slowed
4x, so they stay.

### A frame that fails

A frame that fails stops the game for good. Ritmo lets a throw through: `runtime.tick` rethrows a
system's throw after its rollback, `FixedLoop` catches neither `update` nor `render`, and a throw
from the tick source's callback skips its next `requestAnimationFrame`, which would leave the last
frame on screen with nothing said. So `startGuardedLoop` (`src/hud/hud.ts`) catches a throw from
any frame (a sim step, the `render` or `audio` schedule, the tile stream, the camera, the HUD) and
stops the animation frames; it treats the loop's own failures (`onFailure`: a failed update
`Result`, a bad tick) the same, and halts once whichever comes first. The halt suspends the sound
(`speaker.pause(true)`), hides "Loading map…" and puts the title card back with "Stopped", "The
game stopped: " and the error's message, and a reload (`crashed` in `src/hud/title.ts`, which logs
the error once). A tile that is `gone` already put the card up with its own reason; a halt after
it keeps that reason and only logs. Once stopped, no key, click or tap hides the card (`titleReady`
ignores them while "Press any key" is hidden) and a resize redraws nothing. The first frame, drawn
before the loop starts, fails onto the start-up card instead ([Start-up](start-up.md), step 6).

### The seed and the start

The seed comes from `?seed=N`, or a random 32-bit number.

A new game starts today, on the browser's local date, at 08:00 in Rome:
`start = utcFromRome(daysFromCivil(year, month, day) · DAY + 8 h)`, from the sim's calendar
(`src/sim/sky/calendar.ts`), which keeps Rome's summer time. The clock stands still behind the title
card, so the player starts at 08:00 however long the card stays up: right after `setup`,
`holdClock` (`src/hud/title.ts`) sends `SetClock { rate: 0 }`, and `titleReady` calls the release
it returns when the card hides, which sends `{ rate: 1 }`. Only the clock waits: traffic, people and
animals move on behind the card. `title.test.ts` wires it as `main.ts` does: after 300 steps on the
card the clock reads `DEFAULT_START` and the HUD 08:00, and 60 steps after the card goes it reads
`DEFAULT_START + 60` at rate 1.

## Audio

The audio schedule (`src/audio/index.ts`) is host code beside render. Its one system,
`Lunigiana/Hear`, reads the player, the vehicles that run, move or burn (with the revs and load the
sim's drivetrain gives for their `Chassis`, speed, pedal and `Damage` at the `Time` step, and
whether their wheels are down), the people on foot (who they are, their mood, who they walk with
and their `Footing`, the player's the ears' on foot), the animals (on theirs too),
every train car by car (its power packs' revs and load from `trainRevs`, its brakes, its cab and
which cars stand in a tunnel), the `LevelCrossings` (whose bells ring, by
`crossingAt`), the `Impact`, `Skid`, `Honk`, `Cry`, `Lightning`, `Explosion`, `Whistle`, `Shot`
and `MeleeSound` events (a
hit with a train in it rewritten as bodies the director knows, `railImpact`), the horn controls, the
view's yaw as drawn (the `DrawnView` service, the camera's swing a frame behind: the stereo image
turns with the screen), the game clock (the Rome day, the time of day
and the sun's elevation, `skyAt`), a copy of the `Weather` and what the `Rivers` carry
(`specificDischarge`), and hands them as plain `Heard` data to the `Audio` service. `main.ts`
provides the director (`src/audio/director`, plain TypeScript), which works out the weather at the
ears with the sim's `conditionsAt`, runs the outdoor acoustics, holds each thunder until its sound
arrives, and drives the Web Audio speaker
(`src/audio/speaker.ts`) and its synths (`src/audio/synth`). Talk, animal calls, explosions
and thunder, which are new every time, are rendered in a worker (`src/audio/sound-worker.ts`,
[The sound worker](../audio/host.md#the-sound-worker)), or on the page where there is none. The speaker
starts its AudioContext on the first key, click or tap once it exists (made during the last loading
steps, so normally the one that dismisses the title card), or on a gamepad button where the browser
counts one as a user gesture, and suspends it while the full map or the
settings are open or the tab is hidden. In dev builds `gta.audio` exposes the speaker, its output
level and the context. Everything else is in [audio.md](../audio.md).
