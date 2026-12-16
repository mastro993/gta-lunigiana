/**
 * The Claude Code `PreToolUse` hook on Bash that refuses a foreground polling loop: an `until` or
 * `while` loop that sleeps, or a `for` loop that sleeps 5 s or more, outside heredocs and quotes
 * but a shell's own script. `.claude/settings.json` runs it before every Bash and Monitor call;
 * exit code 2 blocks the call and hands stderr back to the agent. A Monitor call always passes: it
 * waits beside the session, not in it. The matcher names Monitor because with `Bash` alone Claude
 * Code hands the hook a Monitor call as a Bash call, which looks like a foreground loop.
 *
 * @module .claude/hooks/no-poll
 */
import { text } from "node:stream/consumers"

/** The Bash tool's input fields this hook reads (`tool_input` in the hook's stdin JSON). */
export interface BashInput {
  command?: string
  run_in_background?: boolean
}

const FOR_SLEEP_LIMIT_S = 5

const SECONDS_PER_SLEEP_SUFFIX: Record<string, number> = { "": 1, s: 1, m: 60, h: 3600, d: 86_400 }

/**
 * A loop keyword, `done` or `sleep` (with its first argument) where a command starts: at the
 * start, after `;`, `&`, `|`, `(`, `{`, a newline, a quote (`bash -c '…'`) or `do`, `then`,
 * `else`, `while`, `until` (`while sleep 10; do …`).
 */
const WORD =
  /(?<=(?:^|[;&|({\n'"]|\b(?:do|then|else|while|until)\b)\s*)(?:(for|while|until|done)\b|sleep\b(?:[ \t]+([^\s;&|)]+))?)/g

/** A heredoc's operator and its delimiter (`<<'EOF'`, `<<-EOF`), not a here-string's `<<<`. */
const HEREDOC = /(?<!<)<<(?!<)-?[ \t]*(['"]?)(\w+)\1/g

/** A shell as the command a heredoc feeds: `bash`, `sh` or `zsh`, with its flags. */
const SHELL_BEFORE_HEREDOC = /(?:^|[;&|(\s])(?:ba|z)?sh(?:\s+-\w+)*\s*$/

/** A quoted span: `'…'`, or `"…"` with its escapes. */
const QUOTED = /'[^']*'|"(?:\\.|[^"\\])*"/g

/** A shell whose `-c` takes the quoted span after it as a script (`bash -c`, `sh -lc`). */
const SHELL_C_BEFORE = /(?:^|[;&|(\s])(?:ba|z)?sh(?:\s+-\w+)*\s+-\w*c\s*$/

/**
 * `command` with the text no shell runs taken out: each heredoc's lines, but where a shell reads
 * them as its script, and each quoted span, but a shell's `-c` script. Writing a script or a commit
 * message that holds a loop is no loop.
 */
const runnable = (command: string): string => {
  const lines = command.split("\n"),
    kept: Array<string> = []
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!
    kept.push(line)
    for (const heredoc of line.matchAll(HEREDOC)) {
      const script = SHELL_BEFORE_HEREDOC.test(line.slice(0, heredoc.index))
      while (++i < lines.length && lines[i]!.trim() !== heredoc[2]) if (script) kept.push(lines[i]!)
    }
  }
  const text = kept.join("\n")
  return text.replaceAll(QUOTED, (span, at: number) =>
    SHELL_C_BEFORE.test(text.slice(0, at)) ? span : '""',
  )
}

const literalSleepSeconds = (arg: string | undefined): number => {
  const match = /^(\d+(?:\.\d+)?|\.\d+)([smhd]?)$/.exec(arg ?? "")
  return match ? Number(match[1]) * (SECONDS_PER_SLEEP_SUFFIX[match[2] ?? ""] ?? 1) : 0
}

/** Whether `input` is a foreground Bash command that polls: a loop round a `sleep`. */
export const polls = (input: BashInput): boolean => {
  if (input.run_in_background) return false
  const open: string[] = []
  for (const [, word, arg] of runnable(input.command ?? "").matchAll(WORD)) {
    if (word === "done") open.pop()
    else if (word) open.push(word)
    else if (open.some((loop) => loop !== "for" || literalSleepSeconds(arg) >= FOR_SLEEP_LIMIT_S))
      return true
  }
  return false
}

const REFUSAL =
  "Refused: a foreground polling loop blocks this session until it ends. Start the build with " +
  "run_in_background: true (you are re-invoked when it exits), or wait on a condition with the " +
  "Monitor tool and a description."

if (import.meta.main) {
  const hook = JSON.parse(await text(process.stdin)) as {
    tool_name?: string
    tool_input?: BashInput
  }
  if (hook.tool_name === "Bash" && polls(hook.tool_input ?? {})) {
    process.stderr.write(`${REFUSAL}\n`)
    process.exitCode = 2
  }
}
