/**
 * The scripted joyride the sim's architecture tests replay, shared by `index.test.ts` and `index.long-test.ts`.
 *
 * @module sim/__tests__/joyride
 */
import type { Gamepad, Pointer, Touch } from "@typeonce/ritmo-browser"
import { Ops, Vec2 } from "@typeonce/ritmo-math"

import type { TouchAction } from "../controls.ts"
import { type Look } from "../index.ts"
import { MAP } from "../map/index.ts"
import { carOn, PARKING, spotsWithin } from "../population/parked.ts"
import { MONZONE, passengerAt } from "../rail/testing.ts"
import { lanePoint, roadOf, walkIndex, walkSide } from "../route.ts"
import { animal, parkedCar, pedestrian } from "../spawning.ts"
import { press, scripted, type Timeline } from "../testing-controls.ts"
import {
  BATTISTI,
  BATTISTI_STRAIGHT,
  burning,
  door,
  facing,
  FAR,
  LOOK,
  ON_BATTISTI,
  rolling,
  TOWARD,
} from "../testing.ts"
import { VEHICLES } from "../vehicles.ts"
import { across, siteOf } from "./enclosures.ts"

/**
 * Walk to a car, drive it hard around Via Cesare Battisti, the view following it, get out and turn the view, while another car crashes into a house wall and
 * goes on pushing at it on its worn, misfiring engine, a third goes through a garden's fence, and a wreck across the road blows up, killing a bystander and setting
 * the car beside it on fire; on foot again they switch to a long gun (the tests give them a Schietti 12) and back, fire two shots,
 * start a reload and open the wheel of guns, then take out a Razzo 7 (given them too) and send a rocket up the street, which is
 * in the air at step 482: every system has work to do.
 */
const joyrideKeys: Timeline = [
  { frame: 0, press: ["left"] },
  { frame: 10, release: ["left"] },
  ...press(12, "action"),
  { frame: 14, press: ["up"] },
  { frame: 100, press: ["left"] },
  { frame: 130, release: ["left"], press: ["handbrake", "right"] },
  { frame: 170, release: ["handbrake", "right"] },
  { frame: 240, release: ["up"], press: ["down"] },
  { frame: 300, release: ["down"] },
  ...press(330, "action"),
  ...press(334, "turnLeft"),
  ...press(336, "thirdGun"),
  ...press(338, "firstGun"),
  { frame: 340, press: ["up", "sprint"] },
  { frame: 400, release: ["up", "sprint"] },
  ...press(425, "fourthGun"),
]
/** The gamepad's part in it: a light pull and lean before they get out, and a stroll at half push at the end. */
const joyridePad: Gamepad.Timeline = [
  { frame: 305, rightTrigger: 0.4, left: { x: 0.35, y: 0 } },
  { frame: 325, rightTrigger: 0, left: { x: 0, y: 0 } },
  { frame: 402, left: { x: 0.3, y: -0.4 } },
  { frame: 415, left: { x: 0, y: 0 } },
  // The Basco reloads: X on the pad, which leaves the gamepad the device used last.
  { frame: 416, press: ["west"] },
  { frame: 417, release: ["west"] },
]
/** And the mouse's: out of the car they hold the gun up, fire at a spot up the street and let it down, half open. */
const joyrideMouse: Pointer.Timeline = [
  { frame: 390, press: ["secondary"] },
  { frame: 403, press: ["primary"] },
  { frame: 405, release: ["primary"] },
  { frame: 413, press: ["primary"], release: ["secondary"] },
  { frame: 414, release: ["primary"] },
  // The Razzo 7 from the hip, once the gun's pace after the last shot lets it (60 steps).
  { frame: 478, press: ["primary"] },
  { frame: 479, release: ["primary"] },
]
/** And a finger's: a tap on the gun's icon, which leaves the wheel open. */
const joyrideTouch: Touch.Timeline<TouchAction, "move" | "aim"> = [
  { frame: 408, press: ["gunWheel"] },
  { frame: 409, release: ["gunWheel"] },
]
/** The joyride's controls, from its first step. */
export const joyride = () =>
  scripted(joyrideKeys, {
    gamepad: joyridePad,
    mouse: joyrideMouse,
    touch: joyrideTouch,
    aimOf: () => ({ by: "pointer", x: 12, y: -4, yaw: 0 }),
  })

