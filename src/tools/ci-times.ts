// Reports how long CI keeps a pull request waiting, and whether production only ever served a
// commit whose CI passed first. Run: node src/tools/ci-times.ts [--since YYYY-MM-DD] [--runs N]
// (pnpm ci-times), with the GitHub CLI signed in. It reads the newest N successful pull request runs
// of ci.yml (20 by default): a run built the maps when its `reproducible` job ran, restored them
// when it did not, and checked Markdown alone when it skipped every `map tests` job, which leaves it
// out. It reads the newest N deployments to github-pages too, and counts those that served. It
// exits 1 when either kind has fewer than 3 runs or a median over its target, when no deployment
// served, or when one went out before a `check` run on its commit had passed (`check` is the job
// every other job of ci.yml feeds, and the deploy waits for it): the done-check of
// docs/specs/faster-merges.md.

import { parseArgs } from "node:util"

import * as v from "valibot"

import { type Gh, gh, REPO } from "./raw-lock.ts"

/** The minutes a pull request's CI run may take at the median when it restores the maps. */
const RESTORED_TARGET = 12

/** The minutes a pull request's CI run may take at the median when it builds the maps. */
const BUILT_TARGET = 40

/** The fewest runs of a kind whose median the targets are checked against. */
const MIN_RUNS = 3

/** The pull request runs of one kind: their wall times in minutes, slowest first, and their median. */
export interface Runs {
  readonly minutes: ReadonlyArray<number>
  readonly median: number
}

/** What `report` found: the runs by kind, and the deployments that served and went out unchecked. */
export interface Report {
  readonly restored: Runs
  readonly built: Runs
  /** The runs that checked Markdown alone, left out of both kinds. */
  readonly markdown: number
  readonly served: number
  readonly unchecked: ReadonlyArray<string>
  readonly ok: boolean
}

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

/** Whether `runs` hold enough runs and their median is within `target` minutes. */
const within = (runs: Runs, target: number): boolean =>
  runs.minutes.length >= MIN_RUNS && runs.median <= target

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
  let markdown = 0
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
    const mapTests = jobs.filter((job) => job.name.startsWith("map tests"))
    if (mapTests.length > 0 && mapTests.every((job) => job.conclusion === "skipped")) {
      markdown++
      continue
    }
    const minutes = (Date.parse(updatedAt) - Date.parse(startedAt)) / 60_000
    const rebuilt = jobs.some((job) => job.name === "reproducible" && job.conclusion !== "skipped")
    ;(rebuilt ? built : restored).push(minutes)
  }
  const unchecked: Array<string> = []
  let served = 0
  const deployments = ask(run, Deployments, [
    "api",
    `repos/${REPO}/deployments?environment=github-pages&per_page=${Math.min(count, 100)}`,
  ]).filter((deployment) => since === "" || deployment.created_at >= since)
  for (const { id, sha, created_at } of deployments) {
    // A deployment served once it reached success; GitHub marks it inactive when the next one does.
    const statuses = ask(run, Statuses, [
      "api",
      `repos/${REPO}/deployments/${id}/statuses?per_page=100`,
    ])
    if (!statuses.some((status) => status.state === "success")) continue
    served++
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
    markdown,
    served,
    unchecked,
    ok:
      within(restoredRuns, RESTORED_TARGET) &&
      within(builtRuns, BUILT_TARGET) &&
      served > 0 &&
      unchecked.length === 0,
  }
}

/** One line on `runs` against `target`. */
const line = (kind: string, runs: Runs, target: number): string =>
  runs.minutes.length < MIN_RUNS
    ? `${kind}: ${runs.minutes.length} runs, fewer than ${MIN_RUNS} (target ${target} min): FAIL`
    : `${kind}: median ${runs.median.toFixed(1)} min over ${runs.minutes.length} runs, slowest ${runs.minutes[0]!.toFixed(1)} (target ${target}): ${within(runs, target) ? "ok" : "FAIL"}`

/** The flags of the command line, checked: the run count and the first day, or "". */
export const flags = (argv: Array<string>): { count: number; since: string } => {
  const { values } = parseArgs({
    args: argv,
    options: { runs: { type: "string" }, since: { type: "string" } },
    strict: true,
    allowPositionals: false,
  })
  const count = Number(values.runs ?? "20"),
    since = values.since,
    day = Date.parse(`${since}T00:00:00Z`)
  if (!Number.isInteger(count) || count < 1)
    throw new Error(`--runs takes a whole number: ${count}`)
  if (
    since !== undefined &&
    (Number.isNaN(day) || new Date(day).toISOString().slice(0, 10) !== since)
  )
    throw new Error(`--since takes a date, YYYY-MM-DD: ${since}`)
  return { count, since: since ?? "" }
}

if (import.meta.main) {
  const { count, since } = flags(process.argv.slice(2))
  const found = report(gh, count, since)
  console.log(line("maps restored", found.restored, RESTORED_TARGET))
  console.log(line("maps built", found.built, BUILT_TARGET))
  if (found.markdown > 0) console.log(`Markdown alone: ${found.markdown} runs, left out`)
  console.log(
    found.served === 0
      ? "deployments: none served: FAIL"
      : found.unchecked.length === 0
        ? `deployments: each of ${found.served} went out after a passing check on its commit: ok`
        : `deployments before a passing check: ${found.unchecked.map((sha) => sha.slice(0, 8)).join(", ")}: FAIL`,
  )
  process.exitCode = found.ok ? 0 : 1
}
