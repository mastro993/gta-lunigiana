// The playtest bot's frames mode, apart from its CDP plumbing: the page script that draws the paused
// scene with a base's pixel view and with the page's own, compares the two frames byte for byte and
// times each, and the report it makes. Both views draw the same scene in the same page, so the sim,
// the clock and the streaming cannot differ between them. The base is a `src` tree the dev server
// serves: the page's own files linked, bar those the branch changed, as the base commit has them
// (`node src/tools/playtest-frames.ts [<commit>]` writes it to .research/base/src). Vite resolves a
// link to the file it points at, so the base's pixel view shares every module it did not change
// (the map, the sim) with the page. src/tools/playtest.ts runs it.
import { execFileSync } from "node:child_process"
import { mkdirSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"

import type { GraphicsSwitches } from "../render/graphics.ts"
import type { PixelView } from "../render/pipeline.ts"
import { quantile } from "./playtest-drive.ts"

/** Two frames compared: the pixels whose RGBA differ, and the most any channel differs (of 255). */
export interface Difference {
  readonly differ: number
  readonly most: number
}

/** What `compareScript` resolves to. */
export interface Frames {
  readonly width: number
  readonly height: number
  /** The base's frame against the base's frame drawn again: the self-check, which must be 0. */
  readonly itself: Difference
  /** The base's frame against the page's. */
  readonly branch: Difference
  /** "timer": EXT_disjoint_timer_query_webgl2, the GPU's own time of a frame drawn alone; "sync": the wall time of a draw and a read back, no vsync. */
  readonly clock: "timer" | "sync"
  /** Per graphics set timed (one when none is given), ms per frame, one per round: the base's, and the page's in the same round. */
  readonly timed: ReadonlyArray<{
    readonly baseMs: ReadonlyArray<number>
    readonly branchMs: ReadonlyArray<number>
  }>
  /** The two frames as PNG data URLs. */
  readonly basePng: string
  readonly branchPng: string
}

/** The pixel view's cells the page script sets on the base's view: the atmosphere's, and each effect's switch, so both draw at the page's graphics switches. */
export const CELLS = [
  "post",
  "depthEffects",
  "reflections",
  "splashes",
  "bloom",
] as const satisfies ReadonlyArray<keyof PixelView>

/**
 * The page script's step that sets a group of the base's cells (`CELLS`) to the page's: a vector
 * or a colour copied into the base's own, a texture or a null taken as it is (both views draw with
 * one renderer, and the base's fresh view holds null where the page holds the sun shafts' shadow
 * map), any other value assigned, a cell the base lacks skipped. The page script runs its source,
 * so it reads nothing from outside itself.
 */
export const copyCells = (
  from: Readonly<Record<string, { readonly value: unknown }>>,
  to: Readonly<Partial<Record<string, { value: unknown }>>>,
): void => {
  for (const [key, cell] of Object.entries(from)) {
    const into = to[key]
    if (into === undefined) continue
    const value = cell.value
    if (typeof value === "object" && value !== null && !("isTexture" in value))
      (into.value as { copy(from: object): void }).copy(value)
    else into.value = value
  }
}

/** The calls `timeFrames` makes on the page's WebGL2 context and its `EXT_disjoint_timer_query_webgl2`. */
export interface TimedGl {
  readonly RGBA: number
  readonly UNSIGNED_BYTE: number
  readonly QUERY_RESULT: number
  readonly QUERY_RESULT_AVAILABLE: number
  readPixels(
    x: number,
    y: number,
    width: number,
    height: number,
    format: number,
    type: number,
    out: Uint8Array,
  ): void
  createQuery(): object
  beginQuery(target: number, query: object): void
  endQuery(target: number): void
  deleteQuery(query: object): void
  getQueryParameter(query: object, name: number): number | boolean
  getParameter(name: number): unknown
}
/** The timer extension's constants `timeFrames` reads. */
export interface Timer {
  readonly TIME_ELAPSED_EXT: number
  readonly GPU_DISJOINT_EXT: number
}

/**
 * The page script's step that draws `frames` frames with `render` and resolves to the mean ms per
 * frame: the GPU's own time by `timer`, NaN when the GPU's clock was disjoint, or without the
 * timer the wall time of each draw and its read back. Each frame is drawn alone, as the game draws
 * one a display refresh: a 1 px read back after it waits until the GPU has finished it. ANGLE's
 * Metal timer adds up the GPU spans of a query's command buffers, and a frame queued behind another
 * overlaps it on the GPU, so its span would take in its neighbour's work: queued, Shadows Off at
 * Monzone station at 3840×2160 read 0.62 ms dearer than Normal; drawn alone, 0.21 ms cheaper. The
 * page script runs its source, so it reads nothing from outside itself.
 */
export const timeFrames = async (
  gl: TimedGl,
  timer: Timer | null,
  render: () => void,
  frames: number,
): Promise<number> => {
  const one = new Uint8Array(4)
  const drain = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one)
  drain()
  if (timer === null) {
    const start = performance.now()
    for (let k = 0; k < frames; k++) {
      render()
      drain()
    }
    return (performance.now() - start) / frames
  }
  const queries: Array<object> = []
  for (let k = 0; k < frames; k++) {
    const query = gl.createQuery()
    gl.beginQuery(timer.TIME_ELAPSED_EXT, query)
    render()
    gl.endQuery(timer.TIME_ELAPSED_EXT)
    drain()
    queries.push(query)
  }
  const last = queries.at(-1)!
  while (!gl.getQueryParameter(last, gl.QUERY_RESULT_AVAILABLE))
    await new Promise((go) => {
      setTimeout(go, 5)
    })
  const disjoint = gl.getParameter(timer.GPU_DISJOINT_EXT) === true
  const ns = queries.map((query) => Number(gl.getQueryParameter(query, gl.QUERY_RESULT)))
  for (const query of queries) gl.deleteQuery(query)
  return disjoint ? NaN : ns.reduce((a, b) => a + b, 0) / ns.length / 1e6
}

