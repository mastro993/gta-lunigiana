import assert from "node:assert/strict"
import { test } from "node:test"

import {
  BufferGeometry,
  Color,
  Group,
  Light,
  type Material,
  Matrix4,
  type Object3D,
  Vector3,
  type Vector4,
} from "three"

import { lintTarget } from "../../lint.ts"
import { forwardSpeed } from "../../sim/body.ts"
import { tiltOf, turn } from "../../sim/chassis.ts"
import { UNDAMAGED } from "../../sim/damage.ts"
import { brakePedal } from "../../sim/drivetrain.ts"
import { isTrafficEdge } from "../../sim/edges.ts"
import {
  CarInput,
  Chassis,
  Damage,
  Game,
  PlayerInput,
  makeRuntime,
  Motion,
  PlayerView,
  Pose,
  type PoseValue,
  PrevPose,
  SetPlayer,
  SetWeather,
  setup,
  STEP,
  update,
  Vehicle,
} from "../../sim/index.ts"
import { atGrade, roadLevel } from "../../sim/map/ground.ts"
import { graph, MAP } from "../../sim/map/index.ts"
import { LOWERING } from "../../sim/rail/barriers.ts"
import { carsOf } from "../../sim/rail/consist.ts"
import { LINES, pointAt } from "../../sim/rail/lines.ts"
import { TRAINS } from "../../sim/rail/models.ts"
import { trainDraft } from "../../sim/rail/service.ts"
import { aboard, aiTrain, MONZONE, RIOLO, setCrossing, TrainWorld } from "../../sim/rail/testing.ts"
import {
  alongLane,
  endNode,
  lanePoint,
  laneOf,
  laneSide,
  roadOf,
  walkSide,
} from "../../sim/route.ts"
import { animal, parkedCar, pedestrian, rollingChassis, trafficCar } from "../../sim/spawning.ts"
import { press, scripted, type Timeline } from "../../sim/testing-controls.ts"
import {
  BATTISTI,
  battistiTraffic,
  burning,
  door,
  drown,
  LOOK,
  ON_BATTISTI,
  stage,
  straightOn,
  wear,
  World,
} from "../../sim/testing.ts"
import { VEHICLE_MODELS, VEHICLES } from "../../sim/vehicles.ts"
import { vehicleBody, vehicleNode, wheelLayout } from "../actors.ts"
import { AnimalNode } from "../animals.ts"
import { FIREBALL, FLASH } from "../blasts.ts"
import { actorMaterial, linear, solidMaterial, vehicleMaterial } from "../geometry.ts"
import type { WeatherDetail } from "../graphics.ts"
import { yOf } from "../ground.ts"
import {
  Animals,
  Crossings,
  Cut,
  Effects,
  makeEffects,
  makeRegistries,
  People,
  placeVehicle,
  render,
  RenderClock,
  Sky,
  Trains,
  Vehicles,
} from "../index.ts"
import { PALETTE } from "../palette.ts"
import { PERSON_FRAMES, PersonNode } from "../people.ts"
import { CUT_UNIFORMS } from "../see-through.ts"
import { SeeThrough } from "../sightline.ts"
import { signalLampMaterials, vehicleLampMaterials } from "../sky/glow.ts"
import { SkyHost } from "../sky/host.ts"
import type { LitCar } from "../sky/night-lights.ts"
import { shownProxy } from "../testing.ts"
import { TrainNode } from "../train.ts"
import { PLUMES_AT_ONCE } from "../wrecks.ts"
import { type Underpass, underpassesAround, walkEdgeOf } from "./underpasses.ts"

/**
 * A runtime of `seed` drawing into a scene of its own with every service the render schedule reads: the `keys`, the registries,
 * the effects with their level crossings, the sky, the see-through cut and the render clock (`clock.alpha`, written by the test).
 */
const drawing = (seed: number, keys: Timeline = []) => {
  const scene = new Group(),
    registries = makeRegistries(scene),
    effects = makeEffects(scene, { reduced: () => false }),
    sky = new SkyHost(scene, { reduced: () => false }),
    cut = new SeeThrough({ yaw: 0, texelsPerMetre: 8, view: { y: 270 } }, () => false),
    clock = { alpha: 0 }
  const made = makeRuntime({
    seed,
    services: Game.Runtime.services(
      Game.Runtime.service(PlayerInput, scripted(keys)),
      Game.Runtime.service(People, registries.people),
      Game.Runtime.service(Animals, registries.animals),
      Game.Runtime.service(Vehicles, registries.vehicles),
      Game.Runtime.service(Trains, registries.trains),
      Game.Runtime.service(RenderClock, clock),
      Game.Runtime.service(Effects, effects),
      Game.Runtime.service(Crossings, effects.crossings),
      Game.Runtime.service(Sky, sky),
      Game.Runtime.service(Cut, cut),
    ),
  })
  assert.ok(made.ok)
  return { runtime: made.value, scene, ...registries, effects, sky, cut, clock }
}

/** The render y of the feet `cut` is handed each frame from here on (the last is the frame just drawn). */
const feetOf = (cut: SeeThrough): Array<number> => {
  const feet: Array<number> = [],
    follow = cut.follow.bind(cut)
  cut.follow = (x, y, z, height, now) => {
    feet.push(y)
    follow(x, y, z, height, now)
  }
  return feet
}

