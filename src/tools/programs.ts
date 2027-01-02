// The build's programs: what each stage of a map's build runs as a process of its own (build-map.ts),
// and what the long stage runs beside itself, on the machine's other cores (`aside`; sample-grid.ts
// in threads, as they share the DTM's memory). A program is
// named here before anything can start it, as the map's key covers the code of every one
// (map-key.ts): one started any other way would change maps the key says are unchanged.
import { spawn, type StdioOptions } from "node:child_process"
import {
  closeSync,
  mkdtempSync,
  openSync,
  readFileSync,
  readSync,
  rmSync,
  writeFileSync,
  writeSync,
} from "node:fs"
import { availableParallelism, tmpdir } from "node:os"
import { join } from "node:path"
import { serialize } from "node:v8"

import { readValue } from "./read-value.ts"

/** The programs that make a map's cut, and those that finish the map from it, in src/tools. */
export const PROGRAMS = {
  cut: ["build-cut.ts", "drain-land.ts", "sample-grid.ts", "scatter-trees.ts"],
  finish: ["bake-worker.ts", "finish-map.ts", "paint-overview.ts"],
} as const

/**
 * The files that carry a bake from the cut to the table kept in the store, in src/tools: a bake's own
 * program holds none of them, so their code is in every bake's key, and the pool's, which no program
 * holds, in the map's.
 */
export const BAKE_CARRIERS = [
  "bake-pool.ts",
  "bake-worker.ts",
  "cut-files.ts",
  "read-value.ts",
] as const

/** A program of `PROGRAMS`. */
export type Program = (typeof PROGRAMS)[keyof typeof PROGRAMS][number]

/** Where `program` is. */
export const programPath = (program: Program): string => join(import.meta.dirname, program)

/**
 * Node's flags for every process of the build, for its memory and for the CPU its garbage collections
 * take (docs/map/pipeline.md, "The build's memory"). The JS heap grows by three tenths of what a full
 * collection leaves before the next one, not by V8's own factor (up to fourfold): the garbage of a
 * stage's short-lived indexes and fields took the heap, and the resident set with it, 0.6-0.9 GB past
 * what was live. The buffers outside the heap count in that growth, or every 64 MB of them would
 * start a full collection. The young generation is held to 32 MB a half, and collected by the thread
 * that fills it.
 */
export const FLAGS = [
  "--heap-growing-percent=30",
  "--external-memory-accounted-in-global-limit",
  "--max-semi-space-size=32",
  "--no-parallel-scavenge",
]

/** The processes one step shares out its work between: half the machine's cores, as `pnpm test:map` takes, but all four of CI's runners'. */
export const WORKERS = Math.min(10, Math.max(4, availableParallelism() >> 1))

/** The directory the programs' inputs and answers go through, deleted when this process ends, but not by a signal, whose leavings the system clears with its temporary directory. */
let shared: string | undefined
const sharedDir = (): string => {
  if (shared === undefined) {
    const dir = mkdtempSync(join(tmpdir(), "gta-lunigiana-aside-"))
    process.on("exit", () => rmSync(dir, { recursive: true, force: true }))
    shared = dir
  }
  return shared
}

let files = 0

/** Writes `value` where a program can read it (`asked`); returns the file. */
export const share = (value: unknown): string => {
  const file = join(sharedDir(), `${files++}.v8`)
  writeFileSync(file, serialize(value))
  return file
}

/** A program's answer, in its file until the caller has room for it: read once, as the program gave it (`answer` or `answerInts`). */
export interface Answer {
  readonly value: () => unknown
  /** Each array read straight into its own memory: no copy of the file stands beside them, nor is left for the allocator to hold. */
  readonly ints: () => Array<Int32Array>
}

/** The answer in `file`. */
export const answerIn = (file: string): Answer => ({
  value: () => {
    const value = readValue(readFileSync(file))
    rmSync(file)
    return value
  },
  ints: () => {
    const fd = openSync(file, "r")
    /** The next `length` integers of the file. */
    const next = (length: number): Int32Array => {
      const into = new Int32Array(length),
        bytes = Buffer.from(into.buffer)
      for (let done = 0; done < bytes.length;) {
        const got = readSync(fd, bytes, done, bytes.length - done, null)
        if (got === 0) throw new Error(`${file} ends inside an array`)
        done += got
      }
      return into
    }
    const [count] = next(1),
      arrays = Array.from(next(count!), next)
    closeSync(fd)
    rmSync(file)
    return arrays
  },
})

/**
 * Starts `program` on the input at `input` (`share`) with `args` after it, in a process with this
 * one's node flags and command line's region, and resolves to its answer once it ends. The caller
 * goes on meanwhile, even if it never yields: the program needs nothing more of it. The descriptor
 * `fd`, when given, is the program's 3.
 */
export const aside = (
  program: Program,
  input: string,
  args: ReadonlyArray<string> = [],
  fd?: number,
): Promise<Answer> => {
  const out = join(sharedDir(), `${files++}.v8`),
    stdio: StdioOptions = ["ignore", "inherit", "inherit", ...(fd === undefined ? [] : [fd])],
    child = spawn(
      process.execPath,
      [...process.execArgv, programPath(program), input, out, ...args, ...regionArgs()],
      { stdio },
    )
  const done = new Promise<Answer>((resolve, reject) => {
    child.on("error", reject)
    child.on("close", (code) => {
      if (code === 0) resolve(answerIn(out))
      else reject(new Error(`${program} ended with ${code}`))
    })
  })
  // Whoever awaits it later still sees it fail: this keeps an early failure from ending the process unheard.
  done.catch(() => undefined)
  return done
}

/** This process's `--region`, for the programs it starts. */
const regionArgs = (): Array<string> => {
  const at = process.argv.indexOf("--region")
  return at < 0 ? [] : process.argv.slice(at, at + 2)
}

/** The input `aside` started this program with, and the arguments after it. */
export const asked = (): { readonly input: unknown; readonly args: ReadonlyArray<string> } => ({
  input: readValue(readFileSync(process.argv[2]!)),
  args: process.argv.slice(4),
})

/** Answers the process that started this program with `value`. */
export const answer = (value: unknown): void => writeFileSync(process.argv[3]!, serialize(value))

/** Answers it with `arrays`: how many, each one's length, then their integers. */
export const answerInts = (arrays: ReadonlyArray<Int32Array>): void => {
  const fd = openSync(process.argv[3]!, "w"),
    lengths = Int32Array.from([arrays.length, ...arrays.map((a) => a.length)])
  for (const { buffer, byteOffset, byteLength } of [lengths, ...arrays]) {
    const bytes = Buffer.from(buffer, byteOffset, byteLength)
    for (let done = 0; done < bytes.length;) done += writeSync(fd, bytes, done)
  }
  closeSync(fd)
}
