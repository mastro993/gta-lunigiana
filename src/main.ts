/// <reference types="vite/client" />
/**
 * Browser host (imported by `boot.ts` once the global map and the tiles round the start are in):
 * makes the streamed world and the pixel view, the tile stream (`stream.ts`), the runtime with the
 * player's controls, the render registries (trains included), the effects (the tyre marks and smoke,
 * the level crossings' arms and lights) and the audio director, and drives everything from one
 * FixedLoop: fixed sim steps, then once per animation frame the tile stream, the render and audio
 * schedules, the camera, world streaming, the frame and the HUD. While the full map (M) or the
 * settings (Esc) are open, or a tile the next step reads is still downloading, both are skipped and
 * the sound is suspended: the game is paused (the tiles keep coming), and with nothing left to do
 * the loop rests until something changes (`idle`). A frame that throws, or a loop failure, stops the
 * loop for good and puts the title card back with the error and a reload (`startGuardedLoop`,
 * `crashed`). The build runs in steps the title card names; the card says "Press any key" once the
 * first frame is drawn, and the game clock stands still until it goes. The keyboard with the mouse, the gamepad and,
 * in mobile mode (index.html), the touch controls are merged into one input; the gamepad also works
 * the card, the map and the settings. Guns are in dev builds only (`GUNPLAY`): there the mouse, the
 * pointer's or the stick's `Aim`, the crosshair, the corner and the view's slide toward the aim come in too.
 *
 * @module main
 */
import { type FixedLoop, Result } from "@typeonce/ritmo"
import { BrowserHostClock, BrowserTickSource, Gamepad, Keyboard } from "@typeonce/ritmo-browser"
import { Vec2 } from "@typeonce/ritmo-math"
import { BasicShadowMap, Scene, Vector3, WebGLRenderer } from "three"

import { makeDirector } from "./audio/director/index.ts"
import { Audio, audio, DrawnView } from "./audio/index.ts"
import { makeSpeaker } from "./audio/speaker.ts"
import { shotsWith, VOICES } from "./audio/synth/tables.ts"
import { handedOver } from "./handover.ts"
import { makeCombatCaptions } from "./hud/combat-captions.ts"
import { makePadMenus, menuBindings, padHost, padInPlay } from "./hud/gamepad.ts"
import { makeGraphicsStore } from "./hud/graphics.ts"
import { makeGunplay } from "./hud/gunplay.ts"
import { makeHandlingStore } from "./hud/handling.ts"
import { makeHud, pausable, restingSource, routeOverlayKeys, startGuardedLoop } from "./hud/hud.ts"
import { makeSettings } from "./hud/settings.ts"
import { makeSkyStore } from "./hud/sky.ts"
import { crashed, element, holdClock, step, stopped, titleReady } from "./hud/title.ts"
import { holdLandscape, makeTouchControls } from "./hud/touch.ts"
import { makeTrainStore } from "./hud/trains.ts"
import { mapForSearch } from "./maps.ts"
import { ActorShadows } from "./render/actor-shadows.ts"
import { Blobs } from "./render/blobs.ts"
import { applyGraphics } from "./render/graphics.ts"
import { yOf } from "./render/ground.ts"
import {
  Animals,
  blend,
  Crossings,
  Cut,
  Effects,
  makeEffects,
  makeRegistries,
  People,
  render,
  RenderClock,
  Sky,
  Trains,
  Vehicles,
} from "./render/index.ts"
import { PixelView, viewAxes, viewHeightFor, WIDEST_VIEW } from "./render/pipeline.ts"
import { SeeThrough } from "./render/see-through-host.ts"
import { DETAIL_UNIFORMS } from "./render/sky/detail.ts"
import { SkyHost } from "./render/sky/host.ts"
import { SKY_UNIFORMS } from "./render/sky/uniforms.ts"
import { standIns } from "./render/stand-ins.ts"
import { type Swing, swingView } from "./render/swing.ts"
import { restoreTreeModels } from "./render/tree-models.ts"
import { World } from "./render/world.ts"
import { clearSpot } from "./sim/body.ts"
import { keyBindings, mergeControls, padBindings } from "./sim/controls.ts"
import type { Gun } from "./sim/guns.ts"
import {
  Game,
  BreachesView,
  GiveGun,
  HandlingView,
  makeRuntime,
  PlayerInput,
  PlayerView,
  type PlayerViewModel,
  SetClock,
  SetHandling,
  SetPlayer,
  SetTrains,
  SetWeather,
  setup,
  SkyView,
  STEP,
  TrafficView,
  TrainView,
  update,
} from "./sim/index.ts"
import { coarseHeightAt } from "./sim/map/coarse.ts"
import { heightAt, MAP } from "./sim/map/index.ts"
import {
  dropTile,
  isResidentAt,
  provideTile,
  residentTiles,
  STEP_REACH,
  tilesOver,
} from "./sim/map/tiles.ts"
import { DAY, daysFromCivil, utcFromRome } from "./sim/sky/calendar.ts"
import { LOOK_AHEAD, QUARTER } from "./sim/view.ts"
import { yielded } from "./slices.ts"
import { makeTileStream } from "./stream.ts"
import { decodeInWorker } from "./tile-decoder.ts"