// Regression: detached vehicle nodes kept their x-ray geometry, so despawned traffic leaked GPU buffers.
test("registries: a detached node frees its own geometry (frames, pool, proxy), not its vehicle's or train's shared body", () => {
  const { people, animals, vehicles, trains } = makeRegistries(new Group())
  const car = vehicles.ensure(1, () => vehicleNode("panda", 0xb8312b, solidMaterial))
  const train = trains.ensure(4, () => new TrainNode("atr220", solidMaterial))
  const person = people.ensure(2, () => new PersonNode(LOOK, solidMaterial, 2))
  const cat = animals.ensure(
    3,
    () =>
      new AnimalNode(
        { species: "cat", coat: 0x8a857c, patch: 0x4e4a45, size: 1 },
        solidMaterial,
        3,
      ),
  )
  const freed = new Set<string>()
  const watch = (
    name: string,
    geometry: { addEventListener: (type: "dispose", listener: () => void) => void },
  ) => geometry.addEventListener("dispose", () => freed.add(name))
  car.showXray(true)
  watch("car x-ray", shownProxy(car)!.geometry)
  watch("car body", car.body.geometry)
  train.showXray(true)
  for (const [k, part] of train.cars.entries()) {
    watch(`train car ${k} x-ray`, shownProxy(part)!.geometry)
    watch(`train car ${k} body`, part.body.geometry)
  }
  // Blown up, it is left a charred shell: shared like the intact body.
  car.body.geometry = vehicleBody("panda", 0xb8312b, true)
  watch("car shell", car.body.geometry)
  // The person shows its walking, running and lying proxies in turn.
  person.showXray(true)
  for (const [gait, speed, down] of [
    ["walk", 1.4, false],
    ["run", 4, false],
    ["lying", 0, true],
  ] as const) {
    person.speed = speed
    person.lie(down, false)
    person.pose()
    watch(`person ${gait} x-ray`, shownProxy(person)!.geometry)
  }
  watch("person pool", person.pool.geometry)
  for (const name of PERSON_FRAMES) watch(`person ${name}`, person.frames.get(name))
  watch("cat pool", cat.pool.geometry)
  for (const name of ["stand", "step1", "step2"] as const)
    watch(`cat ${name}`, cat.frames.get(name))
  assert.ok(vehicles.remove(1) && people.remove(2) && animals.remove(3) && trains.remove(4))
  assert.deepEqual([...freed].sort(), [
    "car x-ray",
    "cat pool",
    "cat stand",
    "cat step1",
    "cat step2",
    "person angry",
    "person confused",
    "person drag1",
    "person drag2",
    "person lying x-ray",
    "person pool",
    "person run x-ray",
    "person run1",
    "person run2",
    "person shock",
    "person stand",
    "person struggle1",
    "person struggle2",
    "person swim1",
    "person swim2",
    "person talk",
    "person walk x-ray",
    "person walk1",
    "person walk2",
    "train car 0 x-ray",
    "train car 1 x-ray",
    "train car 2 x-ray",
  ])
  assert.equal(car.parent, null)
  assert.equal(train.parent, null)
})

test("a charred shell is its model's body darkened toward charcoal, shaped the same, one per model and paint", () => {
  for (const model of VEHICLE_MODELS) {
    const intact = vehicleBody(model, 0xb8312b),
      shell = vehicleBody(model, 0xb8312b, true)
    assert.equal(vehicleBody(model, 0xb8312b, true), shell, `${model}: shared`)
    assert.notEqual(vehicleBody(model, 0x3d6155, true), shell, `${model}: one per paint`)
    assert.notEqual(shell, intact)
    assert.deepEqual(
      shell.getAttribute("position").array,
      intact.getAttribute("position").array,
      `${model}: the same shape`,
    )
    // Every part (linear RGB) a grey, its hue burnt off, a quarter as light or less, and none lighter than a sixth of white.
    const was = intact.getAttribute("color").array,
      now = shell.getAttribute("color").array,
      soot = linear(PALETTE.outline)
    const light = (c: ArrayLike<number>, i: number) =>
      0.2126 * c[i]! + 0.7152 * c[i + 1]! + 0.0722 * c[i + 2]!
    for (let i = 0; i < was.length; i += 3) {
      const spread =
        Math.max(now[i]!, now[i + 1]!, now[i + 2]!) - Math.min(now[i]!, now[i + 1]!, now[i + 2]!)
      assert.ok(
        spread <= Math.max(...soot) - Math.min(...soot) + 1e-6,
        `${model}: vertex ${i / 3} is ${now.slice(i, i + 3).join(",")}`,
      )
      assert.ok(
        light(now, i) <= Math.max(light(was, i) / 4, light(soot, 0) * 1.5) && light(now, i) < 1 / 6,
        `${model}: vertex ${i / 3} ${light(was, i)} → ${light(now, i)}`,
      )
    }
  }
})

test("the host schedules (render, audio) read the world and never write it", async () => {
  const { runtime, schedules, describe = {} } = await lintTarget()
  runtime.debug.nameSchedules({ ...schedules, ...describe })
  const described = runtime.debug.describe()
  assert.deepEqual(Object.keys(describe), ["render", "audio"])
  for (const name of Object.keys(describe)) {
    const steps = described.schedules.find((s) => s.name === name)?.steps ?? []
    const names = new Set(steps.flatMap((step) => (step.kind === "system" ? [step.system] : [])))
    const systems = described.systems.filter((s) => names.has(s.name))
    assert.ok(systems.length > 0, `${name} has systems`)
    for (const s of systems) {
      const writes = [
        ...s.queries.flatMap((q) => q.writes),
        ...s.resources.writes,
        ...s.events.writes,
        ...(Object.values(s.commands).flat() as Array<unknown>),
      ]
      assert.deepEqual(writes, [], `${s.name} writes the world`)
    }
  }
})

// Regression: people and cars were drawn with the terrain's material, so above the snow line they turned to white stipple.
test("the render schedule draws people, animals, trains and the crossings' arms with the actor material and vehicles with the vehicle material: cloud shadows, no snow or wet on them", () => {
  const { runtime, people, animals, vehicles, trains, effects } = drawing(42)
  assert.ok(runtime.tick(setup).ok && runtime.tick(render).ok)
  const walkers = [...people.entries()].map(([, node]) => node),
    beasts = [...animals.entries()].map(([, node]) => node),
    cars = [...vehicles.entries()].map(([, node]) => node),
    carriages = [...trains.entries()].flatMap(([, node]) => node.cars),
    barriers = effects.crossings.boxes.flatMap((box) => box?.barriers ?? [])
  assert.ok(
    walkers.length > 0 && beasts.length > 0 && cars.length > 0 && carriages.length > 0,
    "the spawn has people, animals, cars and a train at Monzone",
  )
  for (const node of [...walkers, ...beasts, ...carriages])
    assert.equal(node.body.material, actorMaterial)
  for (const node of cars) assert.equal(node.body.material, vehicleMaterial)
  assert.ok(barriers.length > 0)
  for (const { arm, skirt } of barriers)
    assert.ok(arm.material === actorMaterial && skirt.material === actorMaterial)
})

