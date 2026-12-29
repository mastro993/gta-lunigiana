// Finds the sections of the docs that answer a question, with their lines, so a reader opens those
// lines and not whole files. Run:
//   node src/tools/docs-find.ts <words…>        the sections that match the words best
//   node src/tools/docs-find.ts <source path>   the sections that name the file (a part of its path will do)
//   node src/tools/docs-find.ts --changed [ref] for each file changed since ref (origin/main), the sections that name it
// `--all` prints every match, not the first 8 (5 a file with --changed).

import { execFileSync } from "node:child_process"
import { basename } from "node:path"
import { parseArgs } from "node:util"

import {
  HUBS,
  readRepo,
  repoFiles,
  ROOT,
  type Section,
  sectionsOf,
  topicsOf,
  wordsIn,
} from "./docs-sections.ts"

/** A section that matches, how well, and the line of it to show. */
interface Match {
  readonly section: Section
  readonly score: number
  readonly line: number
}

/** The docs that describe tests, measurements or past decisions, and the root files, rank under those that say how the game works. */
const SECONDARY =
  /\/(?:checks|tests|render-gpu|tuning-tests|start-up-budgets)[^/]*$|docs\/(?:specs|adr)\/|^[^/]+$/u

const escaped = (text: string): string => text.replaceAll(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`)

/** Words that say nothing of what is asked. */
const STOP = new Set(
  "a an and are as at by do does for from how in is it its of on or the to what when where which who why with".split(
    " ",
  ),
)

/** A section shorter than this many words only opens the ones under it, so a word search leaves it out. */
const STUB = 20

/**
 * What a query's word matches: any word it starts, once a plural's or a verb's ending is off (swimming: swim).
 * `ing` and `ed` come off only what is still a word without them, three letters with a vowel (not swing or speed).
 */
const pattern = (word: string): RegExp => {
  const stem =
    word.length > 4
      ? word
          .replace(/([bdgmnprt])\1(?:ing|ed)$/u, "$1")
          .replace(
            /(?:(?<=[aeiouy].*)(?<=.{3})(?:ing|(?<!e)ed)|ies|(?<!e)es|(?<!s)s|y|(?<!e)e)$/u,
            "",
          )
      : word
  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped(stem)}`, "giu")
}

const count = (text: string, regex: RegExp): number => [...text.matchAll(regex)].length

/** The line of `section` where the most of `regexes` match, the first of equals. */
const bestLine = (section: Section, regexes: ReadonlyArray<RegExp>): number => {
  const scores = section.lines.map((text) => regexes.filter((r) => count(text, r) > 0).length)
  const best = Math.max(...scores.slice(1))
  const first = section.lines.findIndex((text, i) => i > 0 && text !== "")
  return section.start + (best > 0 ? scores.indexOf(best, 1) : first)
}

/**
 * The sections that hold a word of `query`, best first: a rare word counts more than a common one,
 * two that stand side by side as in the query count again, and one in the headings, or in what the hub says the file is for (`uses`), more than in the text.
 */
export const findWords = (
  sections: ReadonlyArray<Section>,
  query: string,
  uses: ReadonlyMap<string, string> = new Map(),
): Array<Match> => {
  const words = query.split(/[^\p{L}\p{N}_$-]+/u).filter((w) => w !== "")
  const kept = words.filter((w) => !STOP.has(w.toLowerCase()))
  const single = (kept.length > 0 ? kept : words).map(pattern)
  const regexes = [
    ...single,
    ...single
      .slice(1)
      .map((next, i) => new RegExp(`${single[i]!.source}[\\p{L}\\p{N}]*\\s+${next.source}`, "giu")),
  ]
  const texts = sections.map((s) => s.lines.slice(1).join("\n"))
  const mean = texts.reduce((sum, text) => sum + text.length, 0) / Math.max(1, texts.length)
  const scores = sections.map(() => 0)
  for (const regex of regexes) {
    const counts = texts.map((text) => count(text, regex))
    const heads = sections.map(
      (s) =>
        2 * Math.min(1, count(s.path.at(-1) ?? "", regex)) +
        Math.min(1, count(`${s.path.slice(0, -1).join(" ")} ${uses.get(s.file) ?? ""}`, regex)),
    )
    const held = sections.filter((_, i) => counts[i]! + heads[i]! > 0).length
    const rarity = Math.log(1 + sections.length / Math.max(1, held))
    sections.forEach((_, i) => {
      const n = counts[i]!
      scores[i]! += rarity * (n / (n + 0.5 + texts[i]!.length / mean) + heads[i]!)
    })
  }
  return sections
    .map((section, i) => ({
      section,
      score: scores[i]! * (SECONDARY.test(section.file) ? 0.6 : 1),
      line: bestLine(section, regexes),
    }))
    .filter(({ score, section }) => score > 0 && wordsIn(section.lines.slice(1).join(" ")) >= STUB)
    .sort((a, b) => b.score - a.score)
}