const canvas = document.querySelector<HTMLCanvasElement>("#game")
if (canvas === null) throw new Error("index.html lacks canvas#game")

/** Whether the game has guns: hidden from players until they are done (#409). */
const GUNPLAY = import.meta.env.DEV

const renderer = new WebGLRenderer({
  canvas,
  antialias: false,
  powerPreference: "high-performance",
})
renderer.shadowMap.enabled = true
renderer.shadowMap.type = BasicShadowMap
renderer.info.autoReset = false // three renders per frame (scene, post, present): reset once per frame instead

const scene = new Scene()
// The sun (the moon at night) on its real arc, fixed in the sky, the sky light, the weather and the night lights: every light
// and weather mesh is made here, before the first frame compiles the shaders (the clear colour too is the sky's, each frame).
const skyHost = new SkyHost(scene, { reduced: () => reduceMotion.matches })
// boot.ts imported this module while the start's tiles downloaded: the rest reads them, and the plan of their chunks.
await handedOver
await step(document, "Planting trees", 0.86)
// A new game starts today (the browser's local date) at 08:00 in Rome.
const today = new Date()
const start = utcFromRome(
  daysFromCivil(today.getFullYear(), today.getMonth() + 1, today.getDate()) * DAY + 8 * 3600,
)
const world = new World(scene)
// A lost context takes every buffer with it, and a restored one uploads every geometry again, after three re-creates its
// state. The world's chunks and the tree models dropped their arrays on their first upload: the world drops every chunk,
// which builds again (at once on the restore, `buildView` below), and the models, which every chunk shares, get their
// arrays back.
canvas.addEventListener("webglcontextlost", () => world.contextLost())
canvas.addEventListener("webglcontextrestored", restoreTreeModels)
// The tiles boot.ts handed over cover the start; from here on the stream brings them in round the player and the view.
for (const key of residentTiles()) {
  world.tileProvided(key)
  await yielded()
}
const stream = makeTileStream({
  url: mapForSearch(location.search).tileUrl,
  over: tilesOver,
  resident: residentTiles,
  provide: provideTile,
  decode: decodeInWorker(),
  drop: dropTile,
  reach: STEP_REACH,
  onProvided: (key) => world.tileProvided(key),
  onDropped: (key) => world.tileDropped(key),
})
await step(document, "Waking the valley", 0.92)
// Before the pixel-ratio listener below, which repaints the maps.
const hud = makeHud(document, () => reduceMotion.matches)

