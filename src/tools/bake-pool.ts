// Every baked table of a cut map (bake.ts), run by worker processes (bake-worker.ts), a few at once,
// as the bakes are half of the build's time and none reads another's value: the lanes, the longest,
// go out in pieces. Each bake is kept in the store under the program that makes it, its own module's
// (`codeKey`), the code that carries it there (`BAKE_CARRIERS`), V8's version and what the cut holds,
// so a change to the lamps' code bakes the lamps alone, and one to the terrain that leaves the cut as
// it was bakes nothing.
import { fork } from "node:child_process"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { deserialize, serialize } from "node:v8"

import { BAKES, type Bakes } from "./bake-landings.ts"
import type { BakeTask } from "./bake-worker.ts"
import { codeKey, digest, V8 } from "./code-key.ts"
import { cutHash, provisionalMap } from "./cut-files.ts"
import { BAKE_CARRIERS, programPath } from "./programs.ts"
import { madeEntry, storedEntry } from "./store.ts"

/** The pieces the lanes go out in: enough that the workers end together, though a valley's edges cost more than the plain's. */
const PIECES: Partial<Record<keyof Bakes, number>> = { lanes: 48 }

const VALUE = "value.v8"

const ROOT = join(import.meta.dirname, "../..")

/** Sends `tasks` to `count` workers, each the next as it ends one, and resolves to their answers in order. */
const share = async (
  workers: ReadonlyArray<ReturnType<typeof fork>>,
  tasks: ReadonlyArray<BakeTask>,
): Promise<Array<unknown>> => {
  const out: Array<unknown> = Array.from({ length: tasks.length })
  let next = 0
  await Promise.all(
    workers.map(
      (worker) =>
        new Promise<void>((resolve, reject) => {
          let at = -1
          const gone = (code: number | null) =>
            reject(new Error(`a bake worker ended (${code}) in ${JSON.stringify(tasks[at]?.bake)}`))
          const send = () => {
            if (next >= tasks.length) {
              worker.off("message", take).off("exit", gone)
              resolve()
            } else worker.send(tasks[(at = next++)]!)
          }
          const take = (value: unknown) => {
            out[at] = value
            send()
          }
          worker.on("message", take).on("exit", gone)
          send()
        }),
    ),
  )
  return out
}

const NAMES = Object.keys(BAKES) as Array<keyof Bakes>

/**
 * The bakes `names` of the map whose global file is `file`, a map of region `region`, by `count`
 * worker processes run with node's `flags`.
 */
export const runBakes = async (
  file: string,
  region: string,
  names: ReadonlyArray<keyof Bakes> = NAMES,
  count = 4,
  flags: ReadonlyArray<string> = [],
): Promise<Partial<Bakes>> => {
  // The bakes of one piece first: the lanes' fill the time the longest of them takes.
  const tasks = names
    .toSorted((a, b) => (PIECES[a] ?? 1) - (PIECES[b] ?? 1))
    .flatMap((bake) => {
      const of = PIECES[bake] ?? 1
      return Array.from({ length: of }, (_, piece): BakeTask => ({ bake, piece, of }))
    })
  const workers = Array.from({ length: Math.min(count, tasks.length) }, () =>
    fork(programPath("bake-worker.ts"), [file, "--region", region], {
      serialization: "advanced",
      execArgv: [...flags],
    }),
  )
  try {
    const values = await share(workers, tasks),
      cutUp = names.filter((bake) => PIECES[bake] !== undefined),
      piecesOf = (bake: keyof Bakes) => values.filter((_, k) => tasks[k]!.bake === bake)
    const joined = await share(
      workers,
      cutUp.map((bake) => ({ bake, pieces: piecesOf(bake) })),
    )
    return Object.fromEntries(
      names.map((bake) => [
        bake,
        cutUp.includes(bake) ? joined[cutUp.indexOf(bake)] : piecesOf(bake)[0],
      ]),
    )
  } finally {
    for (const worker of workers) worker.kill()
  }
}

/** The key each bake of region `region` is kept under, on a cut whose hash is `cut`, as the code of the repository at `root` stands. */
export const bakeKeys = async (
  region: string,
  cut: string,
  root = ROOT,
): Promise<ReadonlyMap<keyof Bakes, string>> => {
  const carriers = await Promise.all(
    BAKE_CARRIERS.map((file) => codeKey(`src/tools/${file}`, root, true)),
  )
  return new Map(
    await Promise.all(
      NAMES.map(async (bake) => {
        const code = await codeKey(`src/tools/bakes/${bake}.ts`, root)
        return [bake, digest([code, ...carriers, V8, region, cut])] as const
      }),
    ),
  )
}

/**
 * Every baked table of the cut at `dir`, the map `name` of region `region` (`runBakes`); those the
 * store holds are read from it, but with `force`.
 */
export const bakeCut = async (
  dir: string,
  name: string,
  region: string,
  count: number,
  flags: ReadonlyArray<string>,
  force = false,
): Promise<Bakes> => {
  const cut = cutHash(dir)
  const keys = await bakeKeys(region, cut)
  // Read as they are found: the store may be cleared while the others are made.
  const held = new Map(
    NAMES.flatMap((bake) => {
      const entry = force ? undefined : storedEntry("bakes", keys.get(bake)!)
      return entry === undefined
        ? []
        : [[bake, deserialize(readFileSync(join(entry, VALUE))) as unknown] as const]
    }),
  )
  const missing = NAMES.filter((bake) => !held.has(bake))
  if (missing.length > 0) {
    const made = await runBakes(provisionalMap(dir, name), region, missing, count, flags)
    // The workers loaded their code after it was hashed: an edit between the two would be kept under the old code's key.
    const after = await bakeKeys(region, cut)
    if (NAMES.some((bake) => after.get(bake) !== keys.get(bake)))
      throw new Error("a bake's code changed while it ran: run the build again")
    for (const bake of missing) {
      const value = made[bake]
      if (value === undefined) throw new Error(`the bake of the ${bake} gave no value`)
      held.set(bake, value)
      await madeEntry(
        "bakes",
        keys.get(bake)!,
        (into) => writeFileSync(join(into, VALUE), serialize(value)),
        force,
      )
    }
  }
  return Object.fromEntries(held) as unknown as Bakes
}
