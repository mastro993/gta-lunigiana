import { execFileSync } from "node:child_process"
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { after } from "node:test"

import { PROGRAMS } from "../programs.ts"
import { writeLock } from "../raw-lock.ts"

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

/** `git <args>` in `root`; no hook, signature or user setting of the machine's. */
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
const commit = (root: string, message: string): string => {
  git(root, "add", "-A")
  git(root, "commit", "--quiet", "--allow-empty", "-m", message)
  return git(root, "rev-parse", "HEAD")
}

let template: { readonly root: string; readonly first: string } | undefined

/**
 * A repository of its own with one commit of a build and its inputs, and an empty lock; returns its
 * root and that commit. Its own config hides untracked files from `git status`, as a user's can, so
 * the code under test must not rely on git's defaults.
 */
export const mapRepo = (): { readonly root: string; readonly first: string } => {
  if (template === undefined) {
    const root = tempDir("map-repo-")
    git(root, "init", "--quiet")
    git(root, "config", "status.showUntrackedFiles", "no")
    write(root, {
      ...Object.fromEntries(
        Object.values(PROGRAMS)
          .flat()
          .map((name) => [`src/tools/${name}`, `import "./terrain.ts"`]),
      ),
      "src/tools/terrain.ts": "export const CELL = 4",
      "data/parts/lucido.json": "{}",
      "README.md": "a map",
    })
    writeLock({}, join(root, "data/raw.lock.json"))
    template = { root, first: commit(root, "first") }
  }
  const root = tempDir("map-repo-")
  cpSync(template.root, root, { recursive: true })
  return { root, first: template.first }
}