const view = new PixelView(renderer)
/** Screen metres from the view's centre to its corner at the widest zoom: what streaming must cover. */
const reach = () => ((Math.hypot(view.view.x, view.view.y) / 2) * WIDEST_VIEW) / view.view.y
/** Milliseconds per frame spent building chunks, one step of a build past it at most. */
const STREAM_BUDGET_MS = 4
/** Milliseconds of chunks built between two pauses while the first view is made (the start's tasks stay short). */
const FIRST_VIEW_SLICE_MS = 40
/**
 * Builds every missing chunk the view shows, and lays every missing ground cover, at once, with no budget, where no frame
 * streams them in: behind the paused settings (where the Ground cover switch turns on), and when a restored WebGL context
 * draws first after its loss dropped every chunk (`World.contextLost`).
 */
const buildView = (): void => {
  world.update(view.focus, view.yaw, reach(), Infinity)
}
// The page's box, not the window: a phone held upright lays the page out sideways (hud.css).
const resize = () =>
  view.resize(document.body.clientWidth, document.body.clientHeight, devicePixelRatio)
resize()
/** A resize clears the canvas, and behind the settings nothing is drawn: draw the frozen scene again (set once the settings exist). */
let redrawPaused = (): void => {}
addEventListener("resize", () => {
  resize()
  redrawPaused()
})
// Moving the window to a screen with another pixel ratio fires no resize.
let dpr = matchMedia(`(resolution: ${devicePixelRatio}dppx)`)
const onDpr = () => {
  resize()
  redrawPaused()
  hud.repaintMap()
  dpr = matchMedia(`(resolution: ${devicePixelRatio}dppx)`)
  dpr.addEventListener("change", onDpr, { once: true })
}
dpr.addEventListener("change", onDpr, { once: true })

// Each piece of the start below is a task of its own: the runtime's making and setup are over 100 ms apiece on a phone.
await yielded()
const touch = document.documentElement.classList.contains("touch")
  ? makeTouchControls(document, canvas, () => covered())
  : undefined
