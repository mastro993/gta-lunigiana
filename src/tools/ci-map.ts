// The maps CI has built. A run of ci.yml that builds a region's map uploads it, once its x64 and
// arm64 builds match, as an artifact named by its key (`mapArtifact`), and its cut beside it
// (`cutArtifact`), so any later run and any checkout that needs the same map takes that one: a pull
// request's next push, main after the merge (ci-plan.ts), a new worktree (`downloadMap`, which asks
// the GitHub CLI, and builds the map when it is signed out or there is no such artifact). A run of a
// fork's branch takes them too, but no other run takes its own (`runsHolding`).
import { execFileSync } from "node:child_process"
import { readdirSync, rmSync } from "node:fs"
import { join } from "node:path"

import * as v from "valibot"

import { readStamp } from "./map-stamp.ts"
import { type Gh, ghJson, REPO } from "./raw-lock.ts"

/** The name of the artifact that holds the map `file` under map key `key`. */
export const mapArtifact = (file: string, key: string): string => `map-${file}-${key}`

/** The name of the artifact that holds region `region`'s cut under cut key `key`. */
export const cutArtifact = (region: string, key: string): string => `cut-${region}-${key}`

const Artifacts = v.object({
  artifacts: v.array(
    v.object({
      expired: v.boolean(),
      workflow_run: v.object({
        id: v.number(),
        repository_id: v.number(),
        head_repository_id: v.number(),
      }),
    }),
  ),
})

/**
 * The runs that hold an artifact named `name`, the newest first: those of this repository's own
 * branches. Never a fork's, whose code could have put any file under the name, but run `tested` when
 * given, which then comes first.
 */
export const runsHolding = (run: Gh, name: string, tested?: string): Array<string> => {
  const runs = ghJson(run, Artifacts, [
    "api",
    `repos/${REPO}/actions/artifacts?name=${name}&per_page=30`,
  ]).artifacts.flatMap(({ expired, workflow_run: { id, repository_id, head_repository_id } }) =>
    !expired && (head_repository_id === repository_id || String(id) === tested) ? [String(id)] : [],
  )
  return tested !== undefined && runs.includes(tested) ? [tested, ...runs] : runs
}

/** Runs the GitHub CLI, its errors held back: any of them leaves the map to be built. */
const quietGh: Gh = (args) =>
  execFileSync("gh", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] })

/**
 * Downloads the map `file` of map key `key` into the directory `dir`, as a build there leaves it:
 * whether it did. CI's own builds never do: a run compares what its two machines build.
 */
export const downloadMap = (file: string, key: string, dir: string, run = quietGh): boolean => {
  if (process.env["CI"] !== undefined) return false
  const name = mapArtifact(file, key)
  try {
    const [holder] = runsHolding(run, name)
    if (holder === undefined) return false
    run(["run", "download", holder, "--repo", REPO, "--name", name, "--dir", dir])
    if (readStamp(join(dir, file))?.key === key) return true
  } catch {
    // Signed out, offline, or a download cut short: built here instead.
  }
  for (const path of readdirSync(dir)) rmSync(join(dir, path), { recursive: true })
  return false
}
