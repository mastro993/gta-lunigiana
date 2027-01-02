/**
 * The HUD: plain DOM over the canvas (markup in index.html). It reads only the PlayerView and
 * SkyView models and the map, and touches the DOM only when a text changes.
 *
 * @module hud
 */
import { FixedLoop } from "@typeonce/ritmo"

import type { PlayerViewModel, SkyViewModel } from "../sim/index.ts"
import { heightAt } from "../sim/map/index.ts"
import { boardable } from "../sim/rail/boarding.ts"
import { clockText, WEATHER_ICONS, weatherReadout } from "./clock.ts"
import { locationAt } from "./location.ts"
import { makeMinimap } from "./minimap.ts"
import { element, set } from "./title.ts"
import { makeWorldMap } from "./worldmap.ts"

/** What the action key would do now, and to which vehicle (none when getting out); undefined when nothing (a train still too fast to leave). */
export const actionFor = (
  view: PlayerViewModel,
): { readonly verb: string; readonly vehicle?: string } | undefined => {
  if (view.mode === "driving")
    return view.vehicle?.kind === "train" && !boardable(view.vehicle.speed)
      ? undefined
      : { verb: "exit" }
  if (view.mode === "down" || view.mode === "dead" || view.nearby === undefined) return undefined
  const { occupied, stolen, label } = view.nearby
  return { verb: occupied ? "carjack" : stolen ? "enter" : "steal", vehicle: label }
}

/** What the prompt calls the action, grab and insult controls: by key, and by button while the player's last input came from a gamepad. */
const PROMPT_KEYS = {
  keyboard: { action: "F", grab: "G", insult: "I" },
  gamepad: { action: "Y", grab: "B", insult: "D-pad ↑" },
} as const

/** The action prompt for the current view, or "" when there is nothing to do. */
export const promptText = (view: PlayerViewModel): string => {
  const keys = PROMPT_KEYS[view.gamepad === true ? "gamepad" : "keyboard"]
  const action = actionFor(view)
  const vehicle =
    action === undefined
      ? undefined
      : action.vehicle === undefined
        ? `${keys.action} — ${action.verb}`
        : `${keys.action} — ${action.verb} ${action.vehicle}`
  if (view.mode !== "foot") return vehicle ?? ""
  if (view.dragging) return `${keys.grab} — release body`
  const person =
    view.nearbyPerson === undefined
      ? undefined
      : view.nearbyPerson.grab
        ? view.nearbyPerson.down || view.nearbyPerson.dead
          ? `${keys.grab} — grab person`
          : `${keys.grab} — grab person · ${keys.insult} — insult`
        : `${keys.insult} — insult`
  return [vehicle, person].filter((part) => part !== undefined).join(" · ")
}

/** Speedometer reading in km/h (always positive, rounded). */
export const kmh = (metresPerSecond: number): number => Math.round(Math.abs(metresPerSecond) * 3.6)