const guns = makeGunplay(document, canvas, view, { playable: GUNPLAY, mouse: touch === undefined })
const title = element(document, "title")
const overlays = () => ({ title: !title.hidden, map: hud.mapOpen(), settings: settings.open() })
/** Whether the title card, the map or the settings lie over the game. */
const covered = () => Object.values(overlays()).some(Boolean)
const pads = padHost(window)
const controls = mergeControls({
  keyboard: Keyboard.actions(guns.keys, keyBindings),
  gamepad: Gamepad.actions(padInPlay(pads, covered), padBindings),
  ...(touch === undefined ? {} : { touch: touch.touch }),
  ...guns.devices,
})
const renderClock = { alpha: 0 }
const { people, animals, vehicles, trains } = makeRegistries(scene)
// The ambient life's fireflies glow steadily for a player who asks for less motion.
const effects = makeEffects(scene, { reduced: () => reduceMotion.matches, yaw: () => view.yaw })
// The blob shadows under the actors, drawn while the graphics settings' Shadows is Off.
const blobs = new Blobs(scene, { people, animals, vehicles })
// The shadows the actors cast in the lamps' and the headlights' light, once the sky host has placed the lights.
const actorShadows = new ActorShadows({ people, animals, vehicles, trains })
// What keeps the player in sight: the see-through cut while the world hides them, and the cut earth while they are in a tunnel.
const cut = new SeeThrough(
  view,
  () => reduceMotion.matches,
  () => skyHost.season,
  () => world.down,
)
scene.add(cut.underground.earth)
// The recorded gunshots, in a game with guns only: the production build holds none of their files.
const gunTakes = GUNPLAY ? (await import("./audio/samples/takes.ts")).GUN_TAKES : {}
// The speaker starts its AudioContext on the first key, click or tap from here on: pressed while loading, or the one that dismisses the title card.
const speaker = makeSpeaker(window, VOICES, shotsWith(gunTakes))
// Read localStorage on demand: access itself can throw where storage is blocked.
const storage = {
  getItem: (key: string) => localStorage.getItem(key),
  setItem: (key: string, value: string) => localStorage.setItem(key, value),
}
const captions = makeCombatCaptions(document, storage, speaker.now)
const director = makeDirector(speaker, { combatCaption: captions.show })
await yielded()
const made = makeRuntime({
  // `?seed=123` replays a world; otherwise every load is a new one.
  seed:
    Number(
      new URLSearchParams(location.search).get("seed") ?? Math.floor(Math.random() * 2 ** 32),
    ) >>> 0,
  start,
  gunplay: GUNPLAY,
  services: Game.Runtime.services(
    Game.Runtime.service(PlayerInput, controls),
    Game.Runtime.service(People, people),
    Game.Runtime.service(Animals, animals),
    Game.Runtime.service(Vehicles, vehicles),
    Game.Runtime.service(Trains, trains),
    Game.Runtime.service(RenderClock, renderClock),
    Game.Runtime.service(Effects, effects),
    Game.Runtime.service(Crossings, effects.crossings),
    Game.Runtime.service(Sky, skyHost),
    Game.Runtime.service(Cut, cut),
    Game.Runtime.service(Audio, director),
    // The view as drawn last frame: the listener turns with the camera's swing, a frame behind.
    Game.Runtime.service(DrawnView, view),
  ),
  ...(import.meta.env.DEV ? { debug: { hostClock: BrowserHostClock.make(window) } } : {}),
})
if (!made.ok) throw new Error(`runtime: ${JSON.stringify(made.error)}`)
const runtime = made.value
await yielded()
const ready = runtime.tick(setup)
if (!ready.ok) throw new Error(`setup: ${JSON.stringify(ready.error)}`)
// The game clock stands still behind the title card (the traffic and the people move on), so the game starts at 08:00 when the
// player dismisses it: `titleReady` below runs the clock again.
const play = holdClock((request) => runtime.send(SetClock, request))
// The player's handling, set from the settings and the dev debug menu; it sets the stored choice now, which waits for
// ApplyHandling's first run in the first update. UI events and this call run between ticks, never inside one, so `send` is safe there.
const handling = makeHandlingStore({
  read: () => runtime.inspect(HandlingView),
  set: (key, value) => runtime.send(SetHandling, { key, value }),
  storage,
})
// The player's graphics, applied to the sky host, the blob shadows, the post pass, the lit materials,
// the bloom, the wheels' trails, the world's ground cover and the ambient life now and on every
// change, which the frame behind the open settings shows at once (`redrawPaused`). A first launch starts at Medium in
// mobile mode (a coarse pointer), else High.
const graphics = makeGraphicsStore({
  device: touch === undefined ? "high" : "medium",
  storage,
  apply: (switches) => {
    applyGraphics(switches, {
      sky: skyHost,
      blobs,
      depthEffects: view.depthEffects,
      reflections: view.reflections,
      splashes: view.splashes,
      post: view.post,
      surfaceDetail: DETAIL_UNIFORMS.uSurfaceDetail,
      shine: SKY_UNIFORMS.uShine,
      bloom: view.bloom,
      trails: effects.trails,
      cold: effects.cold,
      world,
      life: effects.life,
    })
    redrawPaused()
  },
})
const settings = makeSettings(document, handling, graphics)
/** What M, Esc and the gamepad's Select and Start do. */
const routes = {
  open: overlays,
  toggleMap: hud.toggleMap,
  closeMap: hud.closeMap,
  toggleSettings: settings.toggle,
}
/** Hides the title card, set once the card can go. */
let dismissTitle = (): void => {}
const menus = makePadMenus(Gamepad.pads(pads, menuBindings, 4), {
  ...routes,
  // hud.css shows the gamepad's hints in place of the keys'.
  hints: (gamepad) => document.documentElement.classList.toggle("gamepad", gamepad),
  pressed: speaker.unlock,
  play: () => dismissTitle(),
  settings,
  map: { pan: hud.panMap, zoom: hud.zoomMap },
})
/**
 * Whether a tile the next step reads is not in memory yet, set each animation frame after the
 * stream's update. Not at the start: boot.ts handed over every tile within `NEAR` of it, more than
 * a step reads.
 */
