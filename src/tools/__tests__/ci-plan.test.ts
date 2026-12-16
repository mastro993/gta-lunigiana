import assert from "node:assert/strict"
import { test } from "node:test"

import { markdownOnly, testedRun } from "../ci-plan.ts"
import type { Gh } from "../raw-lock.ts"

const TREE = "a".repeat(40)

/** One artifact of the pull request's run. */
interface FakeArtifact {
  readonly name: string
  readonly expired?: boolean
}

/** A GitHub CLI for the commit merged as pull request 7 (head `h7`), whose newest successful run is 42. */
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
        { number: 7, merged_at: merged ? "2026-12-11T10:00:00Z" : null, head: { sha: "h7" } },
      ])
    if (args[0] === "run" && args[1] === "list")
      return JSON.stringify(runs.map((databaseId) => ({ databaseId })))
    if (args[0] === "api" && args[1]!.includes("/actions/runs/42/artifacts"))
      return JSON.stringify({
        artifacts: artifacts.map(({ name, expired = false }) => ({ name, expired })),
      })
    throw new Error(`unexpected gh ${args.join(" ")}`)
  }
}

const ALL: ReadonlyArray<FakeArtifact> = [
  { name: `tested-${TREE}` },
  { name: "maps" },
  { name: "raw" },
]

test("a change is Markdown alone when every path it touches is a .md file or under docs/", () => {
  assert.equal(markdownOnly(["docs/map.md", "README.md", ".github/pull_request_template.md"]), true)
  assert.equal(markdownOnly(["docs/screenshots/shot.png"]), true)
  assert.equal(markdownOnly(["README.md", "src/tools/ci-plan.ts"]), false)
  assert.equal(markdownOnly(["package.json"]), false)
  assert.equal(markdownOnly([]), false)
})

test("main reuses the merged pull request's last successful run when it tested this tree and holds the maps and raw inputs", () => {
  const calls: Array<ReadonlyArray<string>> = []
  assert.equal(testedRun(fakeGh({ artifacts: ALL }, calls), "s1", TREE, false), "42")
  const list = calls.find((args) => args[0] === "run" && args[1] === "list")!
  const value = (flag: string): string | undefined => list[list.indexOf(flag) + 1]
  assert.deepEqual(["--workflow", "--event", "--commit", "--status", "--limit"].map(value), [
    "ci.yml",
    "pull_request",
    "h7",
    "success",
    "1",
  ])
})

test("main runs everything when no run of the merged pull request tested this tree", () => {
  const other = [{ name: `tested-${"b".repeat(40)}` }, { name: "maps" }, { name: "raw" }]
  assert.equal(testedRun(fakeGh({ artifacts: other }), "s1", TREE, true), "")
  assert.equal(testedRun(fakeGh({ merged: false, artifacts: ALL }), "s1", TREE, true), "")
  assert.equal(testedRun(fakeGh({ runs: [], artifacts: ALL }), "s1", TREE, true), "")
  const expired = [{ name: `tested-${TREE}`, expired: true }, { name: "maps" }, { name: "raw" }]
  assert.equal(testedRun(fakeGh({ artifacts: expired }), "s1", TREE, true), "")
})

test("a tested run without the maps serves only when the cache holds them, as after a Markdown-only pull request", () => {
  const tested = [{ name: `tested-${TREE}` }]
  assert.equal(testedRun(fakeGh({ artifacts: tested }), "s1", TREE, true), "42")
  assert.equal(testedRun(fakeGh({ artifacts: tested }), "s1", TREE, false), "")
  const expiredMaps = [{ name: `tested-${TREE}` }, { name: "maps", expired: true }, { name: "raw" }]
  assert.equal(testedRun(fakeGh({ artifacts: expiredMaps }), "s1", TREE, false), "")
})