// Regression: with every frame made when first shown, a crowd taking fright made all its running frames on one tick.
test("a render tick makes at most one frame of a fright ahead, until everyone out has theirs; a person gone makes no more", () => {
  const { runtime, people } = drawing(42),
    fright = ["run1", "run2", "shock"] as const
  assert.ok(runtime.tick(setup).ok && runtime.tick(render).ok)
  const nodes = [...people.entries()].map(([id, node]) => ({ id, node }))
  const made = () =>
    nodes.map(({ node }) => fright.filter((frame) => node.frames.has(frame)).length)
  const sum = (counts: ReadonlyArray<number>) => counts.reduce((a, b) => a + b, 0)
  assert.ok(nodes.length > 2, `${nodes.length} people out`)
  assert.equal(sum(made()), 0, "none on the tick that makes the people's own frames")
  const tick = () => {
    const before = sum(made()),
      id = new BufferGeometry().id
    assert.ok(runtime.tick(render).ok)
    const geometries = new BufferGeometry().id - id - 1
    assert.equal(geometries, sum(made()) - before, "nothing made but the frame ahead")
    return geometries
  }
  assert.deepEqual([tick(), tick()], [1, 1])
  const newest = nodes.toSorted((a, b) => b.node.id - a.node.id)[0]!
  assert.equal(made()[nodes.indexOf(newest)], 2, "the newest person's first")
  assert.ok(people.remove(newest.id))
  for (let left = 3 * (nodes.length - 1); left > 0; left--) assert.equal(tick(), 1)
  assert.equal(tick(), 0, "everyone has theirs")
  assert.deepEqual(
    made(),
    nodes.map((n) => (n === newest ? 2 : 3)),
    "the person gone made no more",
  )
})

/** Every lit car or train `sky` is handed from here on, by `car`. */
const beamsOf = (sky: SkyHost): Array<LitCar> => {
  const beams: Array<LitCar> = [],
    car = sky.car.bind(sky)
  sky.car = (lit) => {
    beams.push(lit)
    car(lit)
  }
  return beams
}

test("lamps: the player's car and traffic shine and get the sky's headlight beams, parked cars stay dark", () => {
  const { runtime, vehicles, sky } = drawing(42, press(0, "action")),
    beams = beamsOf(sky)
  const { x, y, angle } = ON_BATTISTI,
    along = (m: number) => ({ x: x + Math.cos(angle) * m, y: y + Math.sin(angle) * m, angle })
  const paint = { driven: 0xb8312b, parked: 0x3d6155, traffic: 0x1d2b4f }
  const cast = {
    cars: [
      parkedCar("panda", paint.driven, ON_BATTISTI),
      parkedCar("panda", paint.parked, along(-12)),
    ],
    traffic: [battistiTraffic(paint.traffic, along(25))],
  }
  assert.ok(runtime.tick(setup).ok && runtime.tick(stage(door(ON_BATTISTI), cast)).ok)
  assert.ok(runtime.tick(update).ok, "the player gets into the car at the door")
  assert.ok(runtime.tick(render).ok)
  const id = (color: number) => runtime.inspect(World).vehicles.find((v) => v.color === color)!.id
  const driven = id(paint.driven),
    parked = id(paint.parked),
    traffic = id(paint.traffic)
  assert.equal(
    vehicles.get(driven)?.lamps.material,
    vehicleLampMaterials.lit({ brake: false }),
    "the player's car, standing with the pedal up",
  )
  assert.notEqual(vehicles.get(traffic)?.lamps.material, vehicleLampMaterials.off, "traffic")
  assert.equal(vehicles.get(parked)?.lamps.material, vehicleLampMaterials.off, "a parked car")
  assert.deepEqual(
    beams.map((lit) => [lit.id, lit.driven] as const).sort(([a], [b]) => a - b),
    (
      [
        [driven, true],
        [traffic, false],
      ] as const
    ).toSorted(([a], [b]) => a - b),
    "only the lit cars reach the sky, the player's marked",
  )
})

