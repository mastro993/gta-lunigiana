// The CDP bot of the map runbook: drives an already-running headless Chrome over its remote-debugging
// port (start it as docs/standards/playtest.md step 2 says), each run in a new tab of its own,
// closed at the end, at 1280×720 and a device pixel ratio of 1 (perf's phone at its own,
// src/tools/playtest-perf.ts).
// Run: node src/tools/playtest.ts shots <url> <outdir> <name>:<x>,<y>[,<texels/m>] … [map] [--port N] [--wait s] [--date YYYY-MM-DD] [--time HH:MM] [--weather regime] [--graphics preset[,switch=level…]]
//      node src/tools/playtest.ts frames <url> <outdir> <base src path> <name>:<x>,<y>[,<texels/m>] … [--port N] [--wait s] [--date YYYY-MM-DD] [--time HH:MM] [--weather regime] [--size WxH] [--rounds N] [--graphics preset[,switch=level…]] …
//      node src/tools/playtest.ts perf <url> [--desktop] [--warm] [--port N] [--seconds s] [--at x,y [--traffic N]] [--date YYYY-MM-DD] [--time HH:MM]  (pnpm perf …)
//      node src/tools/playtest.ts drive <url> [--port N] [--speed m/s] [--seconds s] [--route x1,y1,x2,y2,…]
// - shots needs a dev build (`pnpm exec vite`), whose page has `window.gta`, and fails on a
//   production one. It dismisses the title card, then for each spot shows only the canvas, pins the
//   zoom when given (texels per metre; else the game's own), pins the view's focus on the ground at
//   (x east, y north) in map metres, waits --wait s (6) for the world to stream and writes
//   <outdir>/<name>.png. `map` opens the full map (M) with the HUD shown and writes map.png. With
//   --date the game starts on that day (the page's clock is moved there before it loads), so its
//   snow and its trees' leaves are that day's, and the clock stands at noon under a clear sky;
//   --time stands it at that Rome time instead (with or without --date); --weather holds that regime,
//   settled, instead of the clear sky. --graphics plays at that graphics preset (low, medium, high,
//   ultra; unset: high, a desktop's first launch, over whatever an earlier run left in the browser's
//   storage), each switch after it set to its level (`medium,edgeHighlights=false`, a mix no preset
//   sets), so a shot shows its look; a page without the graphics settings ignores it, a page
//   without a switch ignores that switch.
// - frames needs a dev build that serves a base's `src` tree too (at <base src path>, src/tools/playtest-frames.ts).
//   With the clock held (noon unless --time) and the weather too (clear unless --weather), for each
//   spot it puts the player there (`gta.teleport`; it fails when they stand over 60 m away after)
//   and waits until the resident tiles hold still, so
//   what the game draws round the player (the ambient life) is in view, as the camera follows the
//   player in play, then pins the view as shots does, pauses the game behind the settings, draws the scene with
//   the base's pixel view and with the page's, writes <outdir>/<name>-base.png and <name>.png, and
//   times each. It reports, as one JSON line, per spot the base against itself (the self-check: 0
//   pixels differ, else exit 1), the base against the page (the pixels that differ, their share and the
//   most a channel differs) and the median ms per frame of each (null when every round was disjoint), by the GPU's timer for each
//   frame drawn alone where the browser has one, else by the wall time of a draw and a read back. --size WxH sets the page's
//   size (1280×720) at a device pixel ratio of 1. --rounds sets the rounds of 30 frames timed (5). --graphics sets the switches both views draw the
//   scene at, as shots' does; given more than once, the frames are compared at the first set and
//   every set is timed, the sets taking turns each round, so the GPU's clock (which moves more
//   between runs than between presets) moves alike for each.
// - perf works on dev and production builds (`pnpm build && pnpm preview`). It loads the page on a
//   cold cache as a phone (or with --desktop as a desktop: the profiles in playtest-perf.ts) and
//   reports, as one JSON line, the first frame (s from navigation start to the card's "Press any
//   key", which the game shows once its first frame is drawn), the MB downloaded before it, the
//   longest task before it, the frame rate, the 95th and 99th percentiles and the slowest frame over
//   --seconds s (10) after the card goes (ms between animation frames), and the JS heap after a
//   forced GC (MB, 10^6 bytes). It exits 1 when a number breaks its profile's budget, after the
//   report, each broken budget on stderr. --at (a dev build's: `gta.teleport`) measures standing at
//   (x, y) once the tiles there are in memory, and reports the traffic standing at the end
//   (`gta.traffic`); --traffic N waits first until N traffic vehicles stand (60 s at most). --date and
//   --time hold the clock as shots does (a production
//   build's clock runs on). Every run first clears the origin's storage (an earlier run's service
//   worker would make it a second visit). --warm (production builds) loads the page once, waits until
//   the service worker holds its files, loads it again and reports that second load, counting the
//   worker's own requests (src/tools/playtest-warm.ts).
// - drive needs a dev build too (`gta.teleport`, `gta.tiles`). It dismisses the title card, puts the
//   player at the route's start and waits for the resident tiles to hold still, then each animation
//   frame teleports the player to where --speed m/s (40) has reached along the route (held at its
//   end) for --seconds s (the route's length at that speed). The route is --route's points (map
//   metres), else the SP59 from Monzone to Vinca out of the global map file. It reports, as one JSON
//   line, the slowest frame and the 99th percentile, the slowest frame within 1 s of each tile-seam
//   crossing, the most tiles resident at once, the tiles resident at the end and the heap after GC.
// Every mode fails (exit 1, no report) once the game stops: at once when the page logs the halt
// ("game stopped" and the error, which the game loop catches, so no exception reaches CDP), else
// when the Stopped card is up at the end (a tile gone for good logs nothing).
// The port defaults to 9333. src/tools/playtest-cli.ts parses the command line, and
// src/tools/playtest-drive.ts holds the drive's route, page script and report.
import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { setTimeout as sleep } from "node:timers/promises"