/**
 * The page script (a dev build's `gta`, the game paused so nothing else draws) that imports the
 * base's `PixelView` from `<base>/render/pipeline.ts`, sets it as the page's view stands (the size,
 * the focus, the yaw, the metres in view, which a base drawing fewer texels shows at fewer texels per metre, and its cells, `CELLS`, again after each change of the switches), then draws the scene with it twice and
 * with the page's view once at the page's graphics switches, each read back in the task that drew
 * it. It times `rounds` rounds of `perRound` frames of each, each frame drawn alone, alternating, at each set of `sets` in
 * turn (`gta.graphics`; the page's own switches when `sets` is empty), so the GPU's clock moves
 * alike for every set, and leaves the page at the first set. It resolves to `Frames`.
 */
export const compareScript = (
  base: string,
  sets: ReadonlyArray<GraphicsSwitches> = [],
  rounds = 5,
  perRound = 30,
): string => `(async () => {
  const { PixelView } = await import(${JSON.stringify(`${base}/render/pipeline.ts`)})
  const { renderer, view, scene } = gta, gl = renderer.getContext(), canvas = renderer.domElement
  const other = new PixelView(renderer)
  other.resize(document.body.clientWidth, document.body.clientHeight, devicePixelRatio)
  other.yaw = view.yaw
  other.texelsPerMetre = (view.texelsPerMetre * other.view.y) / view.view.y
  other.focus.copy(view.focus)
  const cells = () => { for (const group of ${JSON.stringify(CELLS)}) (${copyCells.toString()})(view[group], other[group] ?? {}) }
  cells()
  const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight
  const draw = (v) => {
    v.render(scene)
    const px = new Uint8Array(w * h * 4)
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px)
    return px
  }
  const compare = (a, b) => {
    let differ = 0, most = 0
    for (let i = 0; i < a.length; i += 4) {
      const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]), Math.abs(a[i + 3] - b[i + 3]))
      if (d > 0) { differ++; most = Math.max(most, d) }
    }
    return { differ, most }
  }
  const first = draw(other)
  const itself = compare(first, draw(other))
  const branch = compare(first, draw(view))
  const png = (v) => { v.render(scene); return canvas.toDataURL("image/png") }
  const basePng = png(other), branchPng = png(view)
  const timer = gl.getExtension("EXT_disjoint_timer_query_webgl2")
  const time = (v) => (${timeFrames.toString()})(gl, timer, () => v.render(scene), ${perRound})
  const sets = ${JSON.stringify(sets)}
  const play = (set) => { for (const [key, level] of Object.entries(set ?? {})) gta.graphics.change(key, level); cells() }
  const timed = (sets.length === 0 ? [undefined] : sets).map((set) => ({ set, baseMs: [], branchMs: [] }))
  for (let r = 0; r < ${rounds}; r++)
    for (const t of timed) { play(t.set); t.baseMs.push(await time(other)); t.branchMs.push(await time(view)) }
  play(sets[0])
  // The page's frame last: the canvas shows it while the game stays paused.
  view.render(scene)
  return {
    width: w, height: h, itself, branch, clock: timer === null ? "sync" : "timer",
    timed: timed.map(({ baseMs, branchMs }) => ({ baseMs, branchMs })), basePng, branchPng,
  }
})()`