test("trains: the player's and an AI train shine, the player's beam in the driven slot from its leading nose, its x-ray shown and the cut at its cab; a train left alone stays dark", () => {
  const { runtime, trains, sky } = drawing(42),
    beams = beamsOf(sky)
  const line = LINES[MONZONE.line]!,
    mid = (MONZONE.s0 + MONZONE.s1) / 2
  // The player's train first (\`aboard\` boards the first), its cab facing back down the line; an AI train dwelling 400 m on, and
  // one left alone 400 m back.
  const stand = (s: number, facing: 1 | -1) =>
    trainDraft("atr220", { line: line.index, s, facing, v: 0 })
  const cast = {
    trains: [stand(mid, -1), aiTrain(mid + 400, 1, 0, 10 ** 6), stand(mid - 400, 1)],
  }
  assert.ok(runtime.tick(setup, stage(door(ON_BATTISTI), cast), aboard, render).ok)
  const at = (s: number) => runtime.inspect(TrainWorld).trains.find((t) => t.s === s)!.id
  const mine = at(mid),
    ai = at(mid + 400),
    left = at(mid - 400)
  const lit = (id: number) => {
    const node = trains.get(id)!
    return [node.cars[0]!.lamps!.head.material, node.cars.at(-1)!.lamps!.tail.material]
  }
  const { on, off } = signalLampMaterials
  assert.deepEqual(lit(mine), [on, on], "the player's train")
  assert.deepEqual(lit(ai), [on, on], "the AI train")
  assert.deepEqual(lit(left), [off, off], "the train left alone")
  assert.deepEqual(
    beams.map((b) => [b.id, b.driven] as const).sort(([a], [b]) => a - b),
    (
      [
        [mine, true],
        [ai, false],
      ] as const
    ).toSorted(([a], [b]) => a - b),
    "the lit trains reach the sky, the player's marked",
  )
  // The beam is handed 2 m behind the leading nose (the sky's spot stands 2 m ahead of what it is handed), 0.25 m under the lamps.
  const beam = beams.find((b) => b.id === mine)!,
    nose = pointAt(line, mid)
  assert.ok(
    Math.hypot(
      beam.x + Math.cos(beam.angle) * 2 - nose.x,
      beam.y + Math.sin(beam.angle) * 2 - nose.y,
    ) < 0.05,
    "the spot at the leading nose",
  )
  assert.ok(Math.abs(beam.z + 0.25 - (yOf(nose.z) + 1.8)) < 0.05, "at the head lamps' height")
  assert.ok(
    trains.get(mine)!.cars.every((car) => shownProxy(car) !== undefined),
    "the driven train's x-ray",
  )
  assert.ok(
    [ai, left].every((id) => trains.get(id)!.cars.every((car) => shownProxy(car) === undefined)),
    "no other train's",
  )
  // The cut round the driver's place in the active cab, `door` m behind the nose, the train's height tall.
  const cab = pointAt(line, mid + TRAINS.atr220.door),
    centre = CUT_UNIFORMS.uCutCentre.value
  assert.ok(Math.hypot(centre.x - cab.x, -centre.z - cab.y) < 0.05, "the cut at the cab")
  assert.ok(Math.abs(centre.y - (yOf(cab.z) + TRAINS.atr220.height / 2)) < 0.05)
})

test("the level crossings are drawn as the sim has them at the drawn moment: a box lowering for 6 s and half a step is halfway down and lit", () => {
  const { runtime, effects, clock } = drawing(42)
  assert.ok(runtime.tick(setup, stage(door(ON_BATTISTI))).ok)
  // Setup takes no step: the drawn moment is step 0 plus the alpha.
  const since = -(LOWERING / 2) / STEP.dt
  assert.ok(
    runtime.tick(setCrossing(RIOLO, { phase: "lowering", since, from: 0, demanded: 0 }), render).ok,
  )
  const shown = effects.crossings.boxes[RIOLO]!
  for (const barrier of shown.barriers)
    assert.ok(Math.abs(barrier.arm.rotation.z - Math.PI / 4) < 1e-9, "halfway down")
  assert.equal(shown.lenses.material, signalLampMaterials.on)
  clock.alpha = 0.5
  assert.ok(runtime.tick(render).ok)
  const half = (0.5 / (LOWERING / STEP.dt)) * (Math.PI / 2)
  for (const barrier of shown.barriers)
    assert.ok(Math.abs(barrier.arm.rotation.z - (Math.PI / 4 - half)) < 1e-9, "half a step on")
  for (const [i, box] of effects.crossings.boxes.entries())
    if (i !== RIOLO && box !== undefined) assert.equal(box.lenses.material, signalLampMaterials.off)
})

// Regression: drawn at the last step's s, a train judders at the sim's 60 Hz on a faster display.
test("a moving train is drawn at its s blended between the last two steps at the render alpha", () => {
  const { runtime, trains, clock } = drawing(42)
  const line = LINES[MONZONE.line]!,
    start = (MONZONE.s0 + MONZONE.s1) / 2
  const moving = trainDraft("atr220", { line: line.index, s: start, facing: 1, v: 20 })
  assert.ok(runtime.tick(setup, stage(door(ON_BATTISTI), { trains: [moving] }), update).ok)
  const motion = runtime.inspect(TrainWorld).trains.find((t) => t.prev === start)!
  assert.ok(motion.s - motion.prev > 0.2, "it moved in the step")
  clock.alpha = 0.5
  assert.ok(runtime.tick(render).ok)
  const lead = trains.get(motion.id)!.cars[0]!,
    [pose] = carsOf(line, (motion.prev + motion.s) / 2, 1, "atr220")
  assert.ok(
    lead.position.distanceTo(new Vector3(pose!.x, yOf(pose!.z), -pose!.y)) < 1e-6,
    `the lead car ${lead.position.x - pose!.x} m off the blended pose`,
  )
})

test("a vehicle's node sits at its centre of mass between the last two steps, and its wheels touch down where the sim's tilted body has them", () => {
  const node = vehicleNode("carabinieri", 0x1d2b4f, solidMaterial)
  const { cg, wheels } = VEHICLES.carabinieri,
    dt = STEP.dt
  const prev = { x: 10, y: 20, angle: 0.3 },
    pose = { x: 11, y: 20.5, angle: 0.4 }
  const chassis = {
    z: 300,
    vz: 3,
    pitch: 0.2,
    pitchRate: 0.6,
    roll: -0.15,
    rollRate: -1.2,
    steer: 0,
    gear: 0,
    shiftUntil: 0,
  }
  const near = (a: number, b: number, what: string) =>
    assert.ok(Math.abs(a - b) < 1e-9, `${what}: ${a} vs ${b}`)
  placeVehicle(node, prev, pose, chassis, 0)
  near(node.position.x, 10, "x at the previous step")
  near(node.position.y, yOf(300 - 3 * dt), "height stepped back along vz")
  near(node.position.z, -20, "three z = −north")
  near(node.rotation.z, 0.2 - 0.6 * dt, "pitch stepped back")
  near(node.rotation.x, -0.15 + 1.2 * dt, "roll stepped back")
  near(node.rotation.y, 0.3, "heading at the previous step")
  placeVehicle(node, prev, pose, chassis, 1)
  near(node.position.y, yOf(300), "height at the current step")
  near(node.body.position.y, -cg, "the body hangs its ground line cg under the node")
  node.showXray(true)
  near(shownProxy(node)!.position.y, -cg, "and so does its x-ray proxy")
  node.updateMatrixWorld(true)
  const tilt = tiltOf(chassis.pitch, chassis.roll),
    c = Math.cos(pose.angle),
    s = Math.sin(pose.angle)
  for (const w of wheels) {
    const drawn = node.body.localToWorld(new Vector3(w.x, 0, -w.y))
    const t = turn({ f: w.x, l: w.y, u: -cg }, tilt)
    const sim = new Vector3(
      pose.x + t.f * c - t.l * s,
      yOf(chassis.z + t.u),
      -(pose.y + t.f * s + t.l * c),
    )
    assert.ok(
      drawn.distanceTo(sim) < 1e-9,
      `wheel at ${w.x}, ${w.y}: drawn ${drawn.toArray()} vs sim ${sim.toArray()}`,
    )
  }
})

