// The docs' layout, so an agent finds a topic from its hub or with docs-find.ts and never has to open
// a file larger than it can use: each topic in its hub's tables, no file past the cap, no path in the
// docs or in a code comment that leads nowhere. And docs-find.ts on small sections.

import assert from "node:assert/strict"
import { test } from "node:test"

import { blockAt, findFile, findWords, namedFiles } from "../docs-find.ts"
import {
  HUBS,
  headingsOf,
  readRepo,
  repoFiles,
  sectionsOf,
  topicsOf,
  wordsIn,
} from "../docs-sections.ts"

/** The most words a doc may hold, about 8,000 tokens: a longer one is split by topic. */
const MOST_WORDS = 5000

const files = repoFiles()
const docs = files.filter((file) => /^docs\/.*\.md$/u.test(file))
/** The specs and the ADRs keep the words and paths of the day they were decided. */
const living = docs.filter((file) => !/^docs\/(?:specs|adr)\//u.test(file))

test("every topic file is in its hub's tables, and each hub names only files that exist", () => {
  for (const hub of HUBS) {
    const folder = hub.replace(/\.md$/u, "/")
    assert.deepEqual(
      [...topicsOf(hub, readRepo(hub)).keys()].sort(),
      docs.filter((file) => file.startsWith(folder)).sort(),
      hub,
    )
  }
})

test("no doc is longer than an agent can read at once", () => {
  const long = living.filter((file) => wordsIn(readRepo(file)) > MOST_WORDS)
  assert.deepEqual(long, [])
})

test("every source file the docs name by its path exists", () => {
  const dead = living.flatMap((file) =>
    [...readRepo(file).matchAll(/`((?:src|lint|docs)\/[\w./-]+\.(?:ts|md|css|html))`/gu)]
      .map(([, path]) => path ?? "")
      .filter((path) => !files.includes(path))
      .map((path) => `${file}: ${path}`),
  )
  assert.deepEqual(dead, [])
})

test("every doc a code comment cites exists, and holds the heading or the bold name it quotes", () => {
  const headings = new Map<string, Array<string>>()
  /** The headings and the bold names of a doc and, for a hub, of its topic files, each part round a colon too. */
  const headingsUnder = (doc: string): Array<string> => {
    const known = headings.get(doc)
    if (known !== undefined) return known
    const under = docs.filter((f) => f === doc || f.startsWith(doc.replace(/\.md$/u, "/")))
    const found = under
      .flatMap((f) => [
        ...headingsOf(readRepo(f)).map((h) => h.text),
        ...[...readRepo(f).matchAll(/\*\*([^*]+?)[.:]?\*\*/gu)].map(([, name]) => name ?? ""),
      ])
      .flatMap((name) => [name, name.split(": ")[0]!, name.split(": ").at(-1)!])
      .map((name) => name.replaceAll("`", "").toLowerCase())
    headings.set(doc, found)
    return found
  }
  const wrong = files
    .filter(
      (file) =>
        /\.(?:ts|yml|jsonc|css|html)$/u.test(file) &&
        !/(?:docs|markdown-links)\.test\.ts$/u.test(file),
    )
    .flatMap((file) => {
      const text = readRepo(file).replaceAll(/\s*\n\s*(?:\*|\/\/|#)\s?/gu, " ")
      return [...text.matchAll(/(docs\/[a-z/\d-]+\.md)(?:`?,? "([^"]+)")?/gu)].flatMap(
        ([, doc = "", heading]) => {
          if (!files.includes(doc)) return [`${file}: ${doc}`]
          return heading === undefined || headingsUnder(doc).includes(heading.toLowerCase())
            ? []
            : [`${file}: ${doc}, "${heading}"`]
        },
      )
    })
  assert.deepEqual(wrong, [])
})

const CARS = `# Traffic\n\n## Braking\n\nA car brakes for people.\n\n- **Bus.** It stops\n  at its stop, \`src/sim/bus.ts\`.\n- **Truck.** It brakes late.\n\n## Lanes\n\nEach car keeps to its lane in \`bus.ts\`.\n`
const cars = sectionsOf("docs/traffic.md", CARS)

test("a file's sections hold their lines and the headings above them", () => {
  assert.deepEqual(
    cars.map((s) => [s.path.join(" › "), s.start, s.end]),
    [
      ["Traffic › Braking", 3, 9],
      ["Traffic › Lanes", 11, 13],
    ],
  )
})

test("a long section's block is the paragraph or the list item round a line", () => {
  assert.deepEqual(blockAt(cars[0]!, 5), [5, 5])
  assert.deepEqual(blockAt(cars[0]!, 8), [7, 8])
})

test("a word search puts the section headed by the word first and matches its other forms", () => {
  const filler = "and so on ".repeat(8)
  const sections = [
    ...sectionsOf("docs/a.md", `# Roads\n\nA car brakes late here. ${filler}\n`),
    ...sectionsOf("docs/b.md", `# Braking\n\nThe pedal and its grip. ${filler}\n`),
    ...sectionsOf("docs/c.md", `# Trees\n\nNo wheel turns in a wood. ${filler}\n`),
  ]
  assert.deepEqual(
    findWords(sections, "how does a car brake").map((m) => m.section.file),
    ["docs/b.md", "docs/a.md"],
  )
})

test("words that stand together rank over the same words apart", () => {
  const filler = "and so on ".repeat(8)
  const sections = [
    ...sectionsOf("docs/a.md", `# Keys\n\nThe control has traction, a control. ${filler}\n`),
    ...sectionsOf("docs/b.md", `# Knobs\n\nThe van has traction control. ${filler}\n`),
  ]
  assert.equal(findWords(sections, "traction control")[0]?.section.file, "docs/b.md")
})

test("a doubled consonant goes with a verb's ending", () => {
  const swim = sectionsOf("docs/a.md", `# Water\n\nThey swim out. ${"and so on ".repeat(8)}\n`)
  assert.equal(findWords(swim, "swimming").length, 1)
})

test("a word that only looks like a verb's or a plural's form is searched whole", () => {
  const words = [
    ["speed", "a spell of special spectators"],
    ["swing", "a sword and a sweater"],
    ["string", "a street with a strip"],
    ["trees", "a tremor in the trench"],
  ] as const
  const filler = Array.from({ length: 20 }, () => "filler").join(" ")
  for (const [word, others] of words) {
    const text = (body: string): string => `# Page\n\n${body} ${filler}\n`
    assert.equal(findWords(sectionsOf("docs/a.md", text(others)), word).length, 0, word)
    assert.equal(findWords(sectionsOf("docs/a.md", text(`the ${word}`)), word).length, 1, word)
  }
})

test("a source file's sections come with those that give its folder first", () => {
  assert.deepEqual(
    findFile(cars, "src/sim/bus.ts").map((m) => [m.section.path[1], m.line]),
    [
      ["Braking", 8],
      ["Lanes", 13],
    ],
  )
  const tracked = ["src/sim/bus.ts", "src/render/bus.ts", "docs/bus.md"]
  assert.deepEqual(namedFiles(tracked, "bus.ts"), ["src/sim/bus.ts", "src/render/bus.ts"])
  assert.deepEqual(namedFiles(tracked, "sim/bus.ts"), ["src/sim/bus.ts"])
  assert.deepEqual(namedFiles(tracked, "bus stops"), [])
})
