import assert from "node:assert/strict"
import { readFileSync, writeFileSync } from "node:fs"
import { basename, join } from "node:path"
import { test } from "node:test"

import { digestOf } from "../file-digest.ts"
import { mirrorRaw, planMirror } from "../mirror-raw.ts"
import { MAX_ASSETS, NOTES } from "../pin-raw.ts"
import { type Held, type Lock, type Release, REPO } from "../raw-lock.ts"
import { fetched, quiet } from "./pin-fakes.ts"

const FORK = "contributor/gta-lunigiana"

/** The pin of `text` as `asset`, to `FORK` unless `from` says otherwise (`null`: to `REPO`). */
const pinOf = (text: string, asset: string, from: string | null = FORK) => ({
  ...digestOf(Buffer.from(text)),
  asset,
  ...(from === null ? {} : { from }),
  source: "s",
})
const heldOf = (text: string, uploaded = true): Held => ({
  ...digestOf(Buffer.from(text)),
  uploaded,
})
const releaseOf = (assets: Record<string, Held>): Release => ({
  draft: false,
  assets: new Map(Object.entries(assets)),
})

/**
 * A fake GitHub CLI: `REPO`'s releases (`ours`) and the forks' (`theirs`, by repository), each
 * asset name to its text by tag; `cut` names `REPO`'s assets (`tag/name`) whose upload was cut
 * short and `drafts` its draft releases. Every call that changes `REPO` changes them, so a second
 * run sees it.
 */
const fakeGh = (
  ours: Record<string, Record<string, string>>,
  theirs: Record<string, Record<string, Record<string, string>>>,
  cut = new Set<string>(),
  drafts = new Set<string>(),
) => {
  const calls: Array<{ verb: string; tag: string; flags: Array<string> }> = []
  const run = (args: ReadonlyArray<string>): string => {
    const [, verb, tag] = args,
      repo = args[args.indexOf("--repo") + 1]!
    if (verb !== "download") assert.equal(repo, REPO)
    if (verb === "list") return Object.keys(ours).join("\n")
    if (verb === "view")
      return Object.entries(ours[tag!]!)
        .map(([name, text]) => {
          const { sha256, bytes } = digestOf(Buffer.from(text)),
            state = cut.has(`${tag}/${name}`) ? "starter" : "uploaded"
          return `${name} ${bytes} sha256:${sha256} ${state}\n`
        })
        .reduce((out, line) => out + line, `${drafts.has(tag!)}\n`)
    if (verb === "download") {
      const dir = args[args.indexOf("--dir") + 1]!
      args.forEach((arg, i) => {
        const text = theirs[repo]?.[tag!]?.[args[i + 1]!]
        if (arg === "--pattern" && text !== undefined) writeFileSync(join(dir, args[i + 1]!), text)
      })
      return ""
    }
    calls.push({ verb: verb!, tag: tag!, flags: [] })
    if (verb === "delete-asset") {
      delete ours[tag!]![args[3]!]
      cut.delete(`${tag}/${args[3]}`)
      return ""
    }
    if (verb === "edit") {
      drafts.delete(tag!)
      return ""
    }
    assert.ok(verb === "create" || verb === "upload")
    const flag = args.indexOf("--title")
    ours[tag!] ??= {}
    for (const file of args.slice(3, flag === -1 ? -2 : flag)) {
      assert.equal(ours[tag!]![basename(file)], undefined, "an asset is never replaced")
      ours[tag!]![basename(file)] = readFileSync(file, "utf8")
    }
    calls.at(-1)!.flags = flag === -1 ? [] : args.slice(flag, -2)
    return ""
  }
  return { run, calls }
}

