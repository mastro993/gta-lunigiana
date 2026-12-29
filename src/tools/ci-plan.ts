// Decides what a run of ci.yml does, and prints it as `name=value` lines for $GITHUB_OUTPUT. Run:
// node src/tools/ci-plan.ts, in CI, with GH_TOKEN set and the checkout's parent commits fetched. It
// prints:
// - `tree`: the tree the run checks out. A pull request's run that passes uploads `tested-<tree>`.
// - `markdown`: on a pull request, true when every file it changes is Markdown or under docs/ (the
//   merge commit against its first parent, the base; a file moved counts at both its paths), so the
//   run skips the long and the map tests, which read neither. Lint and `pnpm test` still run: two
//   tests read README.md.
// - `maps`: each region of `MAPS` as JSON, for the jobs' matrix: its map's artifact and the run that
//   holds it, "" for one this run must build, and the same of its cut (ci-map.ts).
// - `missing`: those of `maps` this run must build, and `built`, true with none.
// - `passes`: the newest runs that kept the passes of slow tests (test-memo.ts), as JSON.
// - `promoted`: on main, the merged pull request's last successful run when it tested this very
//   tree and every map is still held, so main deploys what that run tested instead of building and
//   testing it again. Squash merges and the ruleset's "up to date" rule make the two trees equal; a
//   push that bypassed them leaves it empty, and main runs everything before it deploys.

import { execFileSync } from "node:child_process"

import * as v from "valibot"

import { cutArtifact, mapArtifact, runsHolding } from "./ci-map.ts"
import { mapKeys, type MapKeys, MAPS } from "./map-key.ts"
import { type Gh, gh, ghJson, REPO } from "./raw-lock.ts"
import { mapDir, regionFromArgs } from "./region.ts"

const Pulls = v.array(
  v.object({
    merged_at: v.nullable(v.string()),
    head: v.object({ sha: v.string(), repo: v.nullable(v.object({ id: v.number() })) }),
  }),
)
const RunIds = v.array(v.object({ databaseId: v.number() }))
const Artifacts = v.object({
  artifacts: v.array(v.object({ name: v.string(), expired: v.boolean() })),
})

/** Whether `paths`, the files a change touches, are all Markdown or under docs/ (and there are any). */
export const markdownOnly = (paths: ReadonlyArray<string>): boolean =>
  paths.length > 0 && paths.every((path) => path.endsWith(".md") || path.startsWith("docs/"))

/** A pull request's run whose tested tree main holds, and the repository its branch is in: this one, or the fork whose code the merge reviewed. */
export interface Tested {
  readonly run: string
  readonly repository: number | undefined
}

/**
 * The last successful pull request run of ci.yml for the pull request merged as commit `sha`, when
 * that run tested `tree`; undefined when there is none.
 */
export const testedRun = (run: Gh, sha: string, tree: string): Tested | undefined => {
  const merged = ghJson(run, Pulls, ["api", `repos/${REPO}/commits/${sha}/pulls`]).find(
    (pull) => pull.merged_at !== null,
  )
  if (merged === undefined) return undefined
  const [last] = ghJson(run, RunIds, [
    "run",
    "list",
    "--repo",
    REPO,
    "--workflow",
    "ci.yml",
    "--event",
    "pull_request",
    "--commit",
    merged.head.sha,
    "--status",
    "success",
    "--limit",
    "1",
    "--json",
    "databaseId",
  ])
  if (last === undefined) return undefined
  const { artifacts } = ghJson(run, Artifacts, [
    "api",
    `repos/${REPO}/actions/runs/${last.databaseId}/artifacts?per_page=100`,
  ])
  return artifacts.some(({ name, expired }) => name === `tested-${tree}` && !expired)
    ? { run: String(last.databaseId), repository: merged.head.repo?.id }
    : undefined
}

/** A region's map in the plan: its artifacts' names, and the run that holds each, "" for none. */
export interface PlannedMap {
  readonly region: string
  readonly file: string
  /** Where the game reads it, from the repository's root. */
  readonly home: string
  readonly map: string
  readonly mapRun: string
  readonly cut: string
  readonly cutKey: string
  readonly cutRun: string
}

/** The maps of `keys` (by region) in the plan, held by a run of this repository or of `forks`. */
export const planMaps = (
  run: Gh,
  keys: Readonly<Record<string, MapKeys>>,
  forks: ReadonlySet<number>,
): Array<PlannedMap> =>
  Object.entries(keys).map(([region, key]) => {
    const { file, test } = regionFromArgs(["--region", region]),
      map = mapArtifact(file, key.map),
      cut = cutArtifact(region, key.cut),
      mapRun = runsHolding(run, map, forks)[0] ?? ""
    return {
      region,
      file,
      home: mapDir({ test }),
      map,
      mapRun,
      cut,
      cutKey: key.cut,
      // The cut is read only to build the map.
      cutRun: mapRun === "" ? (runsHolding(run, cut, forks)[0] ?? "") : "",
    }
  })

/** How many runs' passes a run starts from: a few pull requests' at once, and main's. */
const PASSES = 8

/** What git prints for `args`, trimmed. */
const git = (...args: ReadonlyArray<string>): string =>
  execFileSync("git", args, { encoding: "utf8" }).trim()

if (import.meta.main) {
  const event = process.env["GITHUB_EVENT_NAME"],
    tree = git("rev-parse", "HEAD^{tree}")
  const changed =
    event === "pull_request" ? git("diff", "--name-only", "--no-renames", "HEAD^1", "HEAD") : ""
  const tested =
    event !== "pull_request" && process.env["GITHUB_REF"] === "refs/heads/main"
      ? testedRun(gh, git("rev-parse", "HEAD"), tree)
      : undefined
  // The forks whose artifacts this run may take: the one its own code comes from, a pull request's
  // on its next push or, on main, the merged one's.
  const forks = new Set(
    [tested?.repository, Number(process.env["HEAD_REPOSITORY"] || Number.NaN)].filter(
      (id): id is number => id !== undefined && !Number.isNaN(id),
    ),
  )
  const maps = planMaps(gh, await mapKeys(MAPS), forks),
    missing = maps.filter(({ mapRun }) => mapRun === "")
  console.log(`tree=${tree}`)
  console.log(`markdown=${markdownOnly(changed === "" ? [] : changed.split("\n"))}`)
  console.log(`maps=${JSON.stringify(maps)}`)
  console.log(`missing=${JSON.stringify(missing)}`)
  console.log(`built=${missing.length === 0}`)
  console.log(`passes=${JSON.stringify(runsHolding(gh, "passes", forks).slice(0, PASSES))}`)
  console.log(`promoted=${missing.length === 0 ? (tested?.run ?? "") : ""}`)
}