// Regression: across the step a tumbling car folds its angles (heading + π, pitch π − pitch, roll + π), the drawn body swung 2.7 m off.
test("a car flipping end over end is drawn turning smoothly across the step its angles fold", () => {
  const roof = (node: ReturnType<typeof vehicleNode>) => {
    node.updateMatrixWorld(true)
    return node.body.localToWorld(new Vector3(1.6, 1.5, -0.7))
  }
  const dt = STEP.dt,
    rate = 3,
    angle = 0.3
  // The truth, unfolded: pitch crosses vertical from 1.55 to 1.55 + 3·dt.
  const truth = {
    z: 300,
    vz: 0,
    pitch: 1.55 + rate * dt,
    pitchRate: rate,
    roll: 0.1,
    rollRate: 0,
    steer: 0,
    gear: 0,
    shiftUntil: 0,
  }
  const folded = {
    ...truth,
    pitch: Math.PI - truth.pitch,
    pitchRate: -rate,
    roll: truth.roll - Math.PI,
  }
  const prev = { x: 0, y: 0, angle },
    pose = { x: 0, y: 0, angle: angle + Math.PI }
  const a = vehicleNode("panda", 0xb8312b, solidMaterial),
    b = vehicleNode("panda", 0xb8312b, solidMaterial)
  for (const alpha of [0, 0.25, 0.5, 0.75, 1]) {
    placeVehicle(a, prev, { ...prev }, truth, alpha)
    placeVehicle(b, prev, pose, folded, alpha)
    const off = roof(a).distanceTo(roof(b))
    assert.ok(off < 1e-9, `at alpha ${alpha} the roof is drawn ${off} m off`)
  }
})

test("wheels are drawn where the sim has them, on the ground line: three on the Ape, the truck's rear axle as a tandem", () => {
  assert.equal(wheelLayout("ape").length, 3)
  assert.deepEqual(
    wheelLayout("panda"),
    VEHICLES.panda.wheels.map((w) => ({ x: w.x, z: -w.y })),
  )
  const axles = [...new Set(wheelLayout("truck").map((w) => w.x.toFixed(2)))]
  assert.deepEqual(
    axles,
    ["2.80", "-1.20", "-2.50"],
    "the sim's one rear axle at −1.85 drawn as two, 1.3 m apart",
  )
  for (const model of VEHICLE_MODELS) {
    const body = vehicleNode(model, 0xb8312b, solidMaterial).body.geometry
    body.computeBoundingBox()
    assert.ok(Math.abs(body.boundingBox!.min.y) < 1e-6, `${model}: the tyres touch y = 0`)
  }
})

/** `along` m down Via Cesare Battisti, in a Panda's lane. */
const on = (along: number): PoseValue => ({
  ...lanePoint(laneOf(BATTISTI.edge, BATTISTI.forward), along, laneSide(BATTISTI, "panda")),
  angle: ON_BATTISTI.angle,
})
/** A Panda at `pose` that blew up: a charred shell. */
const shell = (pose: PoseValue) =>
  Game.Command.spawn(
    [Vehicle, { model: "panda", color: 0x8b8170 }],
    [Pose, pose],
    [PrevPose, pose],
    [Motion, { vx: 0, vy: 0, spin: 0 }],
    [CarInput, { throttle: 0, steer: 0, handbrake: true }],
    [Chassis, rollingChassis("panda", pose, 0)],
    [Damage, { ...UNDAMAGED, amount: 1, exploded: true }],
  )
/** The game drawn into a scene of its own, the player on foot 55 m down the road and the `cars` on it; `frame` steps and draws. */
const drawn = (cars: ReadonlyArray<ReturnType<typeof burning>>) => {
  const { runtime, vehicles, effects } = drawing(1)
  assert.ok(runtime.tick(setup).ok)
  assert.ok(runtime.tick(stage(door(on(55)), { cars })).ok)
  assert.ok(runtime.tick(render).ok)
  return { vehicles, effects, frame: () => assert.ok(runtime.tick(update, render).ok) }
}
/** A pose `m` metres along ON_BATTISTI's heading from it. */
const along = (m: number) => ({
  ...ON_BATTISTI,
  x: ON_BATTISTI.x + Math.cos(ON_BATTISTI.angle) * m,
  y: ON_BATTISTI.y + Math.sin(ON_BATTISTI.angle) * m,
})

/** Every light under `root`. */
const lightsIn = (root: Object3D) => {
  let count = 0
  root.traverse((o) => {
    if (o instanceof Light) count++
  })
  return count
}

