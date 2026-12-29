---
status: accepted
---

# A slow test file that passed is not run again on the same code and files

`pnpm test:map` and `pnpm test:long` hold about 175 files and 8,100 s of tests on CI's runners, and
each `pnpm check` and each push ran them all. Of the 40 commits up to 2026-12-29, 24 left the maps as
they were, and those changed the code of 0 to 23 of the files, but for four that
changed 49 to 80. So the runner of these two scripts (`src/tools/test-memo.ts`) keeps each
file's pass and skips the file while nothing it depends on has changed, as Bazel and Go do.

What a pass depends on is not declared, since a list would miss something one day:

- its code is the bundle Rolldown makes of the test file, tree-shaken and minified with the npm code
  it runs (`programCode` in `src/tools/code-key.ts`), so a comment, a type or an export it never
  reads changes nothing;
- the files it reads are written down as it runs, by a recorder in its process and in every node
  process and thread it starts (`src/tools/test-reads.ts`), a path with nothing there included; so
  is the code only such a process loads, by its text;
- the runner's and the recorder's own code, node's version, the platform and whether it runs in CI are
  part of the key.

A failure is never kept. Nor is the pass of a test that starts a program other than node, or reads a
file that changed while it ran: the run says which, and those run every time.

## Considered options

- **Running only the tests a change's files are imported by**: it goes by the diff, so it says
  nothing of a base the branch never ran on, and a schema change reaches every test whether or not
  its code moves.
- **A tool that does this for Vitest** (testcache, Quod) or a task runner (Turborepo, Nx): the first
  do not run node's test runner, the second keep a whole script's result, not a file's, from inputs
  someone lists.
- **Fewer or sampled checks on pull requests**: rejected in the faster-merges spec, and this keeps
  every check's answer for the exact inputs merged.

## Consequences

- A test that passes by luck keeps its pass until its inputs change. `--fresh` runs every file.
- A test that depends on something the recorder cannot see (the network, the clock) must not go in
  these two suites; `pnpm test` runs its files every time.
- CI takes the passes of its newest runs, a fork's only for its own pull request, and splits the
  files left between its runners by the time each took.
