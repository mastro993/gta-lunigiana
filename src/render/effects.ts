/**
 * The effects host and the render system that feeds it: the map's tyre marks and smoke, what the
 * wheels leave in the weather (snow tracks, spray and dust), the footprints in the snow and the
 * exhaust and breath in the cold, the wakes and splashes on the water, the damaged engines' smoke
 * and flames, the blasts and what they do to the scenery, the wildfires, the crashes' debris, the guns' flashes, streaks and marks and the blood they shed, the rockets in flight, the level crossings' arms and lights and the ambient
 * life (falling leaves, fireflies, the chimneys' smoke and the birds), made once for the page's life
 * (`makeEffects`), and `DrawEffects`, which lays the steps' skids, feeds the trails of the vehicles
 * in view and what they and the people there leave in the cold and on the water, sets off the blasts
 * and throws the crash debris near the player, gives off the damaged engines' smoke and fire and
 * feeds the ambient life round the player each frame.
 *
 * @module render/effects
 */
import { Descriptor } from "@typeonce/ritmo"
import type { Object3D } from "three"

import { unbroken } from "../sim/breaches.ts"
import { overturned, RIGS, wheelsAt } from "../sim/chassis.ts"
import { stageOf, wrecked } from "../sim/damage.ts"
import { downIn, onGround } from "../sim/felling.ts"
import {
  Breaches,
  Chassis,
  Damage,
  Driving,
  Explosion,
  Game,
  GameClock,
  Impact,
  InWater,
  Motion,
  Player,
  Pose,
  Rivers,
  Rocket,
  Shot,
  Skid,
  STEP,
  Time,
  Traffic,
  Vehicle,
  Weather,
  Wildfire,
} from "../sim/index.ts"
import { drawnZ, groundZ } from "../sim/map/ground.ts"
import { wallsNear } from "../sim/map/index.ts"
import { struckAt } from "../sim/map/struck.ts"
import { surfaceAt } from "../sim/map/surface.ts"
import { wallBehind } from "../sim/shots.ts"
import { airAt, celsiusAt, snowAspect } from "../sim/sky/climate.ts"
import { seasonOn } from "../sim/sky/leaves.ts"
import { conditionsAt, windAt } from "../sim/sky/local.ts"
import { snowyUnderfoot, underfoot } from "../sim/sky/underfoot.ts"
import { VEHICLES } from "../sim/vehicles.ts"
import { VIEW_REACH } from "../sim/view.ts"
import { FLOW, specificDischarge } from "../sim/water/flow.ts"
import { waterOver, waterUnder } from "../sim/water/rivers.ts"
import { AmbientLife } from "./ambient-life/index.ts"
import { Blasts } from "./blasts/index.ts"
import { Scenery } from "./blasts/scenery.ts"
import { Bloodshed, type BloodScene } from "./bloodshed.ts"
import { RenderClock } from "./clock.ts"
import { Cold, type ColdAir } from "./cold.ts"
import { type CrashBody, CrashDebris } from "./crash-debris.ts"
import { makeCrossings } from "./crossings.ts"
import { drawnY, groundY, yOf, zOf } from "./ground.ts"
import { Gunfire } from "./gunfire.ts"
import { Marks, TREAD } from "./marks.ts"
import { PALETTE } from "./palette.ts"
import { viewAxes } from "./pipeline.ts"
import { People, Vehicles } from "./registries.ts"
import { Rockets } from "./rockets.ts"
import { applyBurns } from "./sky/burns.ts"
import { applyShoves } from "./sky/shoves.ts"
import { Smoke } from "./smoke.ts"
import { Trails } from "./trails.ts"
import { Wakes } from "./wakes.ts"
import { WildfireView } from "./wildfire.ts"
import { PLUMES_AT_ONCE, type WreckState, Wrecks } from "./wrecks.ts"

/**
 * The map's tyre marks and smoke, the wheels' trails, the footprints, exhaust and breath of the cold, the damaged engines' smoke and flames, the blasts, the crash debris, the
 * level crossings' arms and lights and the ambient life, under `parent` for the page's life: in the scene from the first frame, so their programs
 * compile before play. `reduced` says, each frame, whether the player asks for less motion, and `yaw` which way the view looks.
 */