test("brake lamps: a traffic car braking lights them, noon or night (the material's day term), and a dead one shows none", () => {
  const { runtime, vehicles } = drawing(42)
  const paint = { braking: 0x1d2b4f, dead: 0x3d6155 }
  // Far over its town road's cruise, so its driver brakes; the dead one 30 m on, its engine wrecked.
  const cast = {
    traffic: [
      battistiTraffic(paint.braking, ON_BATTISTI, 25),
      battistiTraffic(paint.dead, along(30)),
    ],
  }
  assert.ok(runtime.tick(setup).ok && runtime.tick(stage(door(along(-40)), cast)).ok)
  assert.ok(runtime.tick(update).ok && runtime.tick(render).ok)
  const of = (color: number) => {
    const id = runtime.inspect(World).vehicles.find((v) => v.color === color)!.id
    return { id, node: vehicles.get(id)! }
  }
  const braking = of(paint.braking)
  const seen = runtime.inspect(World).vehicles.find((v) => v.id === braking.id)!
  assert.ok(
    brakePedal(seen.input.throttle, forwardSpeed(seen, seen.angle)),
    `throttle ${seen.input.throttle} at ${forwardSpeed(seen, seen.angle)} m/s: on the brakes`,
  )
  assert.equal(braking.node.signal, undefined, "BATTISTI ends at a bend, no junction")
  assert.equal(braking.node.lamps.material, vehicleLampMaterials.lit({ brake: true }))
  const day = vehicleLampMaterials.lit({ brake: true }).uniforms["uDay"]!.value as Vector4
  assert.equal(day.y, 1, "its tail lamps shine by day, as they do by night")
  assert.ok(runtime.tick(wear(1)).ok && runtime.tick(render).ok)
  for (const color of [paint.braking, paint.dead])
    assert.equal(
      of(color).node.lamps.material,
      vehicleLampMaterials.off,
      "its engine dead, no lamp lit",
    )
})

test("brake lamps: a traffic car braking lights them no more once its engine is drowned", () => {
  const { runtime, vehicles } = drawing(42),
    cast = { traffic: [battistiTraffic(0x1d2b4f, ON_BATTISTI, 25)] }
  assert.ok(runtime.tick(setup).ok && runtime.tick(stage(door(along(-40)), cast)).ok)
  assert.ok(runtime.tick(update).ok && runtime.tick(render).ok)
  const id = runtime.inspect(World).vehicles.find((v) => v.color === 0x1d2b4f)!.id,
    lamps = () => vehicles.get(id)!.lamps.material
  assert.equal(lamps(), vehicleLampMaterials.lit({ brake: true }))
  assert.ok(runtime.tick(drown).ok && runtime.tick(render).ok)
  assert.equal(lamps(), vehicleLampMaterials.off)
})

/** A traffic car's 10 s on down Via Cesare Battisti in game `seed`: its pedal's changes, its brake lamps', and the most of those within a second. */
const lampsDriving = (seed: number) => {
  const { runtime, vehicles } = drawing(seed)
  assert.ok(
    runtime.tick(setup).ok &&
      runtime.tick(
        stage(door(along(-40)), { traffic: [battistiTraffic(0x1d2b4f, ON_BATTISTI, 8)] }),
      ).ok,
  )
  let pedals = 0,
    pedal = false,
    lit = false,
    shownChanges = 0,
    worst = 0
  const changes: Array<number> = []
  for (let frame = 0; frame < 600; frame++) {
    assert.ok(runtime.tick(update).ok && runtime.tick(render).ok)
    const seen = runtime.inspect(World).vehicles[0]!,
      now = frame / 60,
      pressed = brakePedal(seen.input.throttle, forwardSpeed(seen, seen.angle))
    if (pressed !== pedal) pedals++
    pedal = pressed
    const shown = vehicles.get(seen.id)!.brake?.lit ?? false
    if (shown !== lit) {
      shownChanges++
      changes.push(now)
      while (changes[0]! <= now - 1) changes.shift()
      worst = Math.max(worst, changes.length)
    }
    lit = shown
  }
  return { pedals, shownChanges, worst }
}

test("brake lamps: a traffic car driving on down Via Cesare Battisti holds them through its pedal's brief dabs, changing them at most 3 times a second", () => {
  // What the street's traffic and walkers do is the seed's: in about half the games the driver brakes without a dab.
  const dabbed = [41, 42, 43, 44, 45, 46, 47, 48].some((seed) => {
    const { pedals, shownChanges, worst } = lampsDriving(seed)
    assert.ok(shownChanges > 0, "it brakes on the way: they light")
    assert.ok(shownChanges <= pedals, `${shownChanges} brake lamp changes for ${pedals}`)
    assert.ok(worst <= 3, `${worst} brake lamp changes within a second`)
    return shownChanges < pedals
  })
  assert.ok(dabbed, "held through the pedal's dabs")
})

test("indicators: a traffic car nearing a junction it turns left at blinks its left indicators; no shader or light is added", () => {
  const { runtime, vehicles, scene, sky } = drawing(42)
  const approach = straightOn(BATTISTI),
    junction = endNode(approach.edge, approach.forward),
    lane = laneOf(approach.edge, approach.forward)
  const left = graph
    .edgesAt(junction)
    .filter((edge) => edge !== approach.edge && isTrafficEdge(edge))
    .map((edge) => ({ edge, forward: graph.edgeA(edge) === junction }))
    .find((step) => {
      const out = laneOf(step.edge, step.forward)
      return lane.dx * out.dy - lane.dy * out.dx > 0.5
    })!
  const at = {
    ...lanePoint(lane, lane.length - 12, laneSide(approach, "panda")),
    angle: Math.atan2(lane.dy, lane.dx),
  }
  const car = trafficCar(
    "panda",
    0x1d2b4f,
    at,
    0,
    { ...approach, side: laneSide(approach, "panda") },
    left,
  )
  assert.ok(runtime.tick(setup).ok && runtime.tick(stage(door(along(-40)), { traffic: [car] })).ok)
  const lights = lightsIn(scene)
  const shown = new Set<Material>()
  for (let frame = 0; frame < 60; frame++) {
    assert.ok(runtime.tick(update).ok && runtime.tick(render).ok)
    const node = vehicles.get(runtime.inspect(World).vehicles[0]!.id)!
    assert.deepEqual(
      { node: node.signal?.node, side: node.signal?.side },
      { node: junction, side: "left" },
      `frame ${frame}`,
    )
    shown.add(node.lamps.material as Material)
  }
  const lit = new Set<Material>(
      [false, true].map((brake) => vehicleLampMaterials.lit({ brake, blink: "left" })),
    ),
    dark = new Set<Material>([false, true].map((brake) => vehicleLampMaterials.lit({ brake })))
  assert.ok(
    [...shown].some((m) => lit.has(m)),
    "lit half the blink",
  )
  assert.ok(
    [...shown].some((m) => dark.has(m)),
    "dark the other half",
  )
  assert.ok(
    [...shown].every((m) => lit.has(m) || dark.has(m)),
    "only its left indicators",
  )
  assert.equal(lightsIn(scene), lights, "the bloom gives the glow: no light added")
  assert.equal(sky.reduced(), false)
})