import { GRAPHICS_PRESETS, type GraphicsSwitches } from "../render/graphics.ts"
import { evaluate, openTab, press, type Tab } from "./cdp.ts"
import { type Command, type Day, parseCli, type Spot, USAGE } from "./playtest-cli.ts"
import {
  defaultRoute,
  driveReport,
  driveScript,
  endOf,
  type Frame,
  lengthOf,
} from "./playtest-drive.ts"
import { compareScript, framesReport, type Frames, pngOf } from "./playtest-frames.ts"
import {
  BYTES_BEFORE_FIRST_FRAME,
  type Emulation,
  longestBefore,
  PERF_SCRIPT,
  perfReport,
  PROFILES,
  tenths,
} from "./playtest-perf.ts"
import {
  CONTROLLED_SCRIPT,
  forgetOrigin,
  KEPT_SCRIPT,
  watchWorker,
  type WorkerFetch,
  workerBytesBy,
} from "./playtest-warm.ts"

/**
 * The script each new document runs first so the game starts on `date`: the page's clock moved there at this time of day, running
 * on from it (`main.ts` starts a new game on the browser's date).
 */
export const startOnScript = (date: Day): string => `(() => {
  const Real = Date, now = new Real(), on = new Real(now)
  on.setFullYear(${date.year}, ${date.month - 1}, ${date.day})
  const offset = on.getTime() - now.getTime()
  globalThis.Date = class extends Real {
    constructor(...args) { super(...(args.length === 0 ? [Real.now() + offset] : args)) }
    static now() { return Real.now() + offset }
  }
})()`

/** The page script that stops the game's clock at Rome's `second` of the day under `weather` (clear), settled (a dev build's sky store, `gta.sky`; a production build's clock runs on). */
const holdScript = (second: number, weather = "clear"): string =>
  `window.gta?.sky !== undefined && (gta.sky.setRate(0), gta.sky.setTime(${second}), gta.sky.force(${JSON.stringify(weather)}), gta.sky.settle())`

/** The page script that plays at graphics `switches`, one change each (a dev build's store, `gta.graphics`; a page without the graphics settings ignores it). */
const graphicsScript = (switches: GraphicsSwitches = GRAPHICS_PRESETS.high.switches): string =>
  `for (const [key, level] of Object.entries(${JSON.stringify(switches)})) window.gta?.graphics?.change(key, level)`
/** The second of the day `command` holds the clock at: its --time, else noon with a --date; undefined: the clock runs. */
const heldAt = (command: { readonly date?: Day; readonly time?: number }): number | undefined =>
  command.time ?? (command.date === undefined ? undefined : 12 * 3600)

