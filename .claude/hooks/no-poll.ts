/**
 * The Claude Code `PreToolUse` hook on Bash that refuses a foreground polling loop: an `until` or
 * `while` loop that sleeps, or a `for` loop that sleeps 5 s or more. `.claude/settings.json` runs
 * it before every Bash call; exit code 2 blocks the call and hands stderr back to the agent. The
 * parts #19–#26 spent about 19 h of blocked tool time in such loops waiting on map builds.
 *
 * @module .claude/hooks/no-poll
 */
import { text } from "node:stream/consumers"

/** The Bash tool's input fields this hook reads (`tool_input` in the hook's stdin JSON). */
export interface BashInput {
  command?: string
  run_in_background?: boolean
}

/** A `for` loop may wait this long between tries (a dev server coming up) before it polls. */
const FOR_SLEEP_LIMIT_S = 5

/** Seconds per `sleep` suffix. */
const UNIT_S: Record<string, number> = { "": 1, s: 1, m: 60, h: 3600, d: 86_400 }

/**
 * A loop keyword, `done` or `sleep` (with its first argument) where a command starts: at the
 * start, after `;`, `&`, `|`, `(`, `{`, a newline, a quote (`bash -c '…'`) or `do`, `then`,
 * `else`, `while`, `until` (`while sleep 10; do …`). A word inside a sentence
 * (`-m "wait until it ends"`) is not one, nor a word alone in quotes (`echo "done"`).
 */
const WORD =
  /(?<=(?:^|[;&|({\n'"]|\b(?:do|then|else|while|until)\b)\s*)(?!(?<=['"])\w+['"])(?:(for|while|until|done)\b|sleep\b(?:[ \t]+([^\s;&|)]+))?)/g

/** The seconds a `sleep` argument stands for: `10`, `0.5`, `1m`; 0 when it is not a literal. */
const seconds = (arg: string | undefined): number => {
  const match = /^(\d+(?:\.\d+)?|\.\d+)([smhd]?)$/.exec(arg ?? "")
  return match ? Number(match[1]) * (UNIT_S[match[2] ?? ""] ?? 1) : 0
}

/** Whether `input` is a foreground Bash command that polls: a loop round a `sleep`. */
export const polls = (input: BashInput): boolean => {
  if (input.run_in_background) return false
  const open: string[] = []
  for (const [, word, arg] of (input.command ?? "").matchAll(WORD)) {
    if (word === "done") open.pop()
    else if (word) open.push(word)
    else if (open.some((loop) => loop !== "for" || seconds(arg) >= FOR_SLEEP_LIMIT_S)) return true
  }
  return false
}

const REFUSAL =
  "Refused: a foreground polling loop blocks this session until it ends. Start the build with " +
  "run_in_background: true (you are re-invoked when it exits), or wait on a condition with the " +
  "Monitor tool and a description."

if (import.meta.main) {
  const hook = JSON.parse(await text(process.stdin)) as { tool_input?: BashInput }
  if (polls(hook.tool_input ?? {})) {
    process.stderr.write(`${REFUSAL}\n`)
    process.exitCode = 2
  }
}
