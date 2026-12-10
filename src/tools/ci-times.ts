// Reports how long CI keeps a pull request waiting, and whether production only ever served a
// commit whose CI passed first. Run: node src/tools/ci-times.ts [--since YYYY-MM-DD] [--runs N]
// (pnpm ci-times), with the GitHub CLI signed in. It reads the newest N successful pull request runs
// of ci.yml (20 by default), each a run that built the maps when its `reproducible` job ran, else one
// that restored them, and the newest N deployments to github-pages that served. It exits 1 when the
// median run of either kind takes longer than its target, or when a deployment went out before a
// `check` run on its commit had passed: the done-check of docs/specs/faster-merges.md.

import * as v from "valibot"

import { type Gh, gh, REPO } from "./raw-lock.ts"

/** The minutes a pull request's CI run may take at the median when it restores the maps. */
export const RESTORED_TARGET = 12

/** The minutes a pull request's CI run may take at the median when it builds the maps. */
export const BUILT_TARGET = 40

/** The pull request runs of one kind: their wall times in minutes, slowest first, and their median. */
export interface Runs {
  readonly minutes: ReadonlyArray<number>
  readonly median: number
}

/** What `report` found: the runs by kind, the deployed commits with no passing check before them. */
export interface Report {
  readonly restored: Runs
  readonly built: Runs
  readonly unchecked: ReadonlyArray<string>
  readonly ok: boolean
}

// The fields this reads of the GitHub CLI's replies (`gh run list`, `gh run view`, `gh api`).
const RunList = v.array(
  v.object({ databaseId: v.number(), startedAt: v.string(), updatedAt: v.string() }),
)
const RunJobs = v.object({ jobs: v.array(v.object({ name: v.string(), conclusion: v.string() })) })
const Deployments = v.array(v.object({ id: v.number(), sha: v.string(), created_at: v.string() }))
const Statuses = v.array(v.object({ state: v.string() }))
const CheckRuns = v.object({
  check_runs: v.array(
    v.object({ conclusion: v.nullable(v.string()), completed_at: v.nullable(v.string()) }),
  ),
})

/** The GitHub CLI's JSON reply to `args`, parsed by `schema`. */
const ask = <S extends v.GenericSchema>(
  run: Gh,
  schema: S,
  args: ReadonlyArray<string>,
): v.InferOutput<S> => v.parse(schema, JSON.parse(run(args)))

/** `minutes` slowest first with their median, NaN for none. */
const runsOf = (minutes: Array<number>): Runs => {
  const sorted = minutes.toSorted((a, b) => b - a),
    mid = sorted.length >> 1
  if (sorted.length === 0) return { minutes: sorted, median: Number.NaN }
  return {
    minutes: sorted,
    median: sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2,
  }
}

/** Whether `runs` exist and their median is within `target` minutes (NaN, for none, is not). */
const within = (runs: Runs, target: number): boolean => runs.median <= target

/** The newest `count` pull request runs and deployments since `since` (a date, or "" for any). */
export const report = (run: Gh, count: number, since: string): Report => {
  const created = since === "" ? [] : ["--created", `>=${since}`]
  const prRuns = ask(run, RunList, [
    "run",
    "list",
    "--repo",
    REPO,
    "--workflow",
    "ci.yml",
    "--event",
    "pull_request",
    "--status",
    "success",
    "--limit",
    String(count),
    ...created,
    "--json",
    "databaseId,startedAt,updatedAt",
  ])
  const restored: Array<number> = [],
    built: Array<number> = []
  for (const { databaseId, startedAt, updatedAt } of prRuns) {
    const { jobs } = ask(run, RunJobs, [
      "run",
      "view",
      String(databaseId),
      "--repo",
      REPO,
      "--json",
      "jobs",
    ])
    const minutes = (Date.parse(updatedAt) - Date.parse(startedAt)) / 60_000
    const rebuilt = jobs.some((job) => job.name === "reproducible" && job.conclusion !== "skipped")
    ;(rebuilt ? built : restored).push(minutes)
  }
  const unchecked: Array<string> = []
  const deployments = ask(run, Deployments, [
    "api",
    `repos/${REPO}/deployments?environment=github-pages&per_page=${count}`,
  ]).filter((deployment) => since === "" || deployment.created_at >= since)
  for (const { id, sha, created_at } of deployments) {
    // A deployment served once it reached success; GitHub marks it inactive when the next one does.
    const statuses = ask(run, Statuses, [
      "api",
      `repos/${REPO}/deployments/${id}/statuses?per_page=100`,
    ])
    if (!statuses.some((status) => status.state === "success")) continue
    const { check_runs } = ask(run, CheckRuns, [
      "api",
      `repos/${REPO}/commits/${sha}/check-runs?check_name=check`,
    ])
    const passedFirst = check_runs.some(
      (check) =>
        check.conclusion === "success" &&
        check.completed_at !== null &&
        check.completed_at <= created_at,
    )
    if (!passedFirst) unchecked.push(sha)
  }
  const restoredRuns = runsOf(restored),
    builtRuns = runsOf(built)
  return {
    restored: restoredRuns,
    built: builtRuns,
    unchecked,
    ok:
      within(restoredRuns, RESTORED_TARGET) &&
      within(builtRuns, BUILT_TARGET) &&
      unchecked.length === 0,
  }
}

/** One line on `runs` against `target`. */
const line = (kind: string, runs: Runs, target: number): string =>
  runs.minutes.length === 0
    ? `${kind}: no runs (target ${target} min): FAIL`
    : `${kind}: median ${runs.median.toFixed(1)} min over ${runs.minutes.length} runs, slowest ${runs.minutes[0]!.toFixed(1)} (target ${target}): ${within(runs, target) ? "ok" : "FAIL"}`

if (import.meta.main) {
  const args = process.argv.slice(2),
    flag = (name: string): string | undefined => args[args.indexOf(name) + 1]
  const count = args.includes("--runs") ? Number(flag("--runs")) : 20,
    since = args.includes("--since") ? (flag("--since") ?? "") : ""
  if (!Number.isInteger(count) || count < 1)
    throw new Error(`--runs takes a whole number: ${count}`)
  if (since !== "" && !/^\d{4}-\d{2}-\d{2}$/.test(since))
    throw new Error(`--since takes a date, YYYY-MM-DD: ${since}`)
  const found = report(gh, count, since)
  console.log(line("maps restored", found.restored, RESTORED_TARGET))
  console.log(line("maps built", found.built, BUILT_TARGET))
  console.log(
    found.unchecked.length === 0
      ? "deployments: each went out after a passing check on its commit: ok"
      : `deployments before a passing check: ${found.unchecked.map((sha) => sha.slice(0, 8)).join(", ")}: FAIL`,
  )
  process.exitCode = found.ok ? 0 : 1
}
