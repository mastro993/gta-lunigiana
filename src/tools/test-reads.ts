// What a test file reads besides its code, written down as it runs: the memo of passed tests
// (test-memo.ts) preloads this into the test's process, and through NODE_OPTIONS into every worker
// and node process it starts. Each path node's fs is asked for goes on a line of the test's own file
// in the directory TEST_READS_DIR, once a process, as it is asked, so a process killed at its end
// loses none; a folder listed with all under it ends in `/**`. After a tab comes the inode that stood
// there then, none where nothing did. A module the test's own thread loads
// goes after an `@`, and one that another thread or process loads after an `&`: a file read like any
// other, as the test's bundle holds what its own thread runs. Every thread and process started is a `>`, and
// each that runs this a `<`: one more of the first says that something ran unseen (a thread made from
// text, a process with an environment of its own). A line beginning `!` says why the test's pass cannot
// be kept: it started a program other than node, or asked fs in a way this does not follow.

import childProcess from "node:child_process"
import fs, { appendFileSync, statSync } from "node:fs"
import { registerHooks, syncBuiltinESMExports } from "node:module"
import { basename, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { promisify } from "node:util"
import workerThreads from "node:worker_threads"

const dir = process.env["TEST_READS_DIR"]
if (dir !== undefined) {
  /** Whether this is the test's own process, which names the file, on its main thread: what it starts finds the name in its environment. */
  const own = process.env["TEST_READS"] === undefined && workerThreads.isMainThread,
    record = (process.env["TEST_READS"] ??= join(dir, encodeURIComponent(process.argv[1]!))),
    append = appendFileSync,
    stat = statSync,
    seen = new Set<string>()
  const tell = (line: string) => append(record, `${line}\n`)
  /** Writes `line` down, once, with what `more` gives after it. */
  const note = (line: string, more = () => "") => {
    if (seen.has(line)) return
    seen.add(line)
    tell(line + more())
  }
  /** What a line ends with: the inode at `path`, none where nothing stands or can be asked about. */
  const inode = (path: string) => () => {
    try {
      return `\t${stat(path, { bigint: true, throwIfNoEntry: false })?.ino ?? ""}`
    } catch {
      return "\t"
    }
  }
  if (!own) tell("<")
  /** Whether node is resolving or loading a module, through the same fs: its code is the bundle's, not a file the test read. */
  let loading = false
  const asLoader = <T>(step: () => T): T => {
    const before = loading
    loading = true
    try {
      return step()
    } finally {
      loading = before
    }
  }
  /** Writes down `path`, from this process's folder, with `under` after it. */
  const notePath = (path: unknown, under = "") => {
    if (loading) return
    const noteAt = (at: string) => note(at + under, inode(at))
    if (typeof path === "string") noteAt(resolve(path))
    else if (path instanceof URL) noteAt(fileURLToPath(path))
    else if (path instanceof Uint8Array) noteAt(resolve(Buffer.from(path).toString()))
    // a number is a descriptor, whose path was noted as it was opened
  }
  const recursive = (options: unknown): boolean =>
    typeof options === "object" &&
    options !== null &&
    (options as { recursive?: unknown }).recursive === true
  type Method = (...args: Array<unknown>) => unknown
  type Before = (args: Array<unknown>) => void
  /** `method` with its own properties, calling `before` with its arguments first; so does what `promisify` gives for it, which calls the method itself (and is its own such form). */
  const noting = (method: Method, before: Before): Method => {
    const own: PropertyDescriptorMap = Object.getOwnPropertyDescriptors(method),
      promised = own[promisify.custom]
    const noted = function (this: unknown, ...args: Array<unknown>) {
      before(args)
      return method.apply(this, args)
    }
    if (promised !== undefined)
      promised.value = promised.value === method ? noted : noting(promised.value as Method, before)
    return Object.defineProperties(noted, own)
  }
  /** Replaces the methods `names` of `of` by ones that call `before` with their arguments first. */
  const wrap = (of: object, names: ReadonlyArray<string>, before: Before) => {
    const methods = of as Record<string, Method>
    for (const name of names) methods[name] = noting(methods[name]!, before)
  }
  const first = ([path]: Array<unknown>) => notePath(path)
  const listed = ([path, options]: Array<unknown>) =>
    notePath(path, recursive(options) ? "/**" : "")
  const both = ([from, to, options]: Array<unknown>) => {
    if (recursive(options)) note("!it copies a folder")
    notePath(from)
    notePath(to)
  }
  const reads = ["readFile", "stat", "lstat", "access", "open", "realpath", "readlink"],
    lists = ["readdir", "opendir"]
  const sync = (names: ReadonlyArray<string>) => names.map((name) => `${name}Sync`)
  wrap(fs, [...reads, ...sync(reads), "exists", "existsSync"], first)
  wrap(fs, ["createReadStream", "openAsBlob"], first)
  wrap(fs, [...lists, ...sync(lists)], listed)
  wrap(fs, ["copyFile", "copyFileSync", "cp", "cpSync"], both)
  wrap(fs.promises, reads, first)
  wrap(fs.promises, lists, listed)
  wrap(fs.promises, ["copyFile", "cp"], both)
  wrap(fs, ["glob", "globSync"], () => note("!it lists files by a glob"))
  wrap(fs.promises, ["glob"], () => note("!it lists files by a glob"))
  const program = ([file]: Array<unknown>) => {
    if (file === process.execPath) tell(">")
    else note(`!it runs ${basename(String(file)).split(" ")[0]}`)
  }
  wrap(childProcess, ["spawn", "spawnSync", "execFile", "execFileSync"], program)
  wrap(childProcess, ["exec", "execSync"], program)
  wrap(childProcess, ["fork"], () => tell(">"))
  workerThreads.Worker = new Proxy(workerThreads.Worker, {
    construct: (worker, args, target) => {
      tell(">")
      return Reflect.construct(worker, args, target) as object
    },
  })
  syncBuiltinESMExports()
  registerHooks({
    resolve: (specifier, context, next) => asLoader(() => next(specifier, context)),
    load: (url, context, next) => {
      if (url.startsWith("file:")) {
        const path = fileURLToPath(url)
        note(`${own ? "@" : "&"}${path}`, inode(path))
      }
      return asLoader(() => next(url, context))
    },
  })
}
