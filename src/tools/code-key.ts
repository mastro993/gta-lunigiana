// The identity of a program's code: a SHA-256 over the bundle Rolldown makes of it, tree-shaken and
// minified, the npm code it runs included. So it moves when what the program runs changes, and not
// with a comment, a type, a formatting, an export the program never reads or a file it only shares a
// folder with. Whatever is made by a program from inputs of its own can be kept under this key and
// theirs, as the maps are (map-key.ts) and the map tests' passes (test-memo.ts). The same files give
// the same bundle on every machine, as Rolldown is pinned by the lock; Node's own modules stay
// imports, so a key says nothing of the Node that runs the program.
//
// Rolldown keeps every statement it cannot prove free of effects, so a module's top-level calls stay
// in the bundle of whatever imports it: a key can move when nothing the program gives does, never
// the other way round. But it follows an import of a name written out, and no other: a program that
// loads a module by a name it works out, or watches what node loads, sees what its bundle leaves
// out, so the text of all its modules is in its key too (`UNFOLLOWED`).
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { join, relative, sep } from "node:path"

import { rolldown } from "rolldown"

/** The SHA-256 of `parts`, each apart from the next: 64 hex digits. */
export const digest = (parts: Iterable<string | Uint8Array>): string => {
  const hash = createHash("sha256")
  for (const part of parts) hash.update(`${part.length}\0`).update(part)
  return hash.digest("hex")
}

/**
 * What in a module's text loads code the bundler does not follow, or may watch node load it:
 * `require`, an `import()` of anything but a name written out, and node's own module system.
 */
export const UNFOLLOWED =
  /\brequire\s*\(|\bimport\s*\((?!\s*(?:\)|["'][^"'\n]*["']\s*[,)]))|["']node:module["']/

/** What the bundler remarks on that leaves no code out: a module imported both ways, or in a circle. */
const HARMLESS: ReadonlySet<string> = new Set(["INEFFECTIVE_DYNAMIC_IMPORT", "CIRCULAR_DEPENDENCY"])

/** A program's key, and every source file it holds, `/`-separated from the repository's root, those the bundle drops as unread included. */
export interface ProgramCode {
  readonly key: string
  readonly modules: ReadonlySet<string>
}

/** V8's version, whose `Math.hypot` and `sqrt` the build calls: what it makes is kept under this beside the code. */
export const V8 = process.versions.v8.split(".").slice(0, 2).join(".")

/**
 * The code of the program at `entry` (a path under `root`), or with `alone` that of its own file and
 * none it imports. An import of a file that is not there throws.
 */
export const programCode = async (
  entry: string,
  root: string,
  alone = false,
): Promise<ProgramCode> => {
  const bundle = await rolldown({
    input: join(root, entry),
    cwd: root,
    platform: "node",
    external: alone ? (_, importer) => importer !== undefined : /^node:/,
    onLog: (_, log) => {
      if (!HARMLESS.has(log.code ?? "")) throw new Error(`${entry}: ${log.message}`)
    },
  })
  try {
    const { output } = await bundle.generate({
      format: "esm",
      minify: true,
      comments: false,
      entryFileNames: "[name].js",
      chunkFileNames: "[name].js",
    })
    const modules = (await bundle.watchFiles)
      .map((file) => relative(root, file).split(sep).join("/"))
      .sort()
    const textOf = (path: string) => readFileSync(join(root, path), "utf8"),
      // The packages' code is out of it: none of them loads the game's.
      unfollowed = modules.some(
        (path) => !path.includes("node_modules/") && UNFOLLOWED.test(textOf(path)),
      )
    return {
      key: digest([
        ...output
          .toSorted((a, b) => (a.fileName < b.fileName ? -1 : 1))
          .flatMap((file) => [file.fileName, file.type === "chunk" ? file.code : file.source]),
        ...(unfollowed ? modules.flatMap((path) => [path, textOf(path)]) : []),
      ]),
      modules: new Set(modules),
    }
  } finally {
    await bundle.close()
  }
}

/** The key of the program at `entry`, or with `alone` of its own file (`programCode`): 64 hex digits. */
export const codeKey = async (entry: string, root: string, alone = false): Promise<string> =>
  (await programCode(entry, root, alone)).key
