/**
 * The player's controls: the actions the game knows, what the keyboard, the gamepad and the touch
 * screen bind to them, and the merge of the three into the one snapshot the simulation reads each
 * step (`PlayerInput` in schema.ts), so gameplay, tests and replays never ask which device it came
 * from. Walking is one vector, `move`, any direction and any length up to 1; a vehicle takes
 * pedals and steering, which `driveOf` reads.
 *
 * @module controls
 */
import { Controls, Gamepad, Keyboard, Touch } from "@typeonce/ritmo-browser"

const DECLARED = Controls.actions({
  buttons: [
    "gas",
    "brake",
    "steerLeft",
    "steerRight",
    "sprint",
    "handbrake",
    "action",
    "punch",
    "heavyPunch",
    "guard",
    "grab",
    "insult",
    "turnLeft",
    "turnRight",
    // Only the audio host hears it: no gameplay effect.
    "horn",
    // And this one only in a train's cab.
    "lowHorn",
  ],
  vectors: ["move"],
})

/** Every button action, in the order declared. */
export const ACTIONS = DECLARED.buttons
/** A button action. */
export type Action = (typeof ACTIONS)[number]

const UP = ["ArrowUp", Keyboard.code("KeyW")] as const,
  DOWN = ["ArrowDown", Keyboard.code("KeyS")] as const,
  LEFT = ["ArrowLeft", Keyboard.code("KeyA")] as const,
  RIGHT = ["ArrowRight", Keyboard.code("KeyD")] as const

/** The keys. The direction keys both walk and drive: held together they walk at 45°, and in a car each works in full. */
export const keyBindings = {
  move: Keyboard.vector({ up: UP, down: DOWN, left: LEFT, right: RIGHT }),
  gas: UP,
  brake: DOWN,
  steerLeft: LEFT,
  steerRight: RIGHT,
  sprint: ["Shift"],
  handbrake: [Keyboard.code("Space")],
  action: [Keyboard.code("KeyF"), "Enter"],
  punch: [Keyboard.code("KeyJ")],
  heavyPunch: [Keyboard.code("KeyK")],
  guard: [Keyboard.code("KeyL")],
  grab: [Keyboard.code("KeyG")],
  insult: [Keyboard.code("KeyI")],
  turnLeft: [Keyboard.code("KeyQ")],
  turnRight: [Keyboard.code("KeyE")],
  horn: [Keyboard.code("KeyH")],
  lowHorn: [Keyboard.code("KeyN")],
} as const

/**
 * The gamepad's buttons, by their place on the pad (`south` is A on an Xbox pad). The pedals and the
 * steering are not among them: `driveOf` reads how far the triggers and the stick go. Select and
 * Start are the menus' (`src/hud/gamepad.ts`).
 */
export const padBindings = {
  move: Gamepad.vector({ stick: "left" }),
  sprint: ["south"],
  handbrake: ["south"],
  action: ["north"],
  punch: ["rightTrigger"],
  heavyPunch: ["rightBumper"],
  guard: ["leftTrigger"],
  grab: ["east"],
  insult: ["dpadUp"],
  turnLeft: ["dpadLeft"],
  turnRight: ["dpadRight"],
  horn: ["leftStick"],
  lowHorn: ["rightStick"],
} as const

/** The touch screen's controls: a stick that walks and a button for every action. */
export const touchNames = { buttons: ACTIONS, sticks: ["move"] } as const

/** Merges the devices into the one source `PlayerInput` takes; a device left out is never touched. */
export const mergeControls = ({
  keyboard = Keyboard.scripted(keyBindings, []),
  gamepad = Gamepad.scripted(padBindings, []),
  touch = Touch.scripted(touchNames, []),
}: {
  readonly keyboard?: Keyboard.Actions<typeof keyBindings>
  readonly gamepad?: Gamepad.Actions<typeof padBindings>
  readonly touch?: Touch.Actions<Action, "move">
} = {}) =>
  DECLARED.merge({
    keyboard,
    gamepad: DECLARED.lacking(gamepad, ["gas", "brake", "steerLeft", "steerRight"]),
    touch,
  })

/** One step's controls, every device's merged. */
export type PlayerControls = ReturnType<ReturnType<typeof mergeControls>["snapshot"]>

/** Nothing held and no device used yet: the input before the first step. */
export const idleControls: PlayerControls = DECLARED.idle({
  keyboard: Keyboard.idle(keyBindings),
  gamepad: Gamepad.idle(padBindings),
  touch: Touch.idle(touchNames),
})

/** A trigger pulled less than this is at rest: a worn one never quite reads 0. */
export const TRIGGER_REST = 0.1

/** How far a trigger is pulled past its rest, 0…1. */
const pull = (trigger: number): number => Math.max(0, (trigger - TRIGGER_REST) / (1 - TRIGGER_REST))

/**
 * What the controls ask of a vehicle: `throttle` from −1 (Brake) to 1 (Gas) and `steer` from −1
 * (right) to 1 (left). A key or a touch button works in full; while none is held, the pad's
 * triggers and its stick work as far as they are pushed.
 */
export const driveOf = ({
  actions,
  vectors,
  devices,
}: PlayerControls): { readonly throttle: number; readonly steer: number } => {
  const axis = (minus: Action, plus: Action) => +actions[plus].held - +actions[minus].held
  const { leftTrigger, rightTrigger } = devices.gamepad
  return {
    throttle: axis("brake", "gas") || pull(rightTrigger) - pull(leftTrigger),
    steer: axis("steerRight", "steerLeft") || 0 - vectors.move.x,
  }
}