export const makeEffects = (
  parent: Object3D,
  { reduced, yaw }: { readonly reduced: () => boolean; readonly yaw: () => number },
) => {
  // The trails first: their snow tracks share the skid marks' draw order, and three draws a tie in the order the meshes were made,
  // so a skid shows over the track it crosses.
  const trails = new Trails()
  const effects = {
    marks: new Marks(),
    smoke: new Smoke(),
    trails,
    cold: new Cold(),
    wakes: new Wakes(),
    wrecks: new Wrecks(),
    blasts: new Blasts(),
    scenery: new Scenery(),
    wildfire: new WildfireView(),
    crashes: new CrashDebris(),
    gunfire: new Gunfire(),
    rockets: new Rockets(),
    blood: new Bloodshed(),
    crossings: makeCrossings(parent),
    life: new AmbientLife(reduced),
    yaw,
  }
  parent.add(
    effects.trails.tracks.mesh,
    effects.trails.spray.mesh,
    effects.cold.prints.mesh,
    effects.cold.vapour.mesh,
    ...effects.wakes.meshes,
    effects.marks.mesh,
    effects.smoke.mesh,
    effects.wrecks.smoke.mesh,
    effects.wrecks.flames.mesh,
    ...effects.wildfire.meshes,
    ...effects.blasts.meshes,
    ...effects.scenery.meshes,
    ...effects.crashes.meshes,
    ...effects.gunfire.meshes,
    ...effects.rockets.meshes,
    ...effects.blood.meshes,
    effects.life.leaves.mesh,
    effects.life.fireflies.points,
    effects.life.chimneys.mesh,
    ...effects.life.birds.meshes,
  )
  return effects
}
/** The host's tyre marks and smoke, the trails, the cold's footprints and vapour, the wakes, the wrecks' smoke and fire, the blasts, the crash debris and the ambient life (`makeEffects`), fed by the render schedule; its `crossings` go in as the `Crossings` service. */
export const Effects = Descriptor.Service<ReturnType<typeof makeEffects>>()("Lunigiana/Effects")

/** No wind: nobody is there to see the smoke lean. */
const CALM = { x: 0, y: 0 } as const
/** A swimmer's length and width as the water takes them, m: a grown person's, lying forward. */
const SWIMMER = { length: 1.6, width: 0.5 } as const

/** Damaged engines and blasts farther than this from the player (m) are not drawn: past the view's reach, with room for a tall plume. */
const PLUME_REACH = VIEW_REACH + 60
/**
 * Which damaged engines smoke first: burning wrecks (about to blow), then the smoking ones, white or black alike so a near one is not
 * dropped for a far one, and the charred shells' thin wisps last.
 */
const PRIORITY = { destroyed: 0, severe: 1, medium: 1, burnt: 2 } as const satisfies Record<
  Exclude<WreckState, "light">,
  number
>

/**
 * Lays the steps' Skid events as tyre marks and smoke (no smoke from a wheel under water), feeds
 * the trails of every vehicle rolling on its wheels within the view's reach of the player, and the exhaust of
 * every running one and the footprints and breath of every person there (`Cold`), sets off
 * a blast for each Explosion near the player at the drawn moment with what it throws up off the
 * scenery round it, burns the wildfires and the ground under them, throws the debris of each hard
 * Impact near the player (`CrashDebris`), draws the shots near them (`Gunfire`), the rockets in flight (`Rockets`) and the blood of whoever they hit (`Bloodshed`), gives off the smoke and fire of
 * the damaged engines near the player since the last frame, the burning ones first (by their stage
 * of damage, or the thin smoke of a shell that blew up, from their nodes as placed this frame),
 * feeds the ambient life round the player (while its switch is on), then moves them all to the
 * drawn moment's sim time.
 */
