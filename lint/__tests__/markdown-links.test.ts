import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { dirname, join, normalize } from "node:path"
import { test } from "node:test"

/**
 * Every relative link in the tracked markdown, and every `#anchor` it names, resolves on GitHub.
 * A renamed or deleted heading once broke 23 links (#136) and 30 more (#149) unseen.
 */

const root = join(import.meta.dirname, "..", "..")

/** GitHub's anchor for a heading's text (github-slugger): lower case, punctuation gone, spaces to hyphens. */
const slug = (heading: string): string =>
  heading
    .replaceAll(/!?\[([^\]]*)\]\([^)]*\)/gu, "$1")
    .replaceAll(/<[^>]+>/gu, "")
    .replaceAll(/[*`]/gu, "")
    .trim()
    .toLowerCase()
    .replaceAll(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, "")
    .replaceAll(" ", "-")

/**
 * A markdown file's lines outside fenced code blocks. A fence closes only on a run of its own
 * marker (backticks or tildes) at least as long, so a ``` line inside a ~~~ block stays code.
 */
const unfenced = (text: string): string[] => {
  let open: string | null = null
  const lines: string[] = []
  for (const line of text.split("\n")) {
    const fence = /^\s*(`{3,}|~{3,})/u.exec(line)?.[1]
    if (open == null && fence != null) open = fence
    else if (open != null && fence != null && fence[0] === open[0] && fence.length >= open.length)
      open = null
    else if (open == null) lines.push(line)
  }
  return lines
}

/** A markdown file's lines outside fenced code blocks, with inline code spans blanked. */
const proseLines = (text: string): string[] =>
  unfenced(text).map((line) => line.replaceAll(/`[^`]*`/gu, (code) => " ".repeat(code.length)))

/** The anchors a markdown file offers: its headings' slugs, numbered on repeats as GitHub does. */
const anchorsOf = (text: string): Set<string> => {
  const anchors = new Set<string>()
  const seen = new Map<string, number>()
  for (const line of unfenced(text)) {
    const heading = /^#{1,6}\s+(.*?)(\s+#+)?\s*$/u.exec(line)
    if (heading?.[1] == null) continue
    const base = slug(heading[1])
    const repeats = seen.get(base) ?? 0
    seen.set(base, repeats + 1)
    anchors.add(repeats === 0 ? base : `${base}-${repeats}`)
  }
  return anchors
}

/** The link targets in a markdown file: inline links and images, and reference definitions. */
const targetsOf = (text: string): string[] =>
  proseLines(text).flatMap((line) => [
    ...[...line.matchAll(/\]\(<?([^)\s>]+)>?(?:\s+"[^"]*")?\)/gu)].map((m) => m[1] ?? ""),
    ...[...line.matchAll(/^\s*\[[^\]]+\]:\s+<?(\S+?)>?(?:\s|$)/gu)].map((m) => m[1] ?? ""),
  ])

/** A link's percent-encoded part decoded, or null where an escape is malformed. */
const decoded = (part: string): string | null => {
  try {
    return decodeURIComponent(part)
  } catch {
    return null
  }
}

/** The tracked files and every folder that holds one, as repo paths. */
const pathsOf = (files: readonly string[]): Set<string> =>
  new Set(files.flatMap((f) => f.split("/").map((_, i, parts) => parts.slice(0, i + 1).join("/"))))

/**
 * What is wrong with a link from `from` (a repo path) to `target`, or null when it resolves:
 * `paths` holds the tracked files and their folders, and `anchors` gives a markdown file's anchors.
 */
const brokenLink = (
  from: string,
  target: string,
  paths: ReadonlySet<string>,
  anchors: (path: string) => ReadonlySet<string>,
): string | null => {
  if (/^[a-z][a-z\d+.-]*:|^\/\//iu.test(target)) return null
  const [path = "", anchor] = target.split("#", 2)
  const pathText = decoded(path)
  const anchorText = anchor == null ? null : decoded(anchor)
  if (pathText == null || (anchor != null && anchorText == null)) return "has a malformed % escape"
  const file =
    path === ""
      ? from
      : normalize(pathText.startsWith("/") ? pathText.slice(1) : join(dirname(from), pathText))
  if (!paths.has(file.replace(/\/$/u, ""))) return `${file} is not a tracked file or folder`
  if (anchorText == null || !file.endsWith(".md")) return null
  return anchors(file).has(anchorText) ? null : `${file} has no heading #${anchor}`
}

test("a heading's anchor follows GitHub's slug rules", () => {
  assert.equal(slug("1. Sources (`osm.ts`, `ctr.ts`)"), "1-sources-osmts-ctrts")
  assert.equal(slug("Known data limitations"), "known-data-limitations")
  assert.equal(slug("Rivers' flow — and [depth](water.md)"), "rivers-flow--and-depth")
  assert.equal(slug("`road_levels.ts` and Àulla"), "road_levelsts-and-àulla")
})

test("a repeated heading's anchor is numbered, and code blocks hold no headings", () => {
  const text = "# Map\n## Tile\n```\n## Not a heading\n```\n## Tile\n"
  assert.deepEqual([...anchorsOf(text)], ["map", "tile", "tile-1"])
})

test("a fence closes only on its own marker", () => {
  const text = "# Map\n~~~\n```\n## Code\n~~~\n## Tile\n````\n```\n## Code\n````\n## Seam\n"
  assert.deepEqual([...anchorsOf(text)], ["map", "tile", "seam"])
})

test("links are found outside code, and a missing file or heading is reported", () => {
  const paths = pathsOf(["docs/map.md", "docs/water.md", "src/main.ts", "docs/adr/0001-x.md"])
  const anchors = (path: string): Set<string> =>
    anchorsOf(path === "docs/water.md" ? "# Water\n## Depth\n" : "# Map\n")
  const text =
    "See [depth](water.md#depth), `[no](code.md)`, [x](https://example.com).\n```\n[no](gone.md)\n```\n[ref]: ../src/main.ts\n"
  assert.deepEqual(targetsOf(text), ["water.md#depth", "https://example.com", "../src/main.ts"])
  const check = (target: string): string | null => brokenLink("docs/map.md", target, paths, anchors)
  assert.equal(check("water.md#depth"), null)
  assert.equal(check("#map"), null)
  assert.equal(check("adr/"), null)
  assert.equal(check("../src/main.ts"), null)
  assert.equal(check("https://example.com/#gone"), null)
  assert.equal(check("water.md#width"), "docs/water.md has no heading #width")
  assert.equal(check("gone.md"), "docs/gone.md is not a tracked file or folder")
  assert.equal(check("water.md#de%zzpth"), "has a malformed % escape")
  assert.equal(check("wa%ter.md"), "has a malformed % escape")
})

test("every relative link and anchor in the tracked markdown resolves", () => {
  const listed = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8" })
  const files = listed.split("\0").filter((f) => f !== "")
  const paths = pathsOf(files)
  const read = (path: string): string => readFileSync(join(root, path), "utf8")
  const cache = new Map<string, Set<string>>()
  const anchors = (path: string): Set<string> => {
    const found = cache.get(path) ?? anchorsOf(read(path))
    cache.set(path, found)
    return found
  }
  const broken = files
    .filter((f) => f.endsWith(".md"))
    .flatMap((from) =>
      targetsOf(read(from)).flatMap((target) => {
        const problem = brokenLink(from, target, paths, anchors)
        return problem == null ? [] : [`${from}: (${target}) ${problem}`]
      }),
    )
  assert.deepEqual(broken, [])
})
