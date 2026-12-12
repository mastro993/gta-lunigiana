// Times the game's update step headless, standing at a spot with the clock held, and counts the
// traffic it keeps there: the sim's side of the traffic checks (docs/gameplay.md, Traffic by the
// place and the hour).
// Run: node src/tools/sim-steps.ts --at=x,y --date YYYY-MM-DD --time HH:MM [--seconds s] [--warm s] [--seed N]
// (the = form: node:util's parseArgs reads a negative "-526,…" after a space as a flag)
// A new game on seed --seed (1) stands the player at (x, y) (east, north, map metres) with the clock
// held (rate 0) at that Rome date and time, runs --warm s of game (60: the traffic comes out), then
// --seconds s (180) timing each step. It prints one JSON line: the mean, median, p99 and slowest
// step (ms), and the traffic each second: the least, mean and most, and the models seen (each
// model's count summed over the seconds).
import { parseArgs } from "node:util"

import { Game, SetClock, STEP } from "../sim/index.ts"
import { DAY, daysFromCivil, utcFromRome } from "../sim/sky/calendar.ts"
import { start, teleport } from "../sim/testing.ts"

const { values } = parseArgs({
  options: {
    at: { type: "string" },
    date: { type: "string" },
    time: { type: "string" },
    seconds: { type: "string", default: "180" },
    warm: { type: "string", default: "60" },
    seed: { type: "string", default: "1" },
  },
})
const [x, y] = (values.at ?? "").split(",").map(Number)
const [year, month, day] = (values.date ?? "").split("-").map(Number)
const [hour, minute] = (values.time ?? "").split(":").map(Number)
const numbers = [x, y, year, month, day, hour, minute, values.seconds, values.warm, values.seed]
if (!numbers.every((v) => Number.isFinite(Number(v))))
  throw new Error(
    "usage: node src/tools/sim-steps.ts --at=x,y --date YYYY-MM-DD --time HH:MM [--seconds s] [--warm s] [--seed N]",
  )

const at = { x: x!, y: y!, angle: 0 }
const game = start([], [at], { seed: Number(values.seed) })
if (!game.runtime.tick(Game.Schedule(teleport(at))).ok) throw new Error("teleport failed")
const local = daysFromCivil(year!, month!, day!) * DAY + hour! * 3600 + minute! * 60
game.runtime.send(SetClock, { seconds: utcFromRome(local), rate: 0 })
game.run(Number(values.warm) * STEP.hz)

const steps: Array<number> = [],
  counts: Array<number> = [],
  models: Record<string, number> = {}
for (let s = 0; s < Number(values.seconds); s++) {
  for (let k = 0; k < STEP.hz; k++) {
    const t = performance.now()
    game.run(1)
    steps.push(performance.now() - t)
  }
  const traffic = game.world().vehicles.filter((v) => v.traffic)
  counts.push(traffic.length)
  for (const v of traffic) models[v.model] = (models[v.model] ?? 0) + 1
}
const sorted = [...steps].sort((a, b) => a - b)
const ms = (v: number) => Math.round(v * 1000) / 1000
console.log(
  JSON.stringify({
    at: { x: at.x, y: at.y },
    rome: `${values.date} ${values.time}`,
    steps: steps.length,
    stepMs: {
      mean: ms(steps.reduce((a, b) => a + b) / steps.length),
      median: ms(sorted[Math.floor(sorted.length / 2)]!),
      p99: ms(sorted[Math.floor(sorted.length * 0.99)]!),
      slowest: ms(sorted.at(-1)!),
    },
    traffic: {
      least: Math.min(...counts),
      mean: Math.round((counts.reduce((a, b) => a + b) / counts.length) * 10) / 10,
      most: Math.max(...counts),
      models,
    },
  }),
)