/** A spot's line in the report: the comparisons, the share of pixels that differ, and per graphics set timed the median ms per frame of each view (null: every round was disjoint). */
export const framesReport = (
  name: string,
  frames: Frames,
): {
  readonly name: string
  readonly itself: Difference
  readonly branch: Difference & { readonly share: number }
  readonly clock: Frames["clock"]
  readonly ms: ReadonlyArray<{
    readonly baseMs: number | null
    readonly branchMs: number | null
  }>
} => {
  const ms = (values: ReadonlyArray<number>) => {
    const timed = values.filter(Number.isFinite)
    return timed.length === 0 ? null : Math.round(quantile(timed, 0.5) * 1000) / 1000
  }
  return {
    name,
    itself: frames.itself,
    branch: {
      ...frames.branch,
      share: frames.branch.differ / (frames.width * frames.height),
    },
    clock: frames.clock,
    ms: frames.timed.map((t) => ({
      baseMs: ms(t.baseMs),
      branchMs: ms(t.branchMs),
    })),
  }
}

/** The PNG bytes of a `data:image/png;base64,…` URL. */
export const pngOf = (dataUrl: string): Buffer => {
  const prefix = "data:image/png;base64,"
  if (!dataUrl.startsWith(prefix)) throw new Error("the page's frame is not a PNG data URL")
  return Buffer.from(dataUrl.slice(prefix.length), "base64")
}

/**
 * Writes the base `src` tree for `commit` (the merge-base with origin/main) under `out`: every file
 * of `src` as a link to it, then each file that differs from `commit` (committed or not) as `commit`
 * has it, or gone where `commit` has none. Returns the files swapped.
 */
const writeBase = (commit: string, out: string): ReadonlyArray<string> => {
  const git = (...args: Array<string>) => execFileSync("git", args, { encoding: "utf8" })
  rmSync(out, { recursive: true, force: true })
  for (const file of readdirSync("src", {
    recursive: true,
    withFileTypes: true,
  })) {
    if (!file.isFile()) continue
    const from = resolve(file.parentPath, file.name),
      to = join(out, file.parentPath, file.name)
    mkdirSync(dirname(to), { recursive: true })
    symlinkSync(from, to)
  }
  const changed = git("diff", "--no-renames", "--name-only", commit, "--", "src")
    .split("\n")
    .filter(Boolean)
  for (const path of changed) {
    const to = join(out, path)
    rmSync(to, { force: true })
    const kept = git("ls-tree", "--name-only", commit, "--", path).trim() !== ""
    if (!kept) continue
    mkdirSync(dirname(to), { recursive: true })
    writeFileSync(to, execFileSync("git", ["show", `${commit}:${path}`]))
  }
  return changed
}

if (import.meta.main) {
  const commit =
    process.argv[2] ??
    execFileSync("git", ["merge-base", "HEAD", "origin/main"], {
      encoding: "utf8",
    }).trim()
  const swapped = writeBase(commit, ".research/base")
  console.log(`.research/base/src: ${commit.slice(0, 8)}, ${swapped.length} files as it has them`)
  for (const path of swapped) console.log(`  ${path}`)
}