let waiting = false
/** Whether the game stopped for good: a tile it needs will never come (`stream.gone`), or a frame threw. */
let lost = false
/** The full map and the settings pause the game, and so does a missing tile. */
const paused = () => hud.mapOpen() || settings.open() || waiting
/**
 * Whether the next frame would do nothing: the map or the settings are open, every tile the player
 * and the view need is in memory, and no dev teleport waits to be sent. The loop then rests until
 * `frames.wake`, called when either opens or closes, when the view behind them changes, at each
 * teleport and when a gamepad is plugged in: its buttons send no event, so while there is one the
 * frames go on, to read it.
 */
const idle = (): boolean =>
  (hud.mapOpen() || settings.open()) &&
  !menus.connected() &&
  stream.settled() &&
  (jump === undefined || jump.sent)
// The keys and touches of the time at rest are dropped on waking, as `pausable` drops a paused step's.
const frames = restingSource(BrowserTickSource.make(window), idle, () => controls.snapshot())
// The attributes `mapOpen` and `open` read: whatever opens or closes the map or the settings wakes the loop.
const opened = new MutationObserver(() => {
  // A mouse button held as they open must be pressed again, and a thumb on a stick put down again.
  guns.letGo()
  if (covered()) controls.snapshot()
  frames.wake()
})
opened.observe(element(document, "hud-map"), { attributeFilter: ["hidden"] })
opened.observe(element(document, "settings"), { attributeFilter: ["open"] })
window.addEventListener("gamepadconnected", frames.wake)
// The sky host's draw again too (with the sim paused it repeats the last frame's light), so a graphics change shows, and
// first the view's missing chunks, which no frame streams in while the game is paused.
redrawPaused = () => {
  // The view may need other tiles now, which the loop's next frame asks for.
  frames.wake()
  if (lost || !settings.open()) return
  buildView()
  skyHost.draw(view, renderer)
  actorShadows.update(view.focus, skyHost.lit())
  blobs.update(view)
  view.render(scene)
}
// Before the first update: the audio system starts reading the Impact, Honk and Skid events from here on.
const listening = runtime.tick(audio)
if (!listening.ok) throw new Error(`audio: ${JSON.stringify(listening.error)}`)
await step(document, "Building the first view", 0.97)
// Build everything the first frame shows now, so nothing pops in at the start.
const spawn = runtime.inspect(PlayerView)
if (spawn !== undefined) {
  const at = new Vector3(spawn.pose.x, yOf(spawn.z), -spawn.pose.y)
  // A slice of chunks at a time, nearest first as one pass would, until none is missing.
  while (world.update(at, spawn.turns * QUARTER, reach(), FIRST_VIEW_SLICE_MS) > 0) await yielded()
}

/** `zoom` is the view's height the player's mode asks for (`viewHeightFor`), m, and `height` the one shown, easing toward it. */
const camera = {
  x: 0,
  y: 0,
  elevation: 0,
  placed: false,
  zoom: viewHeightFor(undefined, 0),
  height: viewHeightFor(undefined, 0),
  /** Whether the last frame slid toward an aim. */
  slid: false,
}
/** The camera trails the player by at most about 26 m (its lead and its easing); farther than this (m) the player jumped. */
const CUT_BEYOND = 200
let swing: Swing = { yaw: view.yaw, rate: 0, by: "keys", seat: 0 }
// The view swings through each quarter turn and follows the car, or jumps when the player asks for less motion.
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)")

/**
 * Draws the frame for `player` (the PlayerView before the render tick, which changes no world state).
 * `ticked`: the render and audio schedules already ran for this frame (the first frame's run is a
 * task of its own).
 */