/**
 * The page script for a spot: shows only the canvas, pins the zoom when the spot has one (and frees
 * a zoom an earlier spot pinned when it has none), and pins the focus as docs/standards/playtest.md
 * step 5 does: on the ground (the render's y is the elevation − 200) at x east, z = −y north. It
 * returns the ground's elevation there, m.
 */
export const spotScript = (spot: Extract<Spot, { kind: "spot" }>): string => `(() => {
  for (const el of document.body.children) el.style.visibility = el.id === "game" ? "" : "hidden"
  const view = gta.view, zoom = ${spot.zoom ?? "undefined"}
  if (zoom !== undefined)
    Object.defineProperty(view, "texelsPerMetre", { get: () => zoom, set: () => {}, configurable: true })
  else if (Object.getOwnPropertyDescriptor(view, "texelsPerMetre").get !== undefined)
    Object.defineProperty(view, "texelsPerMetre", { value: view.texelsPerMetre, writable: true, configurable: true, enumerable: true })
  const f = view.focus
  f.set = function () { return this }
  f.x = ${spot.x}; f.y = gta.heightAt(${spot.x}, ${spot.y}) - 200; f.z = ${-spot.y}
  return gta.heightAt(${spot.x}, ${spot.y})
})()`

/** Shows only the canvas and the HUD (the full map is in the HUD). */
const MAP_SCRIPT = `for (const el of document.body.children) el.style.visibility = el.id === "game" || el.id === "hud" ? "" : "hidden"`

/** Resolves to the ms between animation frames over `seconds` s (or, without frames, 5 s past them). */
const framesScript = (seconds: number): string => `new Promise((done) => {
  const deltas = [], end = performance.now() + ${seconds * 1000}
  let last
  const tick = (t) => {
    if (last !== undefined) deltas.push(t - last)
    last = t
    if (t < end) requestAnimationFrame(tick)
    else done(deltas)
  }
  requestAnimationFrame(tick)
  setTimeout(() => done(deltas), ${seconds * 1000 + 5000})
})`

/**
 * The text of the game's halt in a `Runtime.consoleAPICalled` event: a frame threw and the loop
 * stopped (`crashed` in src/hud/title.ts, or src/main.ts's loop once the game had stopped), which logs
 * "game stopped" and the error with console.error; else undefined. The loop catches what a frame
 * throws, so no `Runtime.exceptionThrown` comes.
 */
export const haltOf = (params: Record<string, unknown>): string | undefined => {
  const { type, args = [] } = params as {
    type?: string
    args?: ReadonlyArray<{ readonly value?: unknown; readonly description?: string }>
  }
  const [first, ...rest] = args
  if (
    type !== "error" ||
    typeof first?.value !== "string" ||
    !first.value.startsWith("game stopped")
  )
    return undefined
  return [first.value, ...rest.map((arg) => arg.description ?? String(arg.value))].join(" ")
}

/**
 * The Stopped card's reason once the game has stopped (`stopped` in src/hud/title.ts: a frame threw,
 * or a tile it needs will never come, which logs nothing), else "": the card is back over the game
 * with its error shown.
 */
export const STOPPED_SCRIPT = `(() => {
  const error = document.getElementById("title-error")
  return document.getElementById("title")?.hidden === false && error !== null && !error.hidden
    ? error.textContent
    : ""
})()`

/** The card's state: its error, "ready" once it says "Press any key", else "". */
const READY_SCRIPT = `(() => {
  const error = document.getElementById("title-error")
  if (error !== null && !error.hidden) return "error: " + error.textContent
  return document.getElementById("title-go")?.hidden === false ? "ready" : ""
})()`

/** What a load sets unless told otherwise: the desktop profile's viewport, which the shots and docs/standards/playtest.md use. */
const METRICS = PROFILES.desktop.metrics
/** Longest wait for the title card to say "Press any key": a cold dev server transforms every module first. */
const LOAD_TIMEOUT_MS = 180_000

/** Sets the tab up to load pages at `metrics` (1280×720), running `init` first in each new document. */
export const prepare = async (
  tab: Tab,
  init?: string,
  metrics: Emulation["metrics"] = METRICS,
): Promise<void> => {
  tab.on("Runtime.exceptionThrown", (params) => {
    const details = params.exceptionDetails as {
      text: string
      exception?: { description?: string }
    }
    console.error("page error:", details.exception?.description ?? details.text)
  })
  await tab.send("Page.enable")
  await tab.send("Runtime.enable")
  await tab.send("Emulation.setDeviceMetricsOverride", metrics)
  await tab.send("Emulation.setFocusEmulationEnabled", { enabled: true })
  if (init !== undefined) await tab.send("Page.addScriptToEvaluateOnNewDocument", { source: init })
}