/** The colours of the engine smoke in the air. */
const smokeColors = ({ smoke }: ReturnType<typeof makeEffects>["wrecks"]) =>
  Array.from({ length: smoke.mesh.count }, (_, i) =>
    new Color().fromArray(smoke.mesh.instanceColor!.array, i * 3).getHex(),
  )

test("a burning wreck that blows up: a blast where it stood, then a charred shell giving off a thin smoke and no flames", () => {
  // The wreck 25 m down the road from the player, its fuse burning down 0.5 s from now.
  const { vehicles, effects, frame } = drawn([burning("panda", on(30), 30)])
  const node = [...vehicles.entries()][0]![1],
    { wrecks, blasts } = effects
  let frames = 0
  while (blasts.fireball.mesh.count === 0 && frames++ < 60) {
    assert.equal(node.body.geometry, vehicleBody("panda", 0x8b8170), "intact until it blows")
    assert.equal(node.body.material, vehicleMaterial, "its body glinting")
    assert.ok(node.lamps.visible, "its lamps with it")
    frame()
  }
  assert.ok(
    frames > 10 && wrecks.flames.mesh.count > 0,
    `blew after ${frames} frames, burning till then`,
  )
  assert.deepEqual(
    [blasts.flash.mesh.count, blasts.fireball.mesh.count],
    [FLASH.count, FIREBALL.count],
  )
  const flash = new Matrix4()
  blasts.flash.mesh.getMatrixAt(0, flash)
  const off = new Vector3().setFromMatrixPosition(flash).distanceTo(node.position)
  assert.ok(off < 0.1, `the flash ${off} m off the wreck's centre`)
  assert.equal(node.body.geometry, vehicleBody("panda", 0x8b8170, true), "a charred shell")
  assert.equal(node.body.material, actorMaterial, "matte")
  assert.equal(node.lamps.visible, false, "its lamps burnt off")
  for (let n = 0; n < 60; n++) frame()
  assert.equal(wrecks.flames.mesh.count, 0, "its flames out within a second")
  assert.ok(
    smokeColors(wrecks).includes(PALETTE.cobbleDark),
    "a thin dark grey smoke from the shell",
  )
})

// Regression: the nearest damaged engines smoked, so charred shells nearer the player took every plume from a wreck about to blow.
test("a burning wreck smokes and burns before the charred shells nearer the player, and the nearest shells keep the rest", () => {
  // As many shells as there are plumes, 5–47 m from the player; the wreck 68 m away, its fuse far off.
  const { effects, frame } = drawn([
    ...Array.from({ length: PLUMES_AT_ONCE }, (_, i) => shell(on(50 - 6 * i))),
    burning("panda", on(-13), 100000),
  ])
  for (let n = 0; n < 60; n++) frame()
  assert.ok(effects.wrecks.flames.mesh.count > 0, "the wreck burns")
  const colors = smokeColors(effects.wrecks)
  assert.ok(
    colors.includes(PALETTE.outline) && colors.includes(PALETTE.cobbleDark),
    "black smoke over the fire, and the shells' grey wisps",
  )
})

test("in the water a person shows no x-ray, and a swimmer floats with the water at its shoulders, never under the bed", () => {
  const person = new PersonNode(LOOK, solidMaterial, 4)
  person.showXray(true)
  person.speed = 1
  person.floating(true, undefined, false)
  person.place(0, 0, 0, atGrade(0, 0))
  person.pose()
  assert.equal(shownProxy(person), undefined, "wading: the water hides the legs, not a wall")
  const bed = person.position.y
  person.floating(true, bed + 5, true)
  person.place(0, 0, 0, atGrade(0, 0))
  person.pose()
  assert.ok(Math.abs(person.position.y - (bed + 5 - 0.66 * LOOK.height)) < 1e-9)
  assert.ok(
    person.body.geometry === person.frames.get("swim1") ||
      person.body.geometry === person.frames.get("swim2"),
  )
  person.floating(true, bed + 0.5, true)
  person.place(0, 0, 0, atGrade(0, 0))
  assert.equal(person.position.y, bed, "in shallow water it rests on the bed")
  person.floating(false, undefined, false)
  person.pose()
  assert.notEqual(shownProxy(person), undefined, "out of the water, the x-ray again")
})

/** The SR445 viaduct west of Gragnola (OSM way 552592654), over the road a jump to (−2673.3, 4587.9) drew the player on (#93). */
const SR445 = { x: -2673.3, y: 4587.9 }
let found: ReadonlyArray<Underpass> | undefined
/** The roads under a deck within 1.5 km of it, found by geometry in the tiles round it: the SR445's own among them. */
const underpasses = (): ReadonlyArray<Underpass> => {
  found ??= underpassesAround(SR445, 1500)
  assert.ok(found.length >= 3, `${found.length} underpasses`)
  assert.ok(
    found.some((u) => Math.hypot(u.x - SR445.x, u.y - SR445.y) < 5),
    "the jump under the SR445",
  )
  return found
}
/** Where `node` stands, m a.s.l., and the map point under it. */
const standing = (node: { readonly position: Vector3 }) => ({
  x: node.position.x,
  y: -node.position.z,
  z: node.position.y - yOf(0),
})

