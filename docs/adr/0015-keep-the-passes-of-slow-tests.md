---
status: accepted
---

# A test file that passed is not run again on the same code and files

Amended (2027-01-01): `pnpm test` goes through the same runner. Its 455 files took 241 s of a runner
at each push (the mean of 43 runs), and the whole suite ran at every `pnpm check` of every worktree,
while each of main's last 60 commits reached 7% of the files (the median; 17% on average). All but a
handful can be kept: those that start `git`, copy a folder or list one by a glob run every time.

`pnpm test:map` and `pnpm test:long` hold about 175 files and 8,100 s of tests on CI's runners, and
each `pnpm check` and each push ran them all. Of the 40 commits up to 2026-12-29, 24 left the maps as
they were, and those changed the code of 0 to 23 of the files, but for four that
changed 49 to 80. So the runner of these two scripts (`src/tools/test-memo.ts`) keeps each
file's pass and skips the file while nothing it depends on has changed, as Bazel and Go do.

What a pass depends on is not declared, since a list would miss something one day:

- its code is the bundle Rolldown makes of the test file, tree-shaken and minified with the npm code
  it runs (`programCode` in `src/tools/code-key.ts`), so a comment, a type or an export it never
  reads changes nothing; a test that loads a module by a name it works out, or uses node's module
  system, may see what the bundle leaves out, so its modules' text counts too;
- the files it reads are written down as it runs, by a recorder in its process and in every node
  process and thread it starts (`src/tools/test-reads.ts`), a path with nothing there included; so
  is all the code such a process or thread loads, by its text, as the bundle drops what the test's own
  thread leaves unread;
- the test file's path, the runner's and the recorder's own code, node's version, the platform and whether it runs in CI are
  part of the key.

A failure is never kept, that of a file whose process fails once its tests have passed included. Nor is
the pass of a test that starts a program other than node, runs a thread or a process the recorder does
not see, or loads or reads a file that changed since the run began: the run says which, and those run
every time.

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
- No test may depend on something the recorder cannot see: the network, the clock, its environment.
- CI takes the passes of this repository's newest runs, never a fork's, whose code could have written
  any, so a fork's pull request runs again at each push what its changes reach; it splits the
  files left between its runners by the time each took.
