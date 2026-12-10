import assert from "node:assert/strict"
import { test } from "node:test"

import { report } from "../ci-times.ts"
import type { Gh } from "../raw-lock.ts"

/** A pull request run of `minutes` that built the maps when `built`. */
interface FakeRun {
  readonly minutes: number
  readonly built: boolean
}

/** A deployment of `sha` at `at`, its statuses newest first, and when its commit's check passed (or null). */
interface FakeDeploy {
  readonly sha: string
  readonly at: string
  readonly states: ReadonlyArray<string>
  readonly checked: string | null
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
      return JSON.stringify({
        jobs: [
          { name: "check", conclusion: "success" },
          { name: "reproducible", conclusion: run.built ? "success" : "skipped" },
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
    if (commit !== null) {
      const deploy = deploys.find((d) => d.sha === commit[1])!
      return JSON.stringify({
        check_runs:
          deploy.checked === null ? [] : [{ conclusion: "success", completed_at: deploy.checked }],
      })
    }
    throw new Error(`unexpected gh ${args.join(" ")}`)
  }
}

test("today's CI misses both targets, and each deploy that served before its check passed counts against it, superseded ones too", () => {
  const found = report(
    fakeGh(
      [
        { minutes: 21, built: false },
        { minutes: 23, built: false },
        { minutes: 22, built: false },
        { minutes: 100, built: true },
        { minutes: 80, built: true },
      ],
      [
        { sha: "c848af61", at: "2026-12-09T21:00:00Z", states: ["failure"], checked: null },
        {
          sha: "02dfccb7",
          at: "2026-12-09T12:05:00Z",
          states: ["success"],
          checked: "2026-12-09T12:52:43Z",
        },
        {
          sha: "135be4ba",
          at: "2026-12-08T20:30:00Z",
          states: ["inactive", "success"],
          checked: "2026-12-08T21:41:43Z",
        },
      ],
    ),
    20,
    "",
  )
  assert.deepEqual(found.restored, { minutes: [23, 22, 21], median: 22 })
  assert.deepEqual(found.built, { minutes: [100, 80], median: 90 })
  assert.deepEqual(found.unchecked, ["02dfccb7", "135be4ba"])
  assert.equal(found.ok, false)
})

test("runs within their targets and deploys after a passing check pass", () => {
  const found = report(
    fakeGh(
      [
        { minutes: 10, built: false },
        { minutes: 30, built: false },
        { minutes: 11, built: false },
        { minutes: 38, built: true },
      ],
      [
        {
          sha: "abc12345",
          at: "2026-12-11T12:00:00Z",
          states: ["success"],
          checked: "2026-12-11T11:58:00Z",
        },
      ],
    ),
    20,
    "",
  )
  assert.equal(found.restored.median, 11)
  assert.equal(found.built.median, 38)
  assert.deepEqual(found.unchecked, [])
  assert.equal(found.ok, true)
})

test("no run of a kind fails rather than passing on nothing", () => {
  const found = report(fakeGh([{ minutes: 5, built: false }], []), 20, "")
  assert.ok(Number.isNaN(found.built.median))
  assert.equal(found.ok, false)
})

test("--since asks GitHub only for runs created from that day, and skips older deployments", () => {
  const calls: Array<ReadonlyArray<string>> = []
  const found = report(
    fakeGh(
      [
        { minutes: 9, built: false },
        { minutes: 30, built: true },
      ],
      [
        { sha: "old00000", at: "2026-12-09T12:05:00Z", states: ["success"], checked: null },
        {
          sha: "new00000",
          at: "2026-12-12T09:00:00Z",
          states: ["success"],
          checked: "2026-12-12T08:59:00Z",
        },
      ],
      calls,
    ),
    20,
    "2026-12-11",
  )
  const list = calls.find((args) => args[0] === "run" && args[1] === "list")!
  assert.equal(list[list.indexOf("--created") + 1], ">=2026-12-11")
  assert.deepEqual(found.unchecked, [])
  assert.equal(found.ok, true)
})