export const DrawEffects = Game.System(
  "Lunigiana/DrawEffects",
  {
    queries: {
      rockets: Game.Query({ selection: { rocket: Game.Query.read(Rocket) } }),
      player: Game.Query({
        selection: { pose: Game.Query.read(Pose), driving: Game.Query.optional(Driving) },
        with: [Player],
      }),
      vehicles: Game.Query({ selection: { damage: Game.Query.read(Damage) } }),
      rolling: Game.Query({
        selection: {
          vehicle: Game.Query.read(Vehicle),
          pose: Game.Query.read(Pose),
          motion: Game.Query.read(Motion),
          chassis: Game.Query.read(Chassis),
          damage: Game.Query.read(Damage),
          traffic: Game.Query.optional(Traffic),
        },
      }),
      wet: Game.Query({
        selection: {
          pose: Game.Query.read(Pose),
          motion: Game.Query.read(Motion),
          water: Game.Query.read(InWater),
        },
      }),
    },
    resources: {
      time: Game.System.readResource(Time),
      clock: Game.System.readResource(GameClock),
      weather: Game.System.readResource(Weather),
      rivers: Game.System.readResource(Rivers),
      breaches: Game.System.readResource(Breaches),
      fire: Game.System.readResource(Wildfire),
    },
    events: {
      skids: Game.System.readEvent(Skid),
      explosions: Game.System.readEvent(Explosion),
      impacts: Game.System.readEvent(Impact),
      shots: Game.System.readEvent(Shot),
    },
    services: {
      effects: Game.System.service(Effects),
      nodes: Game.System.service(Vehicles),
      people: Game.System.service(People),
      clock: Game.System.service(RenderClock),
    },
  },
  ({ queries, resources, events, services }) => {
    const { marks, smoke, trails, cold, wakes, wrecks, blasts, scenery, wildfire, life } =
        services.effects,
      { crashes, gunfire, blood, rockets } = services.effects
    const q = specificDischarge(resources.rivers.get(), FLOW),
      flooded = (x: number, y: number, level: number) => waterOver(x, y, level, q) !== undefined,
      shed: BloodScene = {
        behind: (way) => wallBehind(way, resources.breaches.get()),
        ground: (x, y, level) => drawnZ(x, y, groundZ(x, y, level)),
        flooded,
      }
    for (const skid of events.skids.all()) {
      // A vehicle despawned since leaves no more marks.
      const node = services.nodes.get(skid.car)
      if (node === undefined) continue
      marks.add(skid, TREAD[node.model])
      // A wheel under water (a river's, a lake's, the sea's) throws up no dust or smoke: the water
      // holds its ground down, where a car bogged in the surf sent dry sand up out of the sea.
      if (!flooded(skid.x, skid.y, skid.z)) smoke.add(skid)
    }
    const now = (resources.time.get().step + services.clock.alpha) * STEP.dt,
      dt = wrecks.frame(now)
    const me = queries.player.singleOptional(),
      at = me.ok ? me.value?.data.pose.get() : undefined,
      driving = me.ok ? me.value?.data.driving.value() : undefined,
      driven = driving === undefined ? undefined : Game.Entity.id(driving.vehicle)
    const spent = trails.frame(now)
    if (at !== undefined) {
      const weather = resources.weather.get(),
        seconds = resources.clock.get().seconds,
        air = airAt(seconds, weather),
        aspect = snowAspect(seconds),
        under = {
          ground: groundZ,
          weather: underfoot(weather, air, aspect),
          surface: surfaceAt,
          flooded,
        },
        chill: ColdAir = {
          celsius: (z) => celsiusAt(air, z),
          wind: windAt(weather, groundZ(at.x, at.y)),
          snowy: snowyUnderfoot(weather.snowLine, aspect),
          ground: groundZ,
          flooded,
        }
      for (const { entity, data } of queries.rolling.each()) {
        const pose = data.pose.get(),
          { vx, vy } = data.motion.get(),
          chassis = data.chassis.get(),
          { model } = data.vehicle.get(),
          node = services.nodes.get(entity.id)
        if (Math.hypot(pose.x - at.x, pose.y - at.y) > VIEW_REACH) continue
        const speed = vx * Math.cos(pose.angle) + vy * Math.sin(pose.angle),
          manned = data.traffic.present || entity.id === driven
        if (manned && node !== undefined && !wrecked(data.damage.get()))
          cold.exhaust(node, speed, chill, now, spent)
        const level = wheelsAt(RIGS[model].spec, chassis)
        wakes.vehicle(
          {
            id: entity.id,
            ...pose,
            vx,
            vy,
            vz: chassis.vz,
            length: VEHICLES[model].length,
            width: VEHICLES[model].width,
          },
          waterOver(pose.x, pose.y, level, q),
          now,
          spent,
        )
        // Standing, or on its side or roof: no wheel leaves a trail.
        if ((vx === 0 && vy === 0) || overturned(chassis)) continue
        trails.roll({ car: entity.id, model, ...pose, level, speed }, under, now, spent)
      }
      for (const [id, node] of services.people.entries())
        if (Math.hypot(node.position.x - at.x, node.position.z + at.y) <= VIEW_REACH) {
          cold.person(node, chill, now, spent)
          blood.person(id, node, shed, now)
        }
      for (const { entity, data } of queries.wet.each()) {
        const { x, y, angle } = data.pose.get()
        if (!data.water.get().swimming || Math.hypot(x - at.x, y - at.y) > VIEW_REACH) continue
        const water = waterUnder(x, y, q),
          { vx, vy } = data.motion.get()
        if (water !== undefined)
          wakes.swimmer(
            { id: entity.id, x, y, angle, vx, vy, vz: 0, ...SWIMMER },
            water,
            now,
            spent,
          )
      }
      life.frame(at.x, at.y, seconds, weather, air, now)
    }
    for (const blast of events.explosions.all()) {
      // A wreck despawned since (out of view) is not drawn; a rocket has no body.
      const node = services.nodes.get(blast.source)
      if (
        at === undefined ||
        (blast.model !== undefined && node === undefined) ||
        Math.hypot(blast.x - at.x, blast.y - at.y) > PLUME_REACH
      )
        continue
      // Its pieces come down on the ground on the level nearest the wreck's: a bridge's deck, not the river under it.
      const y = yOf(blast.z),
        deck = groundY(blast.x, blast.y, y)
      const wind = windAt(resources.weather.get(), blast.z)
      blasts.start(
        {
          x: blast.x,
          y,
          z: -blast.y,
          ground: (x, z) => drawnY(x, -z, deck),
          surface: (x, z) => {
            const foot = zOf(groundY(x, -z, deck))
            return flooded(x, -z, foot) ? undefined : surfaceAt(x, -z, foot)
          },
          wind: [wind.x, -wind.y],
          paint: node?.paint ?? PALETTE.outline,
        },
        now,
      )
      // On the ground or near it: one on a bridge leaves what stands under it alone.
      if (!onGround(blast.x, blast.y, blast.z)) continue
      const breaches = resources.breaches.get(),
        takes = breaches.find((b) => b.x === blast.x && b.y === blast.y)?.r ?? 0,
        before = breaches.filter((b) => b.x !== blast.x || b.y !== blast.y)
      scenery.hit(
        {
          x: blast.x,
          y: blast.y,
          ground: (x, z) => drawnY(x, -z, deck),
          season: seasonOn(resources.clock.get().seconds),
          wind,
          takes,
          down: downIn(before),
          walls: unbroken(
            wallsNear("drive", blast.x - takes, blast.y - takes, blast.x + takes, blast.y + takes),
            before,
          ),
          player: at,
        },
        now,
      )
    }
    const impacts = events.impacts.all()
    if (at !== undefined && impacts.length > 0) {
      const bodies = new Map<number, CrashBody>(),
        burnt = new Set(
          queries.vehicles
            .each()
            .flatMap(({ entity, data }) => (data.damage.get().exploded ? [entity.id] : [])),
        )
      for (const { entity, data } of queries.rolling.each()) {
        const node = services.nodes.get(entity.id)
        if (node === undefined) continue
        const { x, y, angle } = data.pose.get()
        bodies.set(entity.id, {
          model: data.vehicle.get().model,
          x,
          y,
          angle,
          centre: node.position.y,
          glass: !burnt.has(entity.id),
        })
      }
      const weather = resources.weather.get(),
        scene = {
          body: (id: number) => bodies.get(id),
          struck: struckAt,
          season: seasonOn(resources.clock.get().seconds),
          wind: windAt(weather, groundZ(at.x, at.y)),
          player: at,
          ground: drawnY,
        }
      // Out of view: none is drawn (and the tiles under it may not be in memory).
      for (const hit of impacts)
        if (Math.hypot(hit.x - at.x, hit.y - at.y) <= VIEW_REACH) crashes.impact(hit, scene, now)
    }
    for (const shot of events.shots.all())
      if (at !== undefined && Math.hypot(shot.x - at.x, shot.y - at.y) <= VIEW_REACH) {
        blood.shed(shot, shed)
        gunfire.fired(shot, {
          struck: struckAt,
          surface: surfaceAt,
          ground: drawnZ,
          flooded,
          season: seasonOn(resources.clock.get().seconds),
        })
      }
    if (impacts.length > 0) crashes.keep((id) => services.nodes.get(id) !== undefined)
    const plumes =
      at === undefined
        ? []
        : queries.vehicles.each().flatMap(({ entity, data }) => {
            const damage = data.damage.get(),
              state: WreckState = damage.exploded ? "burnt" : stageOf(damage.amount),
              node = services.nodes.get(entity.id)
            if (state === "light" || node === undefined) return []
            const away = Math.hypot(node.position.x - at.x, node.position.z + at.y)
            return away > PLUME_REACH ? [] : [{ node, state, away }]
          })
    // As many as the pools hold in full, by PRIORITY and then the nearest first (the player's own car among them).
    const first = plumes
      .sort((a, b) => PRIORITY[a.state] - PRIORITY[b.state] || a.away - b.away)
      .slice(0, PLUMES_AT_ONCE)
    for (const { node, state } of first) wrecks.emit(node, state, dt, now)
    marks.update(now)
    smoke.update(now)
    trails.update(now)
    cold.update(now)
    wakes.update(now)
    wrecks.update(now)
    const fire = resources.fire.get()
    applyBurns(fire, now)
    applyShoves(now)
    wildfire.update(
      fire,
      at,
      at === undefined ? CALM : windAt(resources.weather.get(), groundZ(at.x, at.y)),
      now,
    )
    scenery.update(now)
    blasts.update(now, viewAxes(services.effects.yaw()).back)
    crashes.update(now)
    gunfire.update(now)
    rockets.draw(
      queries.rockets
        .each()
        .map(({ entity, data }) => ({ id: entity.id, rocket: data.rocket.get() })),
      services.clock.alpha,
      now,
    )
    blood.update(
      now,
      at === undefined || blood.marks.idle
        ? 0
        : conditionsAt(
            resources.clock.get().seconds,
            resources.weather.get(),
            at.x,
            at.y,
            groundZ(at.x, at.y),
          ).rain,
    )
    life.update(now)
  },
)
