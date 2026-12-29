import assert from "node:assert/strict"
import { test } from "node:test"

import { flags, report } from "../ci-times.ts"
import type { Gh } from "../raw-lock.ts"

/** A pull request run of `minutes` that built the maps when `built`, or checked Markdown alone; with `old`, its jobs under the names they had before 2026-12-29. */
interface FakeRun {
  readonly minutes: number
  readonly old?: boolean
  readonly built?: boolean
  readonly markdown?: boolean
}

/** One `check` run on a deployed commit. */
interface FakeCheck {
  readonly conclusion: string | null
  readonly completed_at: string | null
}

/** A deployment of `sha` at `at`, its statuses newest first, and its commit's `check` runs. */
interface FakeDeploy {
  readonly sha: string
  readonly at: string
  readonly states: ReadonlyArray<string>
  readonly checks: ReadonlyArray<FakeCheck>
}

/** A GitHub CLI answering with `runs` and `deploys`, recording every call in `calls`. */
const fakeGh = (
  runs: ReadonlyArray<FakeRun>,
  deploys: ReadonlyArray<FakeDeploy>,
  calls: Array<ReadonlyArray<string>> = [],
): Gh => {
  const start = Date.parse("2026-12-11T10:00:00Z")
  return (args) => {
    calls.push(args)
    const [verb, what] = args
    if (verb === "run" && what === "list")
      return JSON.stringify(
        runs.map((run, i) => ({
          databaseId: i,
          startedAt: new Date(start).toISOString(),
          updatedAt: new Date(start + run.minutes * 60_000).toISOString(),
        })),
      )
    if (verb === "run" && what === "view") {
      const run = runs[Number(args[2])]!
      if (run.old === true)
        return JSON.stringify({
          jobs: [
            { name: "reproducible", conclusion: run.built === true ? "success" : "skipped" },
            { name: "map tests 1/6", conclusion: run.markdown === true ? "skipped" : "success" },
          ],
        })
      return JSON.stringify({
        jobs: [
          // A matrix job skipped whole shows as one job, its name unexpanded (seen on 2026-12-10).
          run.built === true
            ? { name: "rebuild cesena", conclusion: "success" }
            : { name: "rebuild ${{ matrix.map.region }}", conclusion: "skipped" },
          ...(run.markdown === true
            ? [{ name: "slow tests ${{ matrix.shard }}/4", conclusion: "skipped" }]
            : [1, 2].map((shard) => ({ name: `slow tests ${shard}/2`, conclusion: "success" }))),
          { name: "check", conclusion: "success" },
        ],
      })
    }
    const path = what!
    if (path.includes("/deployments?"))
      return JSON.stringify(deploys.map((d, i) => ({ id: i, sha: d.sha, created_at: d.at })))
    const statuses = /\/deployments\/(\d+)\/statuses/.exec(path)
    if (statuses !== null)
      return JSON.stringify(deploys[Number(statuses[1])]!.states.map((state) => ({ state })))
    const commit = /\/commits\/(\w+)\/check-runs/.exec(path)
    if (commit !== null)
      return JSON.stringify({ check_runs: deploys.find((d) => d.sha === commit[1])!.checks })
    throw new Error(`unexpected gh ${args.join(" ")}`)
  }
}

/** A deployment of `sha` at `at` that served, its commit's check passing at `checked`. */
const servedAfter = (sha: string, at: string, checked: string): FakeDeploy => ({
  sha,
  at,
  states: ["success"],
  checks: [{ conclusion: "success", completed_at: checked }],
})

/** Three restored runs and three built ones, all within their targets. */
const fastRuns: ReadonlyArray<FakeRun> = [
  { minutes: 10 },
  { minutes: 30 },
  { minutes: 11 },
  { minutes: 38, built: true },
  { minutes: 35, built: true },
  { minutes: 39, built: true },
]

test("slow runs miss both targets, and each deploy that served before its check passed counts against it, superseded ones too", () => {
  const found = report(
    fakeGh(
      [
        { minutes: 21 },
        { minutes: 23 },
        { minutes: 22 },
        { minutes: 100, built: true },
        { minutes: 80, built: true },
        { minutes: 50, built: true },
      ],
      [
        { sha: "c848af61", at: "2026-12-09T21:00:00Z", states: ["failure"], checks: [] },
        servedAfter("02dfccb7", "2026-12-09T12:05:00Z", "2026-12-09T12:52:43Z"),
        {
          ...servedAfter("135be4ba", "2026-12-08T20:30:00Z", "2026-12-08T21:41:43Z"),
          states: ["inactive", "success"],
        },
      ],
    ),
    20,
    "",
  )
  assert.deepEqual(found.restored, { minutes: [23, 22, 21], median: 22 })
  assert.deepEqual(found.built, { minutes: [100, 80, 50], median: 80 })
  assert.equal(found.served, 2)
  assert.deepEqual(found.unchecked, ["02dfccb7", "135be4ba"])
  assert.equal(found.ok, false)
})