const draw = (
  frame: FixedLoop.Frame,
  player: PlayerViewModel | undefined,
  ticked = false,
): void => {
  renderer.info.reset()
  renderClock.alpha = frame.alpha
  if (!ticked) {
    const drawn = runtime.tick(render, audio)
    if (!drawn.ok) console.error("render", drawn.error)
  }
  captions.update()
  if (player === undefined) return
  const { x, y, angle } = blend(player.prev, player.pose, frame.alpha)
  // After a jump (the respawn, a teleport) the camera cuts to the player instead of gliding over tiles no longer in memory.
  if (Math.hypot(x - camera.x, y - camera.y) > CUT_BEYOND) camera.placed = false
  const slide = guns.slide(player)
  // Look ahead along the velocity, not the pose change: getting in or out hops the pose a door's width.
  const lead =
    slide ?? Vec2.clampLength(Vec2.scale(player.velocity, LOOK_AHEAD.seconds), LOOK_AHEAD.max)
  const dt = frame.elapsedSeconds
  // Held or let go, the gun slides the view as gently as it looks ahead, and at once for a player who asks for less motion.
  const jumps = reduceMotion.matches && (slide !== undefined || camera.slid)
  camera.slid = slide !== undefined
  const ease = camera.placed && !jumps ? 1 - Math.exp(-5 * dt) : 1
  camera.x += (x + lead.x - camera.x) * ease
  camera.y += (y + lead.y - camera.y) * ease
  // The ground on the player's level as the sim has it (their footing, their car's wheels, a train's rail head), never the
  // highest level there: after a jump under a bridge, the road, not the deck.
  camera.elevation += (yOf(player.z) - camera.elevation) * ease
  view.focus.set(camera.x, camera.elevation, -camera.y)
  swing = swingView(
    swing,
    player.turns,
    // The step the player gets in, PrevPose is still where they stood: land on the car's own heading.
    player.mode === "driving" ? (swing.by === "car" ? angle : player.pose.angle) : undefined,
    dt,
    !camera.placed || reduceMotion.matches,
  )
  view.yaw = swing.yaw
  // A blast near the player knocks the view, unless they ask for less motion: after the focus is set, so the camera itself never drifts.
  if (!reduceMotion.matches) {
    const [across, up] = effects.blasts.shake(x, -y),
      axes = viewAxes(view.yaw)
    view.focus.addScaledVector(axes.right, across).addScaledVector(axes.up, up)
  }
  const zoom = (camera.zoom = viewHeightFor(player.vehicle?.speed, camera.zoom))
  camera.height +=
    Math.abs(zoom - camera.height) < 0.01
      ? zoom - camera.height
      : (zoom - camera.height) * (1 - Math.exp(-3 * dt))
  // From the picture's own height, so a resize shows the same metres at once.
  view.texelsPerMetre = view.view.y / camera.height
  skyHost.draw(view, renderer)
  actorShadows.update(view.focus, skyHost.lit())
  const broken = runtime.inspect(BreachesView)
  world.breach(broken.breaches, (broken.step + frame.alpha) * STEP.dt)
  // Where the camera cuts to, everything the view shows is there at once: nothing of it was in view to build ahead of.
  world.update(view.focus, view.yaw, reach(), camera.placed ? STREAM_BUDGET_MS : Infinity)
  camera.placed = true
  blobs.update(view)
  view.render(scene)
  hud.update(player, x, y, angle, view.yaw, runtime.inspect(SkyView), dt)
  touch?.draw(player)
  guns.draw(player, { x, y }, effects.gunfire.struck())
}

