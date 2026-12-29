import assert from "node:assert/strict"
import { test } from "node:test"

import { markdownOnly, planMaps, testedRun } from "../ci-plan.ts"
import type { Gh } from "../raw-lock.ts"

const TREE = "a".repeat(40)

/** One artifact of the pull request's run. */
interface FakeArtifact {
  readonly name: string
  readonly expired?: boolean
}

/** A GitHub CLI for the commit merged as pull request 7 (head `h7`), whose run 42 holds `artifacts` and any other run none. */
const fakeGh = (
  options: {
    readonly merged?: boolean
    readonly runs?: ReadonlyArray<number>
    readonly artifacts?: ReadonlyArray<FakeArtifact>
  },
  calls: Array<ReadonlyArray<string>> = [],
): Gh => {
  const { merged = true, runs = [42], artifacts = [] } = options
  return (args) => {
    calls.push(args)
    if (args[0] === "api" && args[1]!.endsWith("/pulls"))
      return JSON.stringify([
        {
          number: 7,
          merged_at: merged ? "2026-12-11T10:00:00Z" : null,
          head: { sha: "h7" },
        },
      ])
    if (args[0] === "run" && args[1] === "list")
      return JSON.stringify(runs.map((databaseId) => ({ databaseId })))
    if (args[0] === "api" && args[1]!.includes("/actions/runs/"))
      return JSON.stringify({
        artifacts: args[1]!.includes("/runs/42/")
          ? artifacts.map(({ name, expired = false }) => ({ name, expired }))
          : [],
      })
    throw new Error(`unexpected gh ${args.join(" ")}`)
  }
}

const TESTED: ReadonlyArray<FakeArtifact> = [{ name: `tested-${TREE}` }]

test("a change is Markdown alone when every path it touches is a .md file or under docs/", () => {
  assert.equal(markdownOnly(["docs/map.md", "README.md", ".github/pull_request_template.md"]), true)
  assert.equal(markdownOnly(["docs/screenshots/shot.png"]), true)
  assert.equal(markdownOnly(["README.md", "src/tools/ci-plan.ts"]), false)
  assert.equal(markdownOnly(["package.json"]), false)
  assert.equal(markdownOnly([]), false)
})

test("main reuses the merged pull request's newest run that tested this tree", () => {
  const calls: Array<ReadonlyArray<string>> = []
  assert.equal(testedRun(fakeGh({ artifacts: TESTED }, calls), "s1", TREE), "42")
  // a newer run of the same commit whose check has not passed
  assert.equal(testedRun(fakeGh({ runs: [43, 42], artifacts: TESTED }), "s1", TREE), "42")
  const list = calls.find((args) => args[0] === "run" && args[1] === "list")!
  const value = (flag: string): string | undefined => list[list.indexOf(flag) + 1]
  assert.deepEqual(["--workflow", "--event", "--commit"].map(value), [
    "ci.yml",
    "pull_request",
    "h7",
  ])
})

test("main runs everything when no run of the merged pull request tested this tree", () => {
  const other = [{ name: `tested-${"b".repeat(40)}` }]
  assert.equal(testedRun(fakeGh({ artifacts: other }), "s1", TREE), undefined)
  assert.equal(testedRun(fakeGh({ merged: false, artifacts: TESTED }), "s1", TREE), undefined)
  assert.equal(testedRun(fakeGh({ runs: [], artifacts: TESTED }), "s1", TREE), undefined)
  const expired = [{ name: `tested-${TREE}`, expired: true }]
  assert.equal(testedRun(fakeGh({ artifacts: expired }), "s1", TREE), undefined)
})

/** A GitHub CLI whose repository, 1, holds `artifacts`: name → the runs that hold it, the newest first, each with its branch's repository. */
const holding =
  (
    artifacts: Record<
      string,
      ReadonlyArray<{ readonly run: number; readonly from?: number; readonly expired?: boolean }>
    >,
  ): Gh =>
  (args) => {
    const name = /artifacts\?name=([^&]+)&/.exec(args[1]!)![1]!
    return JSON.stringify({
      artifacts: (artifacts[name] ?? []).map(({ run, from = 1, expired = false }) => ({
        expired,
        workflow_run: { id: run, repository_id: 1, head_repository_id: from },
      })),
    })
  }

const KEYS = { cesena: { cut: "c1", map: "m1" }, "lunigiana-l": { cut: "c2", map: "m2" } }

test("each map comes from the newest run of this repository that holds it, or its cut does", () => {
  const gh = holding({
    "map-cesena-m1": [{ run: 9, expired: true }, { run: 8 }, { run: 7 }],
    "cut-lunigiana-l-c2": [{ run: 6 }],
  })
  assert.deepEqual(planMaps(gh, KEYS), [
    {
      region: "cesena",
      file: "cesena",
      home: "src/sim/map",
      map: "map-cesena-m1",
      mapRun: "8",
      cut: "cut-cesena-c1",
      cutKey: "c1",
      cutRun: "",
    },
    {
      region: "lunigiana-l",
      file: "lunigiana-l",
      home: "test-maps",
      map: "map-lunigiana-l-m2",
      mapRun: "",
      cut: "cut-lunigiana-l-c2",
      cutKey: "c2",
      cutRun: "6",
    },
  ])
})

test("a fork's artifacts serve no run but main's, from the one that tested what it merged", () => {
  const gh = holding({ "map-cesena-m1": [{ run: 5, from: 70 }, { run: 4, from: 70 }, { run: 3 }] })
  assert.equal(planMaps(gh, KEYS)[0]!.mapRun, "3")
  assert.equal(planMaps(gh, KEYS, "4")[0]!.mapRun, "4")
  assert.equal(planMaps(gh, KEYS, "2")[0]!.mapRun, "3")
})