/** Navigates the prepared tab to `url` and waits for "Press any key"; returns the s it took. */
export const navigate = async (tab: Tab, url: string): Promise<number> => {
  const start = performance.now()
  const { errorText } = await tab.send<{ errorText?: string }>("Page.navigate", { url })
  if (errorText !== undefined) throw new Error(`cannot load ${url}: ${errorText}`)
  while (performance.now() - start < LOAD_TIMEOUT_MS) {
    // Between documents the page has no context to evaluate in: try again.
    const state = await evaluate<string>(tab, READY_SCRIPT).catch(() => "")
    if (state === "ready") return (performance.now() - start) / 1000
    if (state.startsWith("error")) throw new Error(`the game failed to start: ${state.slice(7)}`)
    await sleep(100)
  }
  throw new Error(`the title card never said "Press any key" in ${LOAD_TIMEOUT_MS / 1000} s`)
}

/** Loads `url` at `metrics` (1280×720; running `init` first in each new document) and waits for "Press any key"; returns the s it took. */
const load = async (
  tab: Tab,
  url: string,
  init?: string,
  metrics: Emulation["metrics"] = METRICS,
): Promise<number> => {
  await prepare(tab, init, metrics)
  return navigate(tab, url)
}

/** Presses X (no binding) to dismiss the title card, and checks it went. */
const dismissTitle = async (tab: Tab): Promise<void> => {
  await press(tab, "x", "KeyX", 88)
  await sleep(200)
  if (!(await evaluate<boolean>(tab, `document.getElementById("title").hidden`)))
    throw new Error("the title card stayed up after a key press")
}

/** Throws unless the page is a dev build whose `window.gta` has the functions `mode` calls. */
const needDevBuild = async (
  tab: Tab,
  mode: string,
  functions: ReadonlyArray<string>,
): Promise<void> => {
  const names = JSON.stringify(functions)
  if (
    !(await evaluate<boolean>(tab, `${names}.every((f) => typeof window.gta?.[f] === "function")`))
  )
    throw new Error(
      `the page has no window.gta with ${functions.join(", ")}: ${mode} needs a dev build (pnpm exec vite), not pnpm preview`,
    )
}

/** The JS heap after a forced GC, MB (10^6 bytes). */
const heapAfterGc = async (tab: Tab): Promise<number> => {
  await tab.send("HeapProfiler.enable")
  await tab.send("HeapProfiler.collectGarbage")
  return (await evaluate<number>(tab, "performance.memory.usedJSHeapSize")) / 1e6
}

const shoot = async (tab: Tab, path: string): Promise<void> => {
  const { data } = await tab.send<{ data: string }>("Page.captureScreenshot", { format: "png" })
  writeFileSync(path, Buffer.from(data, "base64"))
  console.log("shot", path)
}

/**
 * Pins the view on `spot` and waits `waitS` s for the world to stream; returns the ground's elevation there. A spot off the tiles
 * in memory gets the coarse grid's height first; the view's tiles then stream in, and the second pin stands the focus on the
 * exact ground.
 */
const pin = async (
  tab: Tab,
  spot: Extract<Spot, { kind: "spot" }>,
  waitS: number,
): Promise<number> => {
  await evaluate<number>(tab, spotScript(spot))
  await sleep(2000)
  const elevation = await evaluate<number>(tab, spotScript(spot))
  await sleep(waitS * 1000)
  return elevation
}

const shots = async (
  tab: Tab,
  command: Extract<Command, { command: "shots" }>,
): Promise<undefined> => {
  const seconds = await load(
    tab,
    command.url,
    command.date === undefined ? undefined : startOnScript(command.date),
  )
  console.log(`ready in ${seconds.toFixed(1)} s`)
  await needDevBuild(tab, "shots", ["heightAt"])
  await dismissTitle(tab)
  await evaluate(tab, graphicsScript(command.graphics))
  const held = heldAt(command)
  if (held !== undefined) {
    // After the card: its going sets the clock running. The game takes the requests on its next steps.
    await evaluate(tab, holdScript(held, command.weather))
    await sleep(1000)
  }
  mkdirSync(command.outdir, { recursive: true })
  for (const spot of command.spots) {
    if (spot.kind === "map") {
      await evaluate(tab, MAP_SCRIPT)
      await press(tab, "m", "KeyM", 77)
      await sleep(1500)
      await shoot(tab, join(command.outdir, "map.png"))
      await press(tab, "m", "KeyM", 77)
      continue
    }
    const elevation = await pin(tab, spot, command.waitS)
    console.log(`${spot.name}: ${spot.x}, ${spot.y}, ground at ${elevation.toFixed(1)} m`)
    await shoot(tab, join(command.outdir, `${spot.name}.png`))
  }
  return undefined
}