test("runs within their targets and deploys after a passing check pass, medians exactly on their targets too", () => {
  const found = report(
    fakeGh(
      [
        { minutes: 10 },
        { minutes: 30 },
        { minutes: 12 },
        { minutes: 36, built: true },
        { minutes: 50, built: true },
        { minutes: 40, built: true },
      ],
      [servedAfter("abc12345", "2026-12-11T12:00:00Z", "2026-12-11T12:00:00Z")],
    ),
    20,
    "",
  )
  assert.equal(found.restored.median, 12)
  assert.equal(found.built.median, 40)
  assert.deepEqual(found.unchecked, [])
  assert.equal(found.ok, true)
})

test("a deploy after a check that failed, or that has not finished, went out unchecked", () => {
  const found = report(
    fakeGh(fastRuns, [
      {
        ...servedAfter("failed00", "2026-12-11T12:00:00Z", "2026-12-11T11:00:00Z"),
        checks: [{ conclusion: "failure", completed_at: "2026-12-11T11:00:00Z" }],
      },
      {
        ...servedAfter("running0", "2026-12-11T12:00:00Z", "2026-12-11T11:00:00Z"),
        checks: [{ conclusion: null, completed_at: null }],
      },
    ]),
    20,
    "",
  )
  assert.deepEqual(found.unchecked, ["failed00", "running0"])
  assert.equal(found.ok, false)
})

test("too few runs of a kind, or no deployment that served, fails rather than passing on nothing", () => {
  const deploy = servedAfter("abc12345", "2026-12-11T12:00:00Z", "2026-12-11T11:58:00Z")
  const twoBuilt = report(fakeGh(fastRuns.slice(0, 5), [deploy]), 20, "")
  assert.equal(twoBuilt.built.minutes.length, 2)
  assert.equal(twoBuilt.ok, false)
  const noDeploy = report(fakeGh(fastRuns, [{ ...deploy, states: ["failure"] }]), 20, "")
  assert.equal(noDeploy.served, 0)
  assert.equal(noDeploy.ok, false)
})

test("a run that skipped every map test checked Markdown alone and stays out of both medians", () => {
  const found = report(
    fakeGh(
      [...fastRuns, { minutes: 2, markdown: true }, { minutes: 1, markdown: true }],
      [servedAfter("abc12345", "2026-12-11T12:00:00Z", "2026-12-11T11:58:00Z")],
    ),
    20,
    "",
  )
  assert.equal(found.markdown, 2)
  assert.deepEqual(found.restored.minutes, [30, 11, 10])
})

test("it asks GitHub for the successful pull request runs of ci.yml, from --since's day, and skips older deployments", () => {
  const calls: Array<ReadonlyArray<string>> = []
  const found = report(
    fakeGh(
      fastRuns,
      [
        { sha: "old00000", at: "2026-12-10T23:59:59Z", states: ["success"], checks: [] },
        servedAfter("new00000", "2026-12-11T00:00:00Z", "2026-12-10T23:59:00Z"),
      ],
      calls,
    ),
    20,
    "2026-12-11",
  )
  const list = calls.find((args) => args[0] === "run" && args[1] === "list")!
  const value = (flag: string): string | undefined => list[list.indexOf(flag) + 1]
  assert.deepEqual(["--workflow", "--event", "--status", "--created"].map(value), [
    "ci.yml",
    "pull_request",
    "success",
    ">=2026-12-11",
  ])
  assert.deepEqual(found.unchecked, [])
  assert.equal(found.ok, true)
})

test("the command line takes --runs and --since, and refuses anything else", () => {
  assert.deepEqual(flags([]), { count: 20, since: "" })
  assert.deepEqual(flags(["--runs", "5", "--since", "2026-12-11"]), {
    count: 5,
    since: "2026-12-11",
  })
  for (const argv of [
    ["--since"],
    ["--since", "2026-13-45"],
    ["--since", "12/11/2026"],
    ["--runs", "0"],
    ["--runs", "x"],
    ["--sice", "2026-12-11"],
    ["extra"],
  ])
    assert.throws(() => flags(argv), `${argv.join(" ")} is refused`)
})

test("a run from before the jobs were renamed is counted as what it was", () => {
  const found = report(
    fakeGh(
      [
        ...fastRuns,
        { minutes: 64, built: true, old: true },
        { minutes: 17, old: true },
        { minutes: 5, markdown: true, old: true },
      ],
      [],
    ),
    20,
    "",
  )
  assert.deepEqual(found.built.minutes, [64, 39, 38, 35])
  assert.deepEqual(found.restored.minutes, [30, 17, 11, 10])
  assert.equal(found.markdown, 1)
})
