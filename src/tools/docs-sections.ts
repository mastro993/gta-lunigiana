// The tracked markdown as sections: what docs-find.ts searches and the docs' tests check.

import { execFileSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import { join, posix } from "node:path"

/** The repository's root. */
export const ROOT = join(import.meta.dirname, "../..")

/** The docs that hold one table row per topic file in the folder of their name. */
export const HUBS = ["architecture", "audio", "gameplay", "map", "water", "weather"].map(
  (area) => `docs/${area}.md`,
)

/** A heading of a markdown file: its line (from 1), its level and its text without backticks. */
export interface Heading {
  readonly line: number
  readonly level: number
  readonly text: string
}

/** A heading with the text under it, up to the next heading of any level. */
export interface Section {
  readonly file: string
  /** The headings above it and its own, outermost first. */
  readonly path: ReadonlyArray<string>
  /** Its first and last lines, from 1. */
  readonly start: number
  readonly end: number
  readonly lines: ReadonlyArray<string>
}

/** The repository's files on disk that git tracks or would add, `/`-separated from its root. */
export const repoFiles = (root = ROOT): Array<string> => [
  ...new Set(
    execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
      cwd: root,
      encoding: "utf8",
    })
      .split("\0")
      .filter((file) => file !== "" && existsSync(join(root, file))),
  ),
]

/** A repository file's text. */
export const readRepo = (file: string, root = ROOT): string =>
  readFileSync(join(root, file), "utf8")

/**
 * A markdown file's lines, those of fenced code blocks null. A fence closes only on a run of its
 * own marker (backticks or tildes) at least as long, so a ``` line inside a ~~~ block stays code.
 */
export const unfenced = (text: string): Array<string | null> => {
  let open: string | null = null
  return text.split("\n").map((line) => {
    const fence = /^\s*(`{3,}|~{3,})/u.exec(line)?.[1]
    if (open === null) {
      if (fence === undefined) return line
      open = fence
    } else if (fence !== undefined && fence[0] === open[0] && fence.length >= open.length)
      open = null
    return null
  })
}

/** A markdown file's headings, in order. */
export const headingsOf = (text: string): Array<Heading> =>
  unfenced(text).flatMap((line, i) => {
    const match = line === null ? null : /^(#{1,6})\s+(.*?)(\s+#+)?\s*$/u.exec(line)
    return match?.[1] === undefined || match[2] === undefined
      ? []
      : [{ line: i + 1, level: match[1].length, text: match[2] }]
  })

/** A markdown file's sections, in order; one that holds no text of its own is left out. */
export const sectionsOf = (file: string, text: string): Array<Section> => {
  const lines = text.split("\n")
  const headings = headingsOf(text)
  const above: Array<Heading> = []
  return headings.flatMap((heading, i) => {
    while ((above.at(-1)?.level ?? 0) >= heading.level) above.pop()
    above.push(heading)
    let end = (headings[i + 1]?.line ?? lines.length + 1) - 1
    while (end > heading.line && lines[end - 1]?.trim() === "") end--
    if (end === heading.line) return []
    return [
      {
        file,
        path: above.map((h) => h.text.replaceAll("`", "")),
        start: heading.line,
        end,
        lines: lines.slice(heading.line - 1, end),
      },
    ]
  })
}

/** The topic files a hub's tables link, each with what its row says it is for. */
export const topicsOf = (hub: string, text: string): Map<string, string> =>
  new Map(
    [...text.matchAll(/^\| \[[^\]]+\]\(([^)#]+)\) \| (.+) \|$/gmu)].map(([, target, use]) => [
      posix.join(posix.dirname(hub), target ?? ""),
      use ?? "",
    ]),
  )

/** How many words a text holds, split on white space. */
export const wordsIn = (text: string): number => text.split(/\s+/u).filter(Boolean).length
