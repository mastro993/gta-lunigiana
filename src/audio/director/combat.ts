import { FULL_HEALTH } from "../../sim/schema.ts"
import { COMBAT_LINES, type CombatCue } from "../speech/combat.ts"
import type { HeardPerson } from "../types.ts"
import type { makeCaptionedSpeech } from "./captioned-speech.ts"
import type { Frame } from "./frame.ts"
import { HEIGHT, speechLevel } from "./levels.ts"
import { speakerOf } from "./people.ts"

const PRIORITY = {
  win: 5,
  hit: 4,
  threat: 3,
  flee: 3,
  challenge: 3,
  start: 2,
  attack: 1,
} satisfies Record<CombatCue, number>
const GAP = 0.24,
  SPEAKER_GAP = 2.2,
  FRESH = 1.2,
  OUTCOME_FRESH = 2.5,
  FIGHT_GAP = 6,
  NEAR = 5,
  EARSHOT = 15,
  /** How far from where a blow landed its victim may be by the next frame, m. */
  STRUCK = 1.5

/** Detects new combat beats and offers them to the shared captioned speaking turn. */
export const makeCombatVoices = (speech: ReturnType<typeof makeCaptionedSpeech>) => {
  let previous = new Map<number, HeardPerson>()
  let lastExchange = -Infinity,
    lastCar: number | undefined
  const pending = new Map<number, { cue: CombatCue; since: number }>()
  const lastSpoken = new Map<number, number>()
  const opened = new Set<number>()
  const lastLine: Partial<Record<CombatCue, number>> = {}

  return (frame: Frame): void => {
    const { heard, ears, now } = frame
    const byId = new Map(heard.people.map((person) => [person.id, person]))
    const player = heard.people.find((person) => person.player)
    const distance = (person: HeardPerson) => Math.hypot(ears.x - person.x, ears.y - person.y)
    const offer = (person: HeardPerson, cue: CombatCue) => {
      if (!frame.live || person.dead || person.down || distance(person) > EARSHOT) return
      const waiting = pending.get(person.id)
      if (waiting === undefined || PRIORITY[cue] >= PRIORITY[waiting.cue])
        pending.set(person.id, { cue, since: now })
    }
    /** Whether a blow landed on `person`, or on their guard, since the last frame: flames take health too, and nobody swears at those. */
    const struck = (person: HeardPerson): boolean =>
      heard.happenings.some(
        (it) =>
          it.kind === "melee" &&
          it.contact !== "swing" &&
          Math.hypot(it.x - person.x, it.y - person.y) <= STRUCK,
      )
    for (const person of heard.people) {
      const before = previous.get(person.id)
      const prior = before?.combat
      if (lastCar === undefined && heard.listener.car !== undefined && prior?.grudge === true)
        offer(person, "challenge")
      const combat = person.combat
      if (combat === undefined) continue
      const move = combat.move
      const changed =
        move !== undefined && (move._tag !== prior?.move?._tag || move.since !== prior.move.since)
      if (changed && move._tag === "windup") {
        if (person.player) {
          const near = heard.people.some(
            (other) =>
              !other.player &&
              !other.down &&
              !other.dead &&
              Math.abs(other.z - person.z) <= 0.85 &&
              Math.hypot(other.x - person.x, other.y - person.y) <= NEAR,
          )
          if (near) {
            offer(person, now - lastExchange > FIGHT_GAP ? "start" : "attack")
            lastExchange = now
          }
        } else offer(person, opened.has(person.id) ? "attack" : "threat")
      }
      if (combat.grudge === true && prior?.grudge !== true) offer(person, "threat")
      if (
        combat.grudge === false &&
        person.mood === "flee" &&
        (prior?.grudge !== false || before?.mood !== "flee")
      )
        offer(person, "flee")
      if (
        before !== undefined &&
        (combat.health ?? FULL_HEALTH) < (prior?.health ?? FULL_HEALTH) &&
        struck(person)
      )
        offer(person, "hit")
      if (changed && move._tag === "fall" && before?.dead === false && person.dead) {
        if (!person.player && player !== undefined) offer(player, "win")
        else if (person.player) {
          const winner = heard.people
            .filter(
              (other) =>
                !other.player &&
                other.combat?.move?._tag === "recovery" &&
                other.combat.move.since === move.since,
            )
            .sort(
              (a, b) =>
                Math.hypot(a.x - move.fx, a.y - move.fy) - Math.hypot(b.x - move.fx, b.y - move.fy),
            )[0]
          if (winner !== undefined) offer(winner, "win")
        }
      }
    }
    previous = byId
    lastCar = heard.listener.car
    for (const id of opened) if (byId.get(id)?.combat?.grudge !== true) opened.delete(id)
    for (const [id, { cue, since }] of pending) {
      const person = byId.get(id)
      if (
        person === undefined ||
        person.dead ||
        person.down ||
        distance(person) > EARSHOT ||
        now - since > (cue === "win" ? OUTCOME_FRESH : FRESH)
      )
        pending.delete(id)
    }
    for (const id of lastSpoken.keys()) if (!byId.has(id)) lastSpoken.delete(id)
    if (speech.busy(now)) return
    const due = [...pending]
      .flatMap(([id, entry]) => {
        const person = byId.get(id)
        return person !== undefined && now - (lastSpoken.get(id) ?? -Infinity) >= SPEAKER_GAP
          ? [{ person, cue: entry.cue, distance: distance(person) }]
          : []
      })
      .sort((a, b) => PRIORITY[b.cue] - PRIORITY[a.cue] || a.distance - b.distance)
    for (const { person, cue } of due) {
      pending.delete(person.id)
      const bank = COMBAT_LINES[cue]
      const last = bank.length > 1 ? lastLine[cue] : undefined
      let pick = Math.floor(frame.random() * (bank.length - (last === undefined ? 0 : 1)))
      if (last !== undefined && pick >= last) pick++
      const line = bank[pick]!
      const speaker = speakerOf(person)
      const kind = line.tune === "call" || line.tune === "exclaim" ? "yell" : "talk"
      const at = frame.path(
        `person:${person.id}`,
        { ...person, z: person.z + HEIGHT.person },
        speechLevel(kind, speaker),
      )
      if (speech.play(frame, { kind, speaker, line }, at, GAP) === undefined) continue
      lastLine[cue] = pick
      if (cue === "threat") opened.add(person.id)
      lastSpoken.set(person.id, now)
      return
    }
  }
}