/** Binds the HUD to its markup; `update` once per frame with the interpolated player position, the view's yaw, the sky and the seconds since the last frame. `reduced` (prefers-reduced-motion): the minimap's zoom changes at once. */
export const makeHud = (document: Document, reduced: () => boolean) => {
  const road = element(document, "hud-road"),
    district = element(document, "hud-district")
  const clock = element(document, "hud-clock"),
    weatherIcon = document.querySelector<SVGElement>("#hud-weather-icon")!,
    weatherShape = weatherIcon.querySelector("path")!,
    temperature = element(document, "hud-weather-temperature")
  const speedo = element(document, "hud-speedo"),
    speed = element(document, "hud-speed"),
    vehicle = element(document, "hud-vehicle")
  const prompt = element(document, "hud-prompt"),
    wasted = element(document, "hud-wasted"),
    killed = element(document, "hud-killed"),
    knockedOut = element(document, "hud-knocked-out"),
    health = document.querySelector<HTMLMeterElement>("#hud-health")!,
    wait = element(document, "hud-loading")
  const minimap = makeMinimap(document)
  const worldMap = makeWorldMap(document)
  let last = { x: Number.NaN, y: Number.NaN, angle: 0 }
  const toggleMap = (): void =>
    worldMap.open ? worldMap.hide() : worldMap.show(last.x, last.y, last.angle)
  const corner = element(document, "hud-minimap")
  corner.append(minimap.canvas)
  // A touch screen has no M key: a tap on the minimap opens the map, and one on the map closes it;
  // a click that ends a drag or a pinch of the map leaves it open.
  corner.addEventListener("click", toggleMap)
  const mapRoot = element(document, "hud-map")
  /** Dev builds: who hears a click on the play area before the map closes (`pickOnMap`). */
  let pick: ((x: number, y: number) => void) | undefined
  mapRoot.addEventListener("click", (event) => {
    if (worldMap.dragged()) return
    const at = pick === undefined ? undefined : worldMap.pointAt(event)
    if (at !== undefined) pick?.(at.x, at.y)
    worldMap.hide()
  })
  const show = (node: HTMLElement, visible: boolean) => {
    if (node.hidden === visible) node.hidden = !visible
  }
  let located = { x: Number.NaN, y: Number.NaN, z: 0, terrain: 0 }
  return {
    /** Whether the full map is open, by its `hidden` attribute (the host pauses the game while it is). */
    mapOpen: (): boolean => worldMap.open,
    /** Opens the full map at the last drawn player position, or closes it. */
    toggleMap,
    closeMap: (): void => worldMap.hide(),
    /** Slides the open map (dx, dy) px, and zooms it about its middle: a gamepad's stick and triggers. */
    panMap: worldMap.pan,
    zoomMap: worldMap.zoom,
    /**
     * Dev builds: a click or tap on the play area of the full map calls `heard` with the map point
     * there (x east, y north), then closes the map; the header says so. Elsewhere it only closes.
     */
    pickOnMap: (heard: (x: number, y: number) => void): void => {
      pick = heard
      const hint = document.createElement("span")
      hint.innerHTML = " · Dev: clic — vai <small>teleport</small>"
      mapRoot.querySelector(".map-keys")?.append(hint)
    },
    /** Repaints the open map (after the pixel ratio changes without a resize). */
    repaintMap: (): void => {
      if (worldMap.open) worldMap.show(last.x, last.y, last.angle)
    },
    /** Shows or hides "Loading map…": the game has waited a while for a tile the next step reads (`update` is not called meanwhile). */
    loadingMap: (visible: boolean): void => show(wait, visible),
    update: (
      view: PlayerViewModel,
      x: number,
      y: number,
      angle: number,
      yaw: number,
      sky: SkyViewModel,
      dt: number,
    ): void => {
      last = { x, y, angle }
      // Names and heights change slowly: look them up again only after moving a couple of metres, up or
      // down too (off a deck onto the road under it).
      if (!(Math.hypot(x - located.x, y - located.y, view.z - located.z) < 2)) {
        located = { x, y, z: view.z, terrain: heightAt(x, y) }
        const here = locationAt(x, y, view.z)
        set(road, here.road ?? "")
        set(district, here.district)
      }
      const time = clockText(sky.local.hour * 3600 + sky.local.minute * 60)
      if (clock.textContent !== time) {
        clock.textContent = time
        clock.setAttribute("datetime", time)
      }
      const readout = weatherReadout(sky, located.x, located.y, located.terrain)
      if (weatherIcon.ariaLabel !== readout.word) weatherIcon.ariaLabel = readout.word
      const shape = WEATHER_ICONS[readout.icon]
      if (weatherShape.getAttribute("d") !== shape) weatherShape.setAttribute("d", shape)
      set(temperature, readout.temperature)
      show(speedo, view.vehicle !== undefined)
      if (view.vehicle !== undefined) {
        set(speed, String(kmh(view.vehicle.speed)))
        set(vehicle, view.vehicle.label)
      }
      const text = promptText(view)
      show(prompt, text !== "")
      set(prompt, text)
      show(health, view.health !== undefined && view.mode !== "dead")
      if (view.health !== undefined && health.value !== view.health) health.value = view.health
      show(killed, !view.knockedOut)
      show(knockedOut, view.knockedOut === true)
      // Killed by a blast: "Sei morto" until the player comes back at the start (`Respawn`).
      show(wasted, view.mode === "dead")
      minimap.draw(x, y, angle, yaw, view.vehicle !== undefined, reduced() ? Infinity : dt)
    },
  }
}

/** Which overlays are up when a key goes down: the title card, the full map, the settings. */
export interface Overlays {
  readonly title: boolean
  readonly map: boolean
  readonly settings: boolean
}

/** What an overlay key does. */
export type OverlayAction = "toggleMap" | "closeMap" | "toggleSettings"

/**
 * What the map control (M, Select) and the menu control (Esc, Start) do to the overlays: the map's
 * toggles the full map, unless the settings are open; the menu's closes the map when it is open,
 * else opens or closes the settings. Nothing while the title card is up, so the press that dismisses
 * it opens nothing behind it.
 */
