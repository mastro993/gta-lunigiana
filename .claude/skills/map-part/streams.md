# A part in streams

To split a part into streams ([GLOSSARY.md](../../../GLOSSARY.md)), each on its own worktree and branch:

1. Write the plan of the part's streams in `.research/<part>/streams.md`: each stream's files (its fence), its setup and the shape of its report. Done when each file the part will change lies in one stream's fence.
2. Commit the part's scope on the part's branch, under the leave to commit that map-part's step 1.3 asked: `src/tools/region.ts`, `data/parts/<part>.json` and `data/raw.lock.json`. Done when `git status --porcelain` lists no map input.
3. For each stream, create its worktree on a branch of its own from that commit: `git worktree add -b <stream-branch> <worktree> HEAD`. Done when each worktree exists.
4. In each stream's worktree, run `pnpm install --frozen-lockfile`, then `pnpm maps` with `run_in_background`: it builds only a map no checkout of the machine has. Done when each `pnpm maps` exits 0.
5. Brief each stream to keep its scratch in its own worktree's `.research/`, where no other stream writes. Done when each brief says so.
6. Merge the streams into the part's branch one at a time. Done when each stream is merged.
