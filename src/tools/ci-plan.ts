// Decides what a run of ci.yml does, and prints it as `name=value` lines for $GITHUB_OUTPUT. Run:
// node src/tools/ci-plan.ts, in CI, after the maps' cache lookup (HIT=true on a hit), with GH_TOKEN
// set and the checkout's parent commits fetched. It prints:
// - `tree`: the tree the run checks out. A pull request's run that passes uploads `tested-<tree>`.
// - `markdown`: on a pull request, true when every file it changes is Markdown or under docs/ (the
//   merge commit against its first parent, the base; a file moved counts at both its paths), so the
//   run skips the long and the map tests, which read neither. Lint and `pnpm test` still run: their
//   tests read CREDITS.md, every Markdown link and the docs' layout.
// - `promoted`: on main, the merged pull request's last successful run when it tested this very
//   tree and holds the maps and raw inputs (or the cache holds the maps already), so main deploys
//   what that run tested instead of building and testing it again. Squash merges and the ruleset's
//   "up to date" rule make the two trees equal; a push that bypassed them leaves it empty, and main
//   runs everything before it deploys.

import { execFileSync } from "node:child_process"

import * as v from "valibot"

import { type Gh, gh, ghJson, REPO } from "./raw-lock.ts"

const Pulls = v.array(
  v.object({ merged_at: v.nullable(v.string()), head: v.object({ sha: v.string() }) }),
)
const RunIds = v.array(v.object({ databaseId: v.number() }))
const Artifacts = v.object({
  artifacts: v.array(v.object({ name: v.string(), expired: v.boolean() })),
})

/** Whether `paths`, the files a change touches, are all Markdown or under docs/ (and there are any). */
export const markdownOnly = (paths: ReadonlyArray<string>): boolean =>
  paths.length > 0 && paths.every((path) => path.endsWith(".md") || path.startsWith("docs/"))

/**
 * The id of the last successful pull request run of ci.yml for the pull request merged as commit
 * `sha`, when that run tested `tree` and holds the maps and the raw inputs, or `hit` says the cache
 * holds the maps; "" when there is none.
 */
export const testedRun = (run: Gh, sha: string, tree: string, hit: boolean): string => {
  const merged = ghJson(run, Pulls, ["api", `repos/${REPO}/commits/${sha}/pulls`]).find(
    (pull) => pull.merged_at !== null,
  )
  if (merged === undefined) return ""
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
  if (last === undefined) return ""
  const held = new Set(
    ghJson(run, Artifacts, [
      "api",
      `repos/${REPO}/actions/runs/${last.databaseId}/artifacts?per_page=100`,
    ])
      .artifacts.filter((artifact) => !artifact.expired)
      .map((artifact) => artifact.name),
  )
  if (!held.has(`tested-${tree}`)) return ""
  if (!hit && !(held.has("maps") && held.has("raw"))) return ""
  return String(last.databaseId)
}

/** What git prints for `args`, trimmed. */
const git = (...args: ReadonlyArray<string>): string =>
  execFileSync("git", args, { encoding: "utf8" }).trim()

if (import.meta.main) {
  const event = process.env["GITHUB_EVENT_NAME"],
    tree = git("rev-parse", "HEAD^{tree}")
  const changed =
    event === "pull_request" ? git("diff", "--name-only", "--no-renames", "HEAD^1", "HEAD") : ""
  const promoted =
    event !== "pull_request" && process.env["GITHUB_REF"] === "refs/heads/main"
      ? testedRun(gh, git("rev-parse", "HEAD"), tree, process.env["HIT"] === "true")
      : ""
  console.log(`tree=${tree}`)
  console.log(`markdown=${markdownOnly(changed === "" ? [] : changed.split("\n"))}`)
  console.log(`promoted=${promoted}`)
}