// Regression (#93): the renderer kept its own height for each figure and the camera, the highest level where it had none, so
// after a jump under a bridge the player, the camera and the see-through cut stood on its deck, as did anyone appearing there.
test("under a road bridge's deck, the player after a jump, the camera, the cut, and a passer-by and a cat appearing there stand on the road; one walking the bridge on its deck", () => {
  const { runtime, people, animals, cut } = drawing(1)
  assert.ok(runtime.tick(setup).ok)
  const feet = feetOf(cut)
  /** A walker on `edge` at its walking side, abreast of (x, y). */
  const walker = (edge: number, x: number, y: number) => {
    const lane = laneOf(edge, true),
      side = walkSide(roadOf(edge))
    return pedestrian(
      LOOK,
      { ...lanePoint(lane, alongLane(lane, x, y), side), angle: Math.atan2(lane.dy, lane.dx) },
      { edge, forward: true, side },
      { mood: "walk", until: 0, fx: 0, fy: 0 },
    )
  }
  let walkers = 0
  for (const u of underpasses()) {
    const under = walkEdgeOf(u.road, u.x, u.y),
      over = walkEdgeOf(u.bridge, u.x, u.y)
    const peds = [under, over].flatMap((e) => (e === undefined ? [] : [walker(e, u.x, u.y)]))
    walkers += peds.length
    const cat = animal(
      { species: "cat", coat: 0x8a857c, patch: 0x4e4a45, size: 1 },
      { x: u.x, y: u.y, angle: 0 },
    )
    assert.ok(runtime.tick(stage({ x: u.x, y: u.y, angle: 0 }, { peds, animals: [cat] })).ok)
    const at = `under road ${MAP.roads[u.bridge]!.id}'s deck at ${u.x.toFixed(1)},${u.y.toFixed(1)} (deck ${u.deck.toFixed(2)}, road ${u.ground.toFixed(2)})`
    // Drawn as they appear, before the sim has given them a footing; then after the jump's step, with one.
    for (const when of ["appearing", "a step on"]) {
      if (when === "a step on") {
        runtime.send(SetPlayer, { x: u.x, y: u.y, angle: 0 })
        assert.ok(runtime.tick(update, render).ok)
      } else assert.ok(runtime.tick(render).ok)
      const world = runtime.inspect(World)
      for (const ped of world.peds) {
        const s = standing(people.get(ped.id)!),
          onDeck = graph.edgeRoad(ped.route.edge) === u.bridge,
          ground = onDeck ? roadLevel(u.bridge, s.x, s.y)! : atGrade(s.x, s.y)
        assert.ok(
          Math.abs(s.z - ground) < 0.5,
          `${at}, ${when}: a walker ${onDeck ? "on the bridge" : "on the road"} drawn at ${s.z.toFixed(2)}, not ${ground.toFixed(2)}`,
        )
      }
      for (const beast of world.animals) {
        const s = standing(animals.get(beast.id)!)
        assert.ok(
          Math.abs(s.z - atGrade(s.x, s.y)) < 0.5,
          `${at}, ${when}: the cat drawn at ${s.z.toFixed(2)}`,
        )
      }
    }
    const view = runtime.inspect(PlayerView)!,
      walking = new Set(runtime.inspect(World).peds.map((p) => people.get(p.id))),
      me = standing([...people.entries()].find(([, node]) => !walking.has(node))![1])
    assert.ok(Math.abs(me.z - u.ground) < 0.5, `${at}: the player drawn at ${me.z.toFixed(2)}`)
    assert.ok(Math.abs(view.z - u.ground) < 0.5, `${at}: the camera's ground at ${view.z}`)
    assert.ok(
      Math.abs(feet.at(-1)! - yOf(u.ground)) < 0.5,
      `${at}: the cut round feet at ${feet.at(-1)! - yOf(0)}`,
    )
  }
  assert.ok(walkers >= 3, `${walkers} walkers`)
})

// Regression (#93): driving, the camera stood on the ground nearest its own last height, the deck after a jump under one.
test("driving, after a jump under a road bridge's deck the camera and the cut stand with the car on the road under it", () => {
  const { runtime, cut } = drawing(1, press(0, "action"))
  assert.ok(runtime.tick(setup).ok)
  assert.ok(
    runtime.tick(stage(door(ON_BATTISTI), { cars: [parkedCar("panda", 0xb8312b, ON_BATTISTI)] }))
      .ok,
  )
  assert.ok(runtime.tick(update).ok)
  assert.equal(runtime.inspect(PlayerView)?.mode, "driving")
  const feet = feetOf(cut)
  for (const u of underpasses()) {
    runtime.send(SetPlayer, { x: u.x, y: u.y, angle: 0 })
    assert.ok(runtime.tick(update, render).ok)
    const view = runtime.inspect(PlayerView)!,
      at = `under road ${MAP.roads[u.bridge]!.id}'s deck at ${u.x.toFixed(1)},${u.y.toFixed(1)} (deck ${u.deck.toFixed(2)}, road ${u.ground.toFixed(2)})`
    assert.equal(view.mode, "driving")
    assert.ok(Math.abs(view.z - u.ground) < 0.5, `${at}: the camera's ground at ${view.z}`)
    assert.ok(
      Math.abs(feet.at(-1)! - yOf(u.ground)) < 0.5,
      `${at}: the cut round the car's ground at ${feet.at(-1)! - yOf(0)}`,
    )
  }
})

test("DrawEffects feeds the trails from the vehicles in view: traffic driving through a storm throws spray from Weather detail High, none at Low or Off", () => {
  const sprayed = (level: WeatherDetail) => {
    const { runtime, effects } = drawing(1)
    assert.ok(runtime.tick(setup).ok)
    assert.ok(
      runtime.tick(stage(door(on(55)), { traffic: [battistiTraffic(0xb8312b, on(0), 12)] })).ok,
    )
    runtime.send(SetWeather, { regime: "storm", settle: true })
    effects.trails.detail(level)
    let most = 0
    for (let n = 0; n < 60; n++) {
      assert.ok(runtime.tick(update, render).ok)
      most = Math.max(most, effects.trails.spray.mesh.count)
    }
    return most
  }
  assert.ok(sprayed("high") > 0, "High")
  assert.equal(sprayed("low"), 0, "Low")
  assert.equal(sprayed("off"), 0, "Off")
})