test("planMirror copies the fork pins this repository lacks or cut short, and refuses a clash and a full release", () => {
  const lock: Lock = {
    "ours.bin": pinOf("ours", "raw-20261030/ours.bin", null),
    "here.bin": pinOf("here", "raw-20261030/here.bin"),
    "new.bin": pinOf("new", "raw-20261208/new.bin"),
    "other.bin": pinOf("other", "raw-20261208/other.bin", "someone/gta-lunigiana"),
    "clash.bin": pinOf("theirs", "raw-20261030/clash.bin"),
    "half.bin": pinOf("half", "raw-20261030/half.bin"),
    "full.bin": pinOf("full", "raw-20261031/full.bin"),
    "unpinned.bin": fetched("unpinned"),
  }
  const releases = new Map([
    [
      "raw-20261030",
      releaseOf({
        "here.bin": heldOf("here"),
        "clash.bin": heldOf("ours"),
        "half.bin": heldOf("half", false),
      }),
    ],
    [
      "raw-20261031",
      releaseOf(
        Object.fromEntries(
          Array.from({ length: MAX_ASSETS }, (_, i) => [`${i}.bin`, heldOf(`${i}`)]),
        ),
      ),
    ],
  ])
  const { copy, problems } = planMirror(lock, releases)
  assert.deepEqual(
    copy.map(({ from, tag, names, stale }) => [from, tag, [...names.keys()], [...stale]]),
    [
      [FORK, "raw-20261208", ["new.bin"], []],
      ["someone/gta-lunigiana", "raw-20261208", ["other.bin"], []],
      [FORK, "raw-20261030", ["half.bin"], ["half.bin"]],
    ],
  )
  assert.equal(problems.length, 2)
  assert.match(problems[0]!, /^clash\.bin: .*'s raw-20261030\/clash\.bin holds other bytes/)
  assert.match(problems[1]!, /^raw-20261031: .* has 1000 assets, and 1 more would pass/)
})

test("mirrorRaw makes a fork's new tag a prerelease, adds to a tag this repository has, and copies nothing the second time", () => {
  const lock: Lock = {
    "old.bin": pinOf("old", "raw-20261030/old.bin", null),
    "cesena/dtm.tif": pinOf("dtm", "raw-20261208/cesena.dtm.tif"),
    "late.bin": pinOf("late", "raw-20261030/late.bin"),
  }
  const ours = { "raw-20261030": { "old.bin": "old" } }
  const gh = fakeGh(ours, {
    [FORK]: { "raw-20261208": { "cesena.dtm.tif": "dtm" }, "raw-20261030": { "late.bin": "late" } },
  })
  mirrorRaw(lock, gh.run, quiet)
  assert.deepEqual(ours, {
    "raw-20261030": { "old.bin": "old", "late.bin": "late" },
    "raw-20261208": { "cesena.dtm.tif": "dtm" },
  })
  assert.deepEqual(gh.calls, [
    {
      verb: "create",
      tag: "raw-20261208",
      flags: ["--title", "raw-20261208", "--notes", NOTES, "--prerelease", "--latest=false"],
    },
    { verb: "upload", tag: "raw-20261030", flags: [] },
  ])
  mirrorRaw(lock, gh.run, quiet)
  assert.equal(gh.calls.length, 2)
})

test("mirrorRaw remakes an upload cut short and publishes the draft it left", () => {
  const lock: Lock = {
    "a.bin": pinOf("a", "raw-20261208/a.bin"),
    "b.bin": pinOf("b", "raw-20261208/b.bin"),
  }
  const ours = { "raw-20261208": { "a.bin": "a", "b.bin": "half of b" } }
  const drafts = new Set(["raw-20261208"])
  const gh = fakeGh(
    ours,
    { [FORK]: { "raw-20261208": { "a.bin": "a", "b.bin": "b" } } },
    new Set(["raw-20261208/b.bin"]),
    drafts,
  )
  mirrorRaw(lock, gh.run, quiet)
  // A draft's assets are not downloadable yet, so both are made again, then it is published.
  assert.deepEqual(
    gh.calls.map(({ verb }) => verb),
    ["delete-asset", "delete-asset", "upload", "edit"],
  )
  assert.deepEqual(ours, { "raw-20261208": { "a.bin": "a", "b.bin": "b" } })
  assert.deepEqual(drafts, new Set())
})

test("mirrorRaw copies every fork release whose downloads match, then fails naming the others", () => {
  const ours = {}
  const gh = fakeGh(ours, {
    [FORK]: {
      "raw-20261208": { "good.bin": "good" },
      "raw-20261209": { "bad.bin": "other bytes" },
    },
  })
  const lock: Lock = {
    "good.bin": pinOf("good", "raw-20261208/good.bin"),
    "bad.bin": pinOf("bad", "raw-20261209/bad.bin"),
    "lost.bin": pinOf("lost", "raw-20261209/lost.bin"),
  }
  assert.throws(
    () => mirrorRaw(lock, gh.run, quiet),
    /\nraw-20261209\/bad\.bin: .* is 11 bytes .*\nraw-20261209\/lost\.bin: not in contributor\/gta-lunigiana's release raw-20261209\ncontributor\/gta-lunigiana's raw-20261209: not copied$/,
  )
  assert.deepEqual(ours, { "raw-20261208": { "good.bin": "good" } })
})