const compareFrames = async (
  tab: Tab,
  command: Extract<Command, { command: "frames" }>,
): Promise<Report> => {
  const size = command.size ?? { width: METRICS.width, height: METRICS.height }
  await load(
    tab,
    command.url,
    command.date === undefined ? undefined : startOnScript(command.date),
    { ...size, deviceScaleFactor: 1, mobile: false },
  )
  await needDevBuild(tab, "frames", ["heightAt", "teleport", "tiles"])
  await dismissTitle(tab)
  await evaluate(tab, graphicsScript(command.graphics?.[0]))
  await evaluate(tab, holdScript(command.time ?? 12 * 3600, command.weather))
  await sleep(1000)
  mkdirSync(command.outdir, { recursive: true })
  const spots = []
  for (const spot of command.spots) {
    // The ambient life gathers round the player, not the view: with the player left at the spawn, a spot's frame lacks it.
    await settle(tab, spot.x, spot.y, 0)
    const stand = await evaluate<{ x: number; y: number } | null>(tab, PLAYER_SCRIPT)
    if (stand === null || Math.hypot(stand.x - spot.x, stand.y - spot.y) > NEAR_SPOT)
      throw new Error(
        `${spot.name}: the player stands at ${stand === null ? "nowhere" : `(${Math.round(stand.x)}, ${Math.round(stand.y)})`}, not within ${NEAR_SPOT} m of (${spot.x}, ${spot.y}): the teleport did not land, so what gathers round the player would be missing`,
      )
    await pin(tab, spot, command.waitS)
    // Behind the settings the game is paused: nothing else draws, and the actors stand still.
    await press(tab, "Escape", "Escape", 27)
    await sleep(500)
    const drawn = await evaluate<Frames>(
      tab,
      compareScript(command.base, command.graphics, command.rounds),
      300_000,
    )
    writeFileSync(join(command.outdir, `${spot.name}-base.png`), pngOf(drawn.basePng))
    writeFileSync(join(command.outdir, `${spot.name}.png`), pngOf(drawn.branchPng))
    await press(tab, "Escape", "Escape", 27)
    spots.push(framesReport(spot.name, drawn))
    console.error(`${spot.name}: ${drawn.width}×${drawn.height}`)
  }
  // A base that differs from itself measures nothing: the report still prints, and the run fails.
  for (const spot of spots.filter((spot) => spot.itself.differ > 0)) {
    console.error(`${spot.name}: the base differs from itself, so the comparison means nothing`)
    process.exitCode = 1
  }
  return {
    line: JSON.stringify({
      url: command.url,
      base: command.base,
      ...size,
      graphics: command.graphics,
      spots,
    }),
    over: [],
  }
}

/** Slows the tab's CPU and network as `emulation` says, with touch on a mobile screen, and turns its cache off: every load is a first visit. */
const emulate = async (tab: Tab, emulation: Emulation): Promise<void> => {
  await tab.send("Network.enable")
  await tab.send("Network.setCacheDisabled", { cacheDisabled: true })
  await tab.send("Emulation.setCPUThrottlingRate", { rate: emulation.cpuSlowdown })
  if (emulation.network !== undefined)
    await tab.send("Network.emulateNetworkConditions", { offline: false, ...emulation.network })
  if (emulation.metrics.mobile)
    await tab.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 })
}