/**
 * Up the street, a mother with her son and their dog on a lead walk toward a man lying dead on their verge: they come on him in
 * about 2 s, stand shocked and run from him; a cat sits across the street. Followers, bodies, animals and reactions all replay.
 * A man walks by the burning wreck, and another waits on Monzone's platform. Out of view, a parked car stands burnt out on
 * `WRECKED`: it goes in the first half second, and its spot stays empty (`Parking.wrecked`).
 */
const BYSTANDER = { x: FAR.x, y: FAR.y + 2.5, angle: 0 }

/** A parked spot 150–300 m from the joyride's start where seed 1 parks a car. */
export const WRECKED = spotsWithin(ON_BATTISTI, PARKING.fill[1]).find(
  (i) => Vec2.distance(MAP.spawns.parked[i]!, ON_BATTISTI) > 150 && carOn(1, i) !== undefined,
)!

/**
 * A parked spot 650–900 m from the joyride's start along its farther axis, found by geometry: a car parked there stands frozen
 * beyond the player's reach (`Frozen`) all through the joyride.
 */
const BEYOND = (() => {
  const off = (p: Vec2.Vec2) =>
    Math.max(Math.abs(p.x - ON_BATTISTI.x), Math.abs(p.y - ON_BATTISTI.y))
  const { x, y, angle } = MAP.spawns.parked.find((p) => off(p) > 650 && off(p) < 900)!
  return { x, y, angle }
})()

/** The joyride's cast on Via Cesare Battisti: the cars, the walkers, the dog and the cat it meets, and a car parked `BEYOND` its reach. */
export const joyrideCast = (() => {
  const lane = BATTISTI_STRAIGHT,
    verge = walkSide(roadOf(BATTISTI.edge)),
    angle = Ops.atan2(-lane.dy, -lane.dx)
  const back = { ...BATTISTI, forward: !BATTISTI.forward, side: -verge }
  const mother: Look = { ...LOOK, female: true, height: 1.64, outfit: "dress", hairdo: "long" }
  const son: Look = { ...LOOK, age: "kid", height: 1.25, outfit: "shorts" }
  return [
    door(ON_BATTISTI),
    {
      cars: [
        parkedCar("panda", 0xb8312b, ON_BATTISTI),
        rolling("panda", { ...facing(4.85), angle: TOWARD }, 34, 1),
        rolling("panda", across(siteOf("fence", { ...ON_BATTISTI, reach: 280 }), -6), 14, 0),
        // Its blast at step 125 lights the neighbour's fuse, 5–10 s (300–600 steps) from step 126: still
        // lit at the save, step 420, whatever the draw.
        burning("panda", FAR, 125),
        parkedCar("panda", 0xf2efe6, {
          x: FAR.x + VEHICLES.panda.length + 0.8,
          y: FAR.y,
          angle: 0,
        }),
        parkedCar("panda", 0x2f4f7f, BEYOND),
      ],
      wrecks: [WRECKED],
      peds: [
        pedestrian(
          LOOK,
          BYSTANDER,
          { edge: walkIndex.nearest(BYSTANDER.x, BYSTANDER.y), forward: true, side: 0 },
          { mood: "walk", until: 0, fx: 0, fy: 0 },
        ),
        // Waiting on Monzone's platform for a train, which never comes: at the end nearest the joyride, which keeps it in view
        // (within 70 m) as the storm and the night bring the count down, when one out of view would go home.
        passengerAt(LOOK, MONZONE.s0 + 20, 3.5),
      ],
      bodies: [
        pedestrian(LOOK, { ...lanePoint(lane, 36, verge), angle }, back, {
          mood: "walk",
          until: 0,
          fx: 0,
          fy: 0,
        }),
      ],
      parties: [
        {
          leader: pedestrian(mother, { ...lanePoint(lane, 48, verge), angle }, back, {
            mood: "walk",
            until: 0,
            fx: 0,
            fy: 0,
          }),
          people: [
            {
              draft: pedestrian(son, { ...lanePoint(lane, 48.4, verge - 0.5), angle }, back, {
                mood: "walk",
                until: 0,
                fx: 0,
                fy: 0,
              }),
              side: 0.5,
              back: 0.4,
            },
          ],
          animals: [
            {
              draft: animal(
                { species: "dog", coat: 0xc49a6c, patch: 0xeee8dc, size: 1 },
                { ...lanePoint(lane, 48.9, verge + 0.5), angle },
              ),
              side: -0.5,
              back: 0.9,
            },
          ],
        },
      ],
      animals: [
        animal(
          { species: "cat", coat: 0x2b2b2b, patch: 0x2b2b2b, size: 1 },
          { ...lanePoint(lane, 44, -verge), angle: 0 },
        ),
      ],
    },
  ] as const
})()