/** The sections that name the source file `path`, those that give its folder first. */
export const findFile = (sections: ReadonlyArray<Section>, path: string): Array<Match> => {
  const parts = path.split("/")
  const names = parts.map((_, i) => parts.slice(i).join("/"))
  return sections
    .flatMap((section) => {
      const text = section.lines.join("\n")
      const at = names.findIndex((name) =>
        new RegExp(`(?<![\\w./-])${escaped(name)}(?![\\w-])`, "u").test(text),
      )
      if (at === -1) return []
      const line = section.lines.findIndex((l) => l.includes(names[at]!))
      const depth = names.length - at
      return [
        {
          section,
          score: (depth === 1 ? 1 : 2) * (SECONDARY.test(section.file) ? 0.6 : 1),
          line: section.start + line,
        },
      ]
    })
    .sort((a, b) => b.score - a.score)
}

/** The source files `query` names: its path, or every file whose path ends in it. */
export const namedFiles = (files: ReadonlyArray<string>, query: string): Array<string> => {
  if (!/^[\w./-]+\.\w+$/u.test(query)) return []
  const path = query.replace(/^\.\//u, "")
  const sources = files.filter((f) => !f.endsWith(".md"))
  return sources.includes(path) ? [path] : sources.filter((f) => f.endsWith(`/${path}`))
}

/** The lines of the paragraph or top-level list item of `section` that holds `line`. */
export const blockAt = (section: Section, line: number): readonly [number, number] => {
  const { lines, start } = section
  const opens = (i: number): boolean =>
    /^(?:[-*] |\d+\. |#)/u.test(lines[i]!) ||
    (lines[i] !== "" && lines[i - 1] === "" && !/^\s/u.test(lines[i]!))
  let from = line - start
  while (from > 0 && !opens(from)) from--
  let to = line - start + 1
  while (to < lines.length && !opens(to)) to++
  while (lines[to - 1] === "") to--
  return [start + from, start + to - 1]
}

/** A section this long prints the lines of the block that matches, to read alone. */
const LONG = 400

const print = (matches: ReadonlyArray<Match>, most: number): void => {
  for (const { section, line } of matches.slice(0, most)) {
    const text = section.lines[line - section.start]!.trim()
    const words = wordsIn(section.lines.join(" "))
    const [from, to] = blockAt(section, line)
    const where = words > LONG && to > from ? `${from}-${to}` : String(line)
    console.log(
      `${section.file}:${section.start}-${section.end} (${words} words) ${section.path.join(" › ")}\n    ${where}: ${text.length > 150 ? `${text.slice(0, 150)}…` : text}`,
    )
  }
  if (matches.length > most) console.log(`${matches.length - most} more: --all`)
}

const git = (...args: ReadonlyArray<string>): Array<string> =>
  execFileSync("git", args, { cwd: ROOT, encoding: "utf8" })
    .split("\n")
    .filter((line) => line !== "")

if (import.meta.main) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { all: { type: "boolean" }, changed: { type: "boolean" } },
  })
  const files = repoFiles().filter((file) => !file.startsWith(".agents/"))
  const sections = files
    .filter((file) => file.endsWith(".md"))
    .flatMap((file) => sectionsOf(file, readRepo(file)))
    .filter((section) => !(HUBS.includes(section.file) && section.path.includes("Topics")))
  if (values.changed === true) {
    const base = git("merge-base", positionals[0] ?? "origin/main", "HEAD")[0]!
    const changed = [
      ...git("diff", "--name-only", "--no-renames", base),
      ...git("ls-files", "--others", "--exclude-standard"),
    ].filter((file) => !file.endsWith(".md"))
    for (const file of changed) {
      const matches = findFile(sections, file)
      console.log(`\n${file}: ${matches.length === 0 ? "no doc names it" : ""}`)
      print(matches, values.all === true ? Infinity : 5)
    }
    if (changed.length === 0) console.log("No file but markdown changed.")
  } else if (positionals.length === 0) {
    console.error("usage: node src/tools/docs-find.ts <words…> | <source path> | --changed [ref]")
    process.exitCode = 1
  } else {
    const query = positionals.join(" ")
    const named = namedFiles(files, query)
    const most = values.all === true ? Infinity : 8
    if (named.length > 1)
      console.log(`${named.length} files end in ${basename(query)}: ${named.join(", ")}\n`)
    const uses = new Map(HUBS.flatMap((hub) => [...topicsOf(hub, readRepo(hub))]))
    const matches =
      named.length > 0
        ? findFile(sections, named.length > 1 ? query : named[0]!)
        : findWords(sections, query, uses)
    if (matches.length === 0)
      console.log("No section matches: try other words, or the source file.")
    print(matches, most)
  }
}
