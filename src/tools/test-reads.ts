// What a test file reads besides its code, written down as it runs: the memo of passed tests
// (test-memo.ts) preloads this into the test's process, and through NODE_OPTIONS into every worker
// and node process it starts. Each path node's fs is asked for goes on a line of the test's own file
// in the directory TEST_READS_DIR, once a process, as it is asked, so a process killed at its end
// loses none; a module loaded, after an `@`. A line beginning `!` says why the test's pass cannot be
// kept: it started a program other than node, whose reads nothing here sees, or it asked fs in a way
// this does not follow.

import childProcess from "node:child_process"
import fs, { appendFileSync } from "node:fs"
import { registerHooks, syncBuiltinESMExports } from "node:module"
import { basename, join } from "node:path"
import { fileURLToPath } from "node:url"
import { promisify } from "node:util"

const dir = process.env["TEST_READS_DIR"]
if (dir !== undefined) {
  // The test's process names the file, and the processes it starts find the name in their environment.
  const record = (process.env["TEST_READS"] ??= join(dir, encodeURIComponent(process.argv[1]!))),
    append = appendFileSync,
    seen = new Set<string>()
  const note = (line: string) => {
    if (seen.has(line)) return
    seen.add(line)
    append(record, `${line}\n`)
  }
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
  const notePath = (path: unknown) => {
    if (loading) return
    if (typeof path === "string") note(path)
    else if (path instanceof URL) note(fileURLToPath(path))
    else if (path instanceof Uint8Array) note(Buffer.from(path).toString())
    // a number is a descriptor, whose path was noted as it was opened
  }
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
  const both = ([from, to]: Array<unknown>) => (notePath(from), notePath(to))
  const reads = ["readFile", "readdir", "stat", "lstat", "access", "open", "opendir", "realpath"]
  wrap(fs, [...reads, ...reads.map((name) => `${name}Sync`), "exists", "existsSync"], first)
  wrap(fs, ["createReadStream", "openAsBlob"], first)
  wrap(fs, ["copyFile", "copyFileSync", "cp", "cpSync"], both)
  wrap(fs.promises, [...reads, "copyFile", "cp"], both)
  wrap(fs, ["glob", "globSync"], () => note("!it lists files by a glob"))
  wrap(fs.promises, ["glob"], () => note("!it lists files by a glob"))
  const program = ([file]: Array<unknown>) => {
    if (file !== process.execPath) note(`!it runs ${basename(String(file)).split(" ")[0]}`)
  }
  wrap(childProcess, ["spawn", "spawnSync", "execFile", "execFileSync"], program)
  wrap(childProcess, ["exec", "execSync"], program)
  syncBuiltinESMExports()
  registerHooks({
    resolve: (specifier, context, next) => asLoader(() => next(specifier, context)),
    load: (url, context, next) => {
      if (url.startsWith("file:")) note(`@${fileURLToPath(url)}`)
      return asLoader(() => next(url, context))
    },
  })
}