export const overlayFor = (control: "map" | "menu", open: Overlays): OverlayAction | undefined => {
  if (open.title) return undefined
  if (control === "menu") return open.map ? "closeMap" : "toggleSettings"
  return open.settings ? undefined : "toggleMap"
}

/**
 * What a keydown does to the overlays (`overlayFor`): M is the map control and Esc the menu one;
 * held-down repeats and modified keys (Cmd+M...) do nothing. M is matched by the character it types,
 * so it is the key labelled M on any Latin layout (AZERTY too); layouts whose keys type no ASCII
 * character (Cyrillic, Greek) fall back to its position.
 */
export const overlayKey = (
  event: Pick<KeyboardEvent, "key" | "code" | "repeat" | "ctrlKey" | "metaKey" | "altKey">,
  open: Overlays,
): OverlayAction | undefined => {
  if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return undefined
  if (event.key === "Escape") return overlayFor("menu", open)
  const key = event.key.toLowerCase()
  return key === "m" || (event.code === "KeyM" && !/^[ -~]$/.test(key))
    ? overlayFor("map", open)
    : undefined
}

/**
 * Runs `overlayKey`'s action for each keydown that reaches the window, and cancels that key's
 * default: the Esc that opens the settings would go on to close them, as the browser closes an open
 * modal dialog on Esc. Add it before the title card's listener (`titleReady`), so the key that
 * dismisses the card still finds it up.
 */
export const routeOverlayKeys = (
  window: Pick<Window, "addEventListener">,
  overlays: { readonly open: () => Overlays } & Readonly<Record<OverlayAction, () => void>>,
): void => {
  window.addEventListener("keydown", (event) => {
    const action = overlayKey(event, overlays.open())
    if (action === undefined) return
    event.preventDefault()
    overlays[action]()
  })
}

/**
 * The fixed-loop update with the full map or the settings able to pause the game: `tick` while
 * `paused` is false; while it is true, `skip`, after draining the controls' press edges so presses
 * made over the pause do not act when play resumes (held keys stay held).
 */
export const pausable =
  <R>(
    paused: () => boolean,
    controls: { readonly snapshot: () => unknown },
    tick: () => R,
    skip: R,
  ) =>
  (): R => {
    if (!paused()) return tick()
    controls.snapshot()
    return skip
  }

/**
 * `source` as a loop's tick source that rests while there is nothing to do: once a frame leaves
 * `idle` true it asks for no more, until `wake`, which does nothing while the frames run. `waking`
 * runs first on waking. `source` starts afresh then, so the first frame reports 0 ms, as a loop's
 * first does: the time at rest is not caught up on.
 */
export const restingSource = <T extends FixedLoop.Tick>(
  source: FixedLoop.TickSource<T>,
  idle: () => boolean,
  waking: () => void,
) => {
  let wake = (): void => {}
  return {
    wake: (): void => wake(),
    source: FixedLoop.source<T>((onTick) => {
      let frames: FixedLoop.Subscription | undefined
      const rest = (): void => {
        frames?.stop()
        frames = undefined
      }
      const run = (): void => {
        frames = source.subscribe((tick) => {
          onTick(tick)
          if (idle()) rest()
        })
      }
      wake = () => {
        if (frames !== undefined) return
        waking()
        run()
      }
      run()
      return {
        stop: () => {
          wake = () => {}
          rest()
        },
      }
    }),
  }
}

/**
 * Starts the fixed loop so that a frame that throws (a sim step, the render or audio schedule, the
 * tile stream) stops it for good, as a failure the loop reports (`onFailure`) does, and calls
 * `halt` once with the error or the failure. Unguarded, a throw would skip the browser tick
 * source's next `requestAnimationFrame`: the last frame stays up, and nothing says the game stopped.
 */
export const startGuardedLoop = <T extends FixedLoop.Tick, E>(
  options: Omit<FixedLoop.StartOptions<T, E>, "onFailure">,
  halt: (error: unknown) => void,
) => {
  let down = false
  let driver: FixedLoop.Driver | undefined
  const fail = (error: unknown): void => {
    if (down) return
    down = true
    driver?.stop()
    halt(error)
  }
  const source = FixedLoop.source<T>((onTick) =>
    options.source.subscribe((tick) => {
      if (down) return
      try {
        onTick(tick)
      } catch (error) {
        fail(error)
      }
    }),
  )
  const started = FixedLoop.start({ ...options, source, onFailure: fail })
  if (started.ok) {
    driver = started.value
    // A source that ticks inside `subscribe` can fail before the driver is known.
    if (down) driver.stop()
  }
  return started
}
