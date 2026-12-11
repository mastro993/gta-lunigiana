import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"

import { polls } from "../no-poll.ts"

test("a foreground until or while loop that sleeps is refused, however short the sleep", () => {
  assert.equal(polls({ command: 'until grep -q "^exit" x.log; do sleep 10; done' }), true)
  assert.equal(polls({ command: "while ! pgrep -f build-map.ts; do sleep 30; done" }), true)
  assert.equal(polls({ command: "while true; do tail -1 b.log; sleep 1; done" }), true)
  assert.equal(polls({ command: "while sleep 10; do grep -q exit x.log && break; done" }), true)
  assert.equal(polls({ command: "until sleep 1; grep -q exit x.log; do :; done" }), true)
  assert.equal(
    polls({ command: "pnpm maps > b.log 2>&1 &\nuntil test -f done; do sleep 2; done" }),
    true,
  )
})

test("a foreground for loop is refused from a 5 s sleep up, allowed below it", () => {
  assert.equal(polls({ command: "for i in $(seq 1 110); do sleep 5; done" }), true)
  assert.equal(polls({ command: "for i in $(seq 1 10); do sleep 1m; grep x b.log; done" }), true)
  assert.equal(
    polls({ command: "for i in 1 2 3; do curl -s localhost:5173 && break; sleep 4; done" }),
    false,
  )
  assert.equal(polls({ command: "for i in 1 2 3; do sleep 0.5; done" }), false)
})

test("a loop word alone in quotes is text, not a loop's start or end", () => {
  assert.equal(polls({ command: 'for i in 1 2 3; do echo "done"; sleep 10; done' }), true)
  assert.equal(polls({ command: 'grep -rn "while" src | head; sleep 2' }), false)
  assert.equal(polls({ command: "bash -c 'until test -f x; do sleep 3; done'" }), true)
})

test("the same loop is allowed when it runs in the background", () => {
  assert.equal(
    polls({ command: 'until grep -q "^exit" x.log; do sleep 10; done', run_in_background: true }),
    false,
  )
})

test("a command with no loop round its sleep is allowed", () => {
  assert.equal(polls({ command: "pnpm maps" }), false)
  assert.equal(polls({ command: "sleep 2 && curl -s localhost:5173" }), false)
  assert.equal(polls({ command: "while read -r f; do wc -l $f; done < list" }), false)
  assert.equal(polls({ command: "for f in *.ts; do wc -l $f; done; sleep 10" }), false)
  assert.equal(polls({ command: 'git commit -m "docs: wait until the build ends"' }), false)
  assert.equal(polls({}), false)
})

test("loop words in a heredoc's text or a quoted pattern are not a loop", () => {
  assert.equal(polls({ command: "cat > x.sh <<'EOF'\nwhile true; do sleep 5; done\nEOF" }), false)
  assert.equal(
    polls({ command: "git commit -F - <<EOF\nfix: wait\nwhile true; do sleep 5; done\nEOF" }),
    false,
  )
  assert.equal(
    polls({ command: "cat <<-EOF > x.sh\n\tfor i in 1 2; do sleep 9; done\n\tEOF" }),
    false,
  )
  assert.equal(polls({ command: 'rg -n "foo|while" src; sleep 1' }), false)
  assert.equal(polls({ command: 'grep -E "(until|while)" x && sleep 2' }), false)
  // a heredoc a shell runs is a script, and a loop after a heredoc still counts
  assert.equal(polls({ command: "bash <<'EOF'\nwhile true; do sleep 5; done\nEOF" }), true)
  assert.equal(
    polls({ command: "cat > x.sh <<'EOF'\necho hi\nEOF\nwhile true; do sleep 5; done" }),
    true,
  )
  assert.equal(polls({ command: 'sh -c "while true; do sleep 5; done"' }), true)
})

/** The hook run as Claude Code runs it: the tool call's JSON on stdin. */
const hook = (command: string, tool_name = "Bash", extra: Record<string, unknown> = {}) =>
  spawnSync(process.execPath, [join(import.meta.dirname, "../no-poll.ts")], {
    input: JSON.stringify({ tool_name, tool_input: { command, ...extra } }),
    encoding: "utf8",
  })

test("the hook blocks a polling loop with exit code 2 and its reason on stderr, and lets others through", () => {
  const refused = hook("until test -f done; do sleep 5; done")
  assert.equal(refused.status, 2)
  assert.match(refused.stderr, /^Refused: a foreground polling loop/)
  const allowed = hook("pnpm maps")
  assert.equal(allowed.status, 0)
  assert.equal(allowed.stderr, "")
})

test("a Monitor call's wait passes the hook, which settings run on Monitor's own calls", () => {
  const monitor = hook("until test -f done; do sleep 1; done; echo ok", "Monitor", {
    description: "the build's end",
    timeout_ms: 600_000,
  })
  assert.equal(monitor.status, 0)
  assert.equal(monitor.stderr, "")
  // With a matcher of Bash alone, Claude Code hands the hook a Monitor call as a Bash call, which
  // it cannot tell from a foreground one, so the matcher must name Monitor too.
  const settings = JSON.parse(
    readFileSync(join(import.meta.dirname, "../../settings.json"), "utf8"),
  ) as { hooks: { PreToolUse: Array<{ matcher: string }> } }
  assert.deepEqual(
    settings.hooks.PreToolUse.map(({ matcher }) => matcher.split("|").sort()),
    [["Bash", "Monitor"]],
  )
})