const perf = async (tab: Tab, command: Extract<Command, { command: "perf" }>): Promise<Report> => {
  const emulation = PROFILES[command.profile]
  await emulate(tab, emulation)
  // Whatever an earlier run left (a service worker, its cache) would make this a second visit.
  await forgetOrigin(tab, command.url)
  await prepare(
    tab,
    command.date === undefined ? PERF_SCRIPT : `${startOnScript(command.date)};${PERF_SCRIPT}`,
    emulation.metrics,
  )
  await navigate(tab, command.url)
  // The second visit: once the worker holds the first one's files, with its own requests counted.
  let worker: (() => ReadonlyArray<WorkerFetch>) | undefined
  if (command.warm) {
    const kept = await evaluate<number>(tab, KEPT_SCRIPT, 90_000)
    console.error(`the service worker kept ${kept} files; loading again`)
    // This page's worker, by its exact URL: another preview's in the shared Chrome would count other requests.
    worker = await watchWorker(await tab.worker(new URL("sw.js", command.url).href))
    await navigate(tab, command.url)
    if (!(await evaluate<boolean>(tab, CONTROLLED_SCRIPT)))
      throw new Error("the second visit is not controlled by the service worker")
  }
  const firstFrame = await evaluate<number | undefined>(tab, "window.__firstFrame")
  if (firstFrame === undefined) throw new Error("the first frame went unrecorded")
  await dismissTitle(tab)
  const held = heldAt(command)
  if (held !== undefined) await evaluate(tab, holdScript(held))
  if (command.at !== undefined) {
    await needDevBuild(tab, "perf --at", ["teleport", "tiles", "traffic"])
    await settle(tab, command.at.x, command.at.y, 0)
    if (command.traffic !== undefined) await waitForTraffic(tab, command.traffic)
  }
  // The script resolves by seconds + 5 s: its command waits 5 s longer than that.
  const frames = await evaluate<Array<number>>(
    tab,
    framesScript(command.seconds),
    command.seconds * 1000 + 10_000,
  )
  // After the frames: the observer hands the page its entries a task late, and the filter keeps those before the first frame.
  const longTasks = await evaluate<Array<[number, number]>>(tab, "window.__longTasks")
  // The files the worker fetched itself: its requests that ended by the first frame (page time to epoch s).
  const timeOrigin = await evaluate<number>(tab, "performance.timeOrigin")
  const workerBytes = workerBytesBy(worker?.() ?? [], (timeOrigin + firstFrame) / 1000)
  const { numbers, over } = perfReport(
    command.profile,
    {
      firstFrameS: firstFrame / 1000,
      downloadMB: ((await evaluate<number>(tab, BYTES_BEFORE_FIRST_FRAME)) + workerBytes) / 1e6,
      longestLoadTaskMs: longestBefore(longTasks, firstFrame),
      frames,
      heapMB: await heapAfterGc(tab),
    },
    command.warm,
  )
  return {
    line: JSON.stringify({
      url: command.url,
      profile: command.profile,
      ...(command.warm ? { warm: true } : {}),
      ...numbers,
      ...(command.at === undefined
        ? {}
        : { traffic: await evaluate<number>(tab, "gta.traffic().length") }),
      over,
    }),
    over,
  }
}

/** How far (m) the player may stand from a frames spot after `settle`: `clearSpot`'s reach (`CLEAR_WITHIN`, src/sim/body.ts), which moves a teleport out of walls and buildings. */
const NEAR_SPOT = 60

/** The page script that gives the player's map position, or null when the game has no player view yet. */
const PLAYER_SCRIPT = `(() => { const p = gta.player(); return p === undefined ? null : { x: p.pose.x, y: p.pose.y } })()`

/** Puts the player at (x, y) facing `angle` and waits until the resident tiles hold still for 1 s (20 s at most). */
const settle = async (tab: Tab, x: number, y: number, angle: number): Promise<void> => {
  await evaluate(tab, `gta.teleport(${x}, ${y}, ${angle})`)
  let held = "",
    still = 0
  for (let k = 0; k < 80 && still < 4; k++) {
    await sleep(250)
    const now = await evaluate<string>(tab, "gta.tiles().join()")
    still = now === held ? still + 1 : 0
    held = now
  }
}

/** Waits until `count` traffic vehicles stand round the player (`gta.traffic`), 60 s at most. */
const waitForTraffic = async (tab: Tab, count: number): Promise<void> => {
  for (let k = 0; k < 240; k++) {
    if ((await evaluate<number>(tab, "gta.traffic().length")) >= count) return
    await sleep(250)
  }
  throw new Error(`fewer than ${count} traffic vehicles round the player after 60 s`)
}