// The first frame here, shader compiles included: one that throws fails start-up on the card
// (boot.ts) with the step's name, where in the loop it would only say the game stopped. It also
// starts the render schedule reading Skid events before the first update. Every program the game
// draws is compiled first, at once, for the view's target: the scene's (the night lights and weather
// meshes included) and the stand-ins' (rivers, trees, glow, cars), so none compiles mid-game.
const warm = standIns()
view.compile(scene, warm.group)
warm.dispose()
// The render schedule's first run makes a node for every actor in view: a task of its own, before the frame it belongs to.
await yielded()
const first = { elapsedSeconds: 0, fixedSteps: 0, alpha: 0, droppedSeconds: 0 }
const rendered = runtime.tick(render, audio)
if (!rendered.ok) throw new Error(`render: ${JSON.stringify(rendered.error)}`)
await yielded()
draw(first, runtime.inspect(PlayerView), true)
// From the first frame on (before it, the first view's build above makes every chunk), a restored context's first frame
// draws the whole view, in play and paused: every chunk the loss dropped is built at once, after the tree models get their
// arrays back, and the frame behind the open settings is drawn again, as a lost context's canvas is blank.
canvas.addEventListener("webglcontextrestored", () => {
  buildView()
  redrawPaused()
})
// Keys pressed while loading arrive during the steps: drop their presses (held keys stay held).
controls.snapshot()
/**
 * A dev teleport (`gta.teleport`, a click on the full map) waiting for its tiles: once they are in
 * memory its goal moves to the nearest spot clear of every structure (`clearSpot`), and once that
 * spot's tiles are in too it is sent; forgotten once the player stands there, or when no spot is clear.
 */
let jump:
  | {
      readonly x: number
      readonly y: number
      readonly angle: number
      readonly clear: boolean
      sent: boolean
    }
  | undefined
/** Since when (ms) the game has waited for a tile; "Loading map…" shows once it is longer than `HINT_MS`. */
let stalled: number | undefined
const HINT_MS = 300
/** Steps before the respawn from which the game waits for the start's tiles (1 s); before that they only download. */
const RESPAWN_WAIT = 60
/**
 * Runs the tile stream for the player as the last step left them and sets `waiting`. The tiles
 * round the start come in too while the player is dead (the respawn puts them there), and the game
 * waits for them only in the last second before it; the tiles round a dev teleport's goal come in
 * until the player is there.
 */
const follow = (player: PlayerViewModel): void => {
  const { pose } = player,
    dead = player.mode === "dead"
  const extra = dead ? MAP.spawns.player : jump
  stream.update(pose, extra, world.wanted())
  waiting = !stream.ready(pose, dead && (player.respawnIn ?? 0) > RESPAWN_WAIT ? undefined : extra)
  if (waiting && !lost && stream.gone().length > 0) {
    lost = true
    stopped(
      document,
      `The map changed since this page loaded (tile ${stream.gone()[0]} is gone): reload to play on.`,
    )
  }
  const now = performance.now()
  stalled = waiting ? (stalled ?? now) : undefined
  hud.loadingMap(!lost && stalled !== undefined && now - stalled > HINT_MS)
  if (jump === undefined || dead) return
  if (!jump.sent && !waiting) {
    if (!jump.clear) {
      const spot = clearSpot(jump, player.vehicle?.model)
      if (spot === undefined) console.warn("teleport: nowhere clear near", jump)
      jump =
        spot === undefined ? undefined : { ...spot, angle: jump.angle, clear: true, sent: false }
    }
    // Sent at once when the spot's tiles are in (as a step there reads them), else once they come.
    if (jump !== undefined && stream.ready(pose, jump)) {
      runtime.send(SetPlayer, { x: jump.x, y: jump.y, angle: jump.angle })
      jump.sent = true
    }
  } else if (jump.sent && Math.hypot(pose.x - jump.x, pose.y - jump.y) < 2) jump = undefined
}
const loop = startGuardedLoop(
  {
    source: frames.source,
    step: STEP,
    maxFrameSeconds: 0.25,
    maxStepsPerFrame: 5,
    update: pausable(paused, controls, () => runtime.tick(update), Result.success(undefined)),
    // Paused, nothing is drawn: the map covers the screen, the settings dim the last frame drawn, and actors stay put (no interpolation
    // jitter). The tiles come in all the same.
    render: (frame) => {
      const player = runtime.inspect(PlayerView)
      if (player !== undefined) follow(player)
      menus.update(frame.elapsedSeconds, player?.gamepad === true)
      speaker.pause(paused())
      if (!paused()) draw(frame, player)
    },
  },
  // A frame threw or the loop failed: the loop has stopped, so silence it and put the card back (unless a lost tile already has).
  (error) => {
    speaker.pause(true)
    hud.loadingMap(false)
    if (lost) console.error("game stopped", error)
    else crashed(document, error)
    lost = true
  },
)
if (!loop.ok) throw new Error(`loop: ${JSON.stringify(loop.error)}`)
// Before titleReady: the key that dismisses the card finds it still up, so it opens nothing.
routeOverlayKeys(window, routes)
if (touch !== undefined) holdLandscape(window)
dismissTitle = titleReady(window, play)

