/**
 * A scratch data/raw and lock, and a fake GitHub CLI, for the pin-raw tests, shared by `pin-raw.test.ts` and `pin-raw.long-test.ts`.
 *
 * @module tools/__tests__/pin-fakes
 */
import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { basename, join } from "node:path"

import { digestOf } from "../file-digest.ts"
import { type Lock, REPO, writeLock } from "../raw-lock.ts"

/** The scratch directories made, for each test file's `after` to remove. */
export const dirs: Array<string> = []

/** A data/raw holding `files` (path → text) and a lock holding `lock`. */
export const scratch = (files: Record<string, string>, lock: Lock) => {
  const dir = mkdtempSync(join(tmpdir(), "pin-raw-test-")),
    raw = join(dir, "raw"),
    lockPath = join(dir, "raw.lock.json")
  dirs.push(dir)
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(raw, path, ".."), { recursive: true })
    writeFileSync(join(raw, path), text)
  }
  writeLock(lock, lockPath)
  return { raw, lockPath }
}

/**
 * A fake GitHub CLI whose releases have the tags `taken`, in `REPO`, and `forkTaken`, in any other
 * repository: it answers `release list`, and records each release `release create` makes (as a
 * draft, its flags), the assets each `release upload` adds (their names and texts, read when it is
 * called; `uploads` keeps each call's count), whether `release edit --draft=false` published it, and
 * deletes it on `release delete`. The first `refuse` uploads throw, as GitHub's rate limit does.
 */
export const fakeGh = (
  taken: ReadonlyArray<string> = [],
  forkTaken: ReadonlyArray<string> = [],
  refuse = 0,
) => {
  const created: Array<{
    repo: string
    tag: string
    assets: Record<string, string>
    flags: Array<string>
    published: boolean
  }> = []
  const uploads: Array<number> = []
  let refused = 0
  const release = (repo: string, tag: string) => {
    const r = created.find((c) => c.repo === repo && c.tag === tag)
    assert.ok(r, `no release ${tag} in ${repo}`)
    return r
  }
  const run = (args: ReadonlyArray<string>): string => {
    const repo = args[args.indexOf("--repo") + 1]!
    assert.equal(args[0], "release")
    if (args[1] === "list")
      return (repo === REPO ? taken : forkTaken).map((tag) => `${tag}\n`).join("")
    if (args[1] === "create") {
      const flag = args.indexOf("--title")
      assert.equal(flag, 3, "a release is created with no files: they are uploaded after")
      created.push({
        repo,
        tag: args[2]!,
        assets: {},
        flags: args.slice(flag).filter((arg) => arg.startsWith("--")),
        published: false,
      })
    } else if (args[1] === "upload") {
      if (refused < refuse) {
        refused++
        throw new Error("HTTP 403: You have exceeded a secondary rate limit.")
      }
      const r = release(repo, args[2]!),
        files = args.slice(3, args.indexOf("--repo")).filter((arg) => !arg.startsWith("--"))
      for (const file of files) r.assets[basename(file)] = readFileSync(file, "utf8")
      uploads.push(files.length)
    } else if (args[1] === "edit") {
      assert.ok(args.includes("--draft=false"))
      release(repo, args[2]!).published = true
    } else if (args[1] === "delete") created.splice(created.indexOf(release(repo, args[2]!)), 1)
    else assert.fail(`unexpected gh ${args.join(" ")}`)
    return ""
  }
  return { run, created, uploads }
}

/** A log that says nothing. */
export const quiet = () => undefined

/** What a fetch tool records for `text` from `source`. */
export const fetched = (text: string, source = "s") => ({ ...digestOf(Buffer.from(text)), source })
