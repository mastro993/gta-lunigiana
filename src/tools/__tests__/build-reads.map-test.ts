// The maps' key covers all a build reads (src/tools/map-key.ts): the L's cut, built here under the
// recorder of the tests' reads (test-reads.ts), reads the raw inputs and the parts' manifests and
// loads its programs' modules, and nothing else in the repository. A file it read past them could
// move a map whose key says it is the one built before. A map test: it takes the L's whole build.
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { appendFileSync, existsSync, readFileSync, statSync } from "node:fs"
import { isAbsolute, join, relative, sep } from "node:path"
import { test } from "node:test"
import { pathToFileURL } from "node:url"

import { programCode } from "../code-key.ts"
import { PROGRAMS, programPath } from "../programs.ts"
import { tempDir } from "./git-repo.ts"

const ROOT = join(import.meta.dirname, "../../..")

test("the L's build reads data/raw and the parts' manifests, and loads its programs' code alone", async () => {
  const record = join(tempDir("reads-"), "build")
  execFileSync(
    process.execPath,
    [programPath("build-cut.ts"), "--region", "lunigiana-l", "--out", tempDir("cut-")],
    {
      env: {
        ...process.env,
        TEST_READS_DIR: join(record, ".."),
        TEST_READS: record,
        NODE_OPTIONS: `--import ${pathToFileURL(join(import.meta.dirname, "../test-reads.ts")).href}`,
      },
      stdio: ["ignore", "ignore", "inherit"],
    },
  )
  // Each path without the inode the recorder writes after it.
  const lines = readFileSync(record, "utf8")
      .split("\n")
      .map((line) => line.split("\t")[0]!),
    inRepository = (path: string) => {
      const at = relative(ROOT, path).split(sep).join("/")
      return at.startsWith("..") || isAbsolute(at) || at.startsWith("node_modules/") ? [] : [at]
    }
  // The build is a process a test started, to the recorder: it loads its modules after an `&`.
  const loaded = lines.flatMap((l) => (l.startsWith("&") ? inRepository(l.slice(1)) : [])),
    read = lines.flatMap((l) => (l === "" || /^[&!<>]/.test(l) ? [] : inRepository(l)))
  // For the memo of this test's pass: what the build read becomes its own reads, and, as the build
  // reported itself in the record here, the test reports it in its own.
  for (const path of [...loaded, ...read])
    if (existsSync(join(ROOT, path))) statSync(join(ROOT, path))
  const own = process.env["TEST_READS"]
  if (own !== undefined) appendFileSync(own, "<\n")

  assert.deepEqual(
    lines.filter((l) => l.startsWith("!")),
    [],
  )
  const count = (mark: string) => lines.filter((l) => l === mark).length
  assert.equal(count("<"), count(">") + 1, "the build and every program it starts are recorded")
  const code = await Promise.all(
      PROGRAMS.cut.map((name) => programCode(`src/tools/${name}`, ROOT)),
    ),
    modules = new Set([...code.flatMap((c) => [...c.modules]), "src/tools/test-reads.ts"])
  assert.ok(
    loaded.includes("src/tools/scatter-trees.ts") && loaded.includes("src/tools/drain-land.ts"),
  )
  assert.deepEqual(
    loaded.filter((path) => !modules.has(path)),
    [],
    "modules the key does not cover",
  )
  assert.ok(read.some((path) => path.startsWith("data/raw/osm/")))
  assert.deepEqual(
    read.filter((path) => !/^data\/(?:raw|parts)(?:\/|$)/.test(path)),
    [],
    "files the key does not cover",
  )
})