// Dev only: the Ritmo monitor (backslash toggles it), the debug menu (P: time, weather, handling, trains), a click on the full map
// to teleport there, and a handle for measuring from the console. No HMR hooks: nothing accepts updates, so Vite reloads the page on every edit.
if (import.meta.env.DEV) {
  // The clock and the weather for the debug menu and `gta.sky`; like the handling store's, its sends run between ticks.
  const sky = makeSkyStore({
    read: () => runtime.inspect(SkyView),
    setClock: (request) => runtime.send(SetClock, request),
    setWeather: (request) => runtime.send(SetWeather, request),
  })
  // The railway for the debug menu's Trains area and `gta.trains`; its call, like the stores' above, is sent between ticks.
  const railway = makeTrainStore({
    read: () => runtime.inspect(TrainView),
    send: (request) => runtime.send(SetTrains, request),
  })
  // A jump to the spot nearest (x, y) clear of every structure, facing `angle`, made once the tiles there are in: `gta.teleport`, and
  // a click on the full map (the player keeps their heading).
  const teleport = (x: number, y: number, angle: number): void => {
    jump = { x, y, angle, clear: false, sent: false }
    frames.wake()
  }
  hud.pickOnMap((x, y) => teleport(x, y, runtime.inspect(PlayerView)?.pose.angle ?? 0))
  const here = () => {
    const pose = runtime.inspect(PlayerView)?.pose
    return pose && { x: pose.x, y: pose.y, z: heightAt(pose.x, pose.y) }
  }
  Object.assign(window, {
    gta: {
      renderer,
      view,
      scene,
      world,
      effects,
      // The graphics settings' store (`gta.graphics.choose("low")`) and the blob shadows it shows with Shadows Off.
      graphics,
      blobs,
      // The terrain's height at (x, y): exact where its tile is in memory, else the coarse grid's (a spot far off still answers).
      heightAt: (x: number, y: number) =>
        isResidentAt(x, y) ? heightAt(x, y) : coarseHeightAt(x, y),
      player: () => runtime.inspect(PlayerView),
      // The tiles in memory, in key order, and the teleport above.
      tiles: () => residentTiles(),
      teleport,
      handling: () => runtime.inspect(HandlingView),
      // Any gun, into a slot of its size (`gta.gun("motosega42")`), loaded, with two magazines beside it.
      gun: (gun: Gun) => runtime.send(GiveGun, { gun }),
      audio: { speaker, level: speaker.level, context: speaker.context },
      sky,
      // The see-through cut: `open` (0 shut … 1 open) and `follow`, which the render schedule calls with the player each frame.
      cut,
      // What the sky host drew last: the sky frame, the sun and moon, the light, the exposure, the fog and the weather at the focus.
      skyLook: () => skyHost.look,
      // The railway as the debug menu's Trains area shows it; `gta.trains.call()` calls the trains.
      trains: Object.assign(() => railway.now(), railway),
      // The traffic, each vehicle's model and place: the playtest bot counts it.
      traffic: () => runtime.inspect(TrafficView),
    },
  })
  const mountDebug = async () => {
    const debug = runtime.debug
    if (debug !== undefined) {
      const { Monitor } = await import("@typeonce/ritmo-devtools")
      void Monitor.attach({ debug }, { schedules: { update, render, audio }, host: window })
    }
    // After the monitor: the menu's button is anchored beside the monitor's, which must come first in the page.
    const { mountDebugMenu } = await import("./hud/debug.ts")
    mountDebugMenu({ window, handling, sky, trains: railway, here })
  }
  void mountDebug()
}
