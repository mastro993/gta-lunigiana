// A small git repository laid out like this one, for the map stamp's and stream-setup's tests: a
// build whose closure is two files, the inputs every map key reads, a part's manifest, and a file
// outside the map inputs (README.md).
import { execFileSync } from "node:child_process"
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { after } from "node:test"

const dirs: Array<string> = []
after(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})

/** An empty directory, removed after the test file. */
export const tempDir = (prefix: string): string => {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  dirs.push(dir)
  return dir
}

/** `git <args>` in `root`, its output trimmed; no hook, signature or user setting of the machine's. */
const git = (root: string, ...args: ReadonlyArray<string>): string =>
  execFileSync(
    "git",
    [
      "-c",
      "core.hooksPath=/dev/null",
      "-c",
      "commit.gpgSign=false",
      "-c",
      "user.name=test",
      "-c",
      "user.email=test@example.invalid",
      ...args,
    ],
    { cwd: root, encoding: "utf8" },
  ).trim()

/** Writes `files` (path → text) under `root`. */
export const write = (root: string, files: Record<string, string>): void => {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(root, path, ".."), { recursive: true })
    writeFileSync(join(root, path), text)
  }
}

/** Commits every change in `root`; returns the new HEAD. */
export const commit = (root: string, message: string): string => {
  git(root, "add", "-A")
  git(root, "commit", "--quiet", "--allow-empty", "-m", message)
  return git(root, "rev-parse", "HEAD")
}

/** The repository each `mapRepo` copies, made once per test file: git takes about 0.1 s to make one. */
let template: { readonly root: string; readonly first: string } | undefined

/** A repository of its own with one commit of a build and its inputs; returns its root and that commit. */
export const mapRepo = (): { readonly root: string; readonly first: string } => {
  if (template === undefined) {
    const root = tempDir("map-repo-")
    git(root, "init", "--quiet")
    write(root, {
      "src/tools/build-map.ts": `import "./terrain.ts"`,
      "src/tools/terrain.ts": "export const CELL = 4",
      "data/raw.lock.json": "{}",
      "data/parts/lucido.json": "{}",
      "package.json": "{}",
      "pnpm-lock.yaml": "",
      "README.md": "a map",
    })
    template = { root, first: commit(root, "first") }
  }
  const root = tempDir("map-repo-")
  cpSync(template.root, root, { recursive: true })
  return { root, first: template.first }
}