const drive = async (
  tab: Tab,
  command: Extract<Command, { command: "drive" }>,
): Promise<Report> => {
  const route = command.route ?? defaultRoute()
  const length = lengthOf(route),
    seconds = command.seconds ?? length / command.speed
  await load(tab, command.url)
  await needDevBuild(tab, "drive", ["player", "teleport", "tiles"])
  await dismissTitle(tab)
  const start = endOf(route, false)
  await settle(tab, start.x, start.y, Math.atan2(route[3]! - start.y, route[2]! - start.x))
  // On stderr: stdout holds only the report's JSON line, as perf's does.
  console.error(`driving ${Math.round(length)} m at ${command.speed} m/s for ${tenths(seconds)} s`)
  // The script resolves by seconds + 5 s: its command waits 5 s longer than that.
  const frames = await evaluate<Array<Frame>>(
    tab,
    driveScript(route, command.speed, seconds),
    seconds * 1000 + 10_000,
  )
  const { slowest, p99, seams, slow, maxTiles } = driveReport(frames)
  const tiles = await evaluate<Array<string>>(tab, "gta.tiles()")
  return {
    line: JSON.stringify({
      url: command.url,
      speed: command.speed,
      routeM: Math.round(length),
      seconds: tenths((frames.at(-1)?.[0] ?? 0) / 1000),
      slowestFrameMs: tenths(slowest),
      p99FrameMs: tenths(p99),
      seamFrameMs: tenths(seams.reduce((m, seam) => Math.max(m, seam.slowest), 0)),
      seams: seams.map(({ axis, at, t, slowest }) => ({
        axis,
        at,
        t: tenths(t / 1000),
        slowestFrameMs: tenths(slowest),
      })),
      framesOver30Ms: slow.map(({ t, x, y, dt }) => ({
        t: tenths(t / 1000),
        x: x === null ? null : Math.round(x),
        y: y === null ? null : Math.round(y),
        ms: tenths(dt),
      })),
      maxTiles,
      tiles,
      heapMB: Math.round(await heapAfterGc(tab)),
    }),
    over: [],
  }
}

/** Rejects with the game's halt as soon as the page logs one (`haltOf`), its text on stderr at once. */
const halted = (tab: Tab): Promise<never> =>
  new Promise((_, fail) => {
    tab.on("Runtime.consoleAPICalled", (params) => {
      const halt = haltOf(params)
      if (halt === undefined) return
      console.error("page:", halt)
      fail(new Error(`the game stopped while the bot ran: ${halt.split("\n")[0]}`))
    })
  })

/** A mode's report: its JSON line, and the budgets its numbers broke (perf's; none for the others). */
interface Report {
  readonly line: string
  readonly over: ReadonlyArray<string>
}

/**
 * Runs `command` in a new tab of the Chrome on its port, and closes the tab. It fails, printing no
 * report, as soon as the game halts, or when the Stopped card is up at the end (a halt that logs
 * nothing): a report from a stopped game measures nothing. Otherwise it prints the report, then each
 * broken budget on stderr, which sets exit code 1.
 */
const run = async (command: Command): Promise<void> => {
  const tab = await openTab(command.port)
  try {
    const stop = halted(tab)
    const work =
      command.command === "shots"
        ? shots(tab, command)
        : command.command === "frames"
          ? compareFrames(tab, command)
          : command.command === "perf"
            ? perf(tab, command)
            : drive(tab, command)
    // Whichever loses the race fails later (the work once the tab is closed, a halt after the work): nothing is left to hear it.
    for (const late of [stop, work]) late.catch(() => undefined)
    const report = await Promise.race([work, stop])
    const reason = await evaluate<string>(tab, STOPPED_SCRIPT)
    if (reason !== "") throw new Error(`the game stopped while the bot ran: ${reason}`)
    if (report === undefined) return
    console.log(report.line)
    for (const broken of report.over) console.error(`over budget: ${broken}`)
    if (report.over.length > 0) process.exitCode = 1
  } finally {
    await tab.close()
  }
}

if (import.meta.main) {
  let command: Command | undefined
  try {
    command = parseCli(process.argv.slice(2))
  } catch (error) {
    console.error(`${error instanceof Error ? error.message : String(error)}\n${USAGE}`)
    process.exitCode = 2
  }
  if (command !== undefined)
    await run(command).catch((error: unknown) => {
      console.error(error instanceof Error ? error.message : error)
      process.exitCode = 1
    })
}
