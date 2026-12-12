// A minimal Chrome DevTools Protocol client for the playtest bot: opens a tab of its own in an
// already-running Chrome, sends commands to its page with a timeout, evaluates scripts and presses
// keys. src/tools/playtest.ts drives the game with it.
import { setTimeout as sleep } from "node:timers/promises"

/** No CDP command takes longer unless the page hangs, but perf's and drive's frames evaluate, which get their own. */
const COMMAND_TIMEOUT_MS = 60_000

interface Message {
  readonly id?: number
  readonly method?: string
  readonly sessionId?: string
  readonly params?: Record<string, unknown>
  readonly result?: Record<string, unknown>
  readonly error?: { readonly message: string }
}

/** A target the bot is attached to: a command channel and the events of one target. */
export interface Session {
  /** Sends a command to the target; it fails after `timeoutMs` (`COMMAND_TIMEOUT_MS`) without an answer. */
  send<T = Record<string, unknown>>(method: string, params?: object, timeoutMs?: number): Promise<T>
  /** Sets the handler of the target's event `method` (one a method; a new one replaces it). */
  on(method: string, handler: (params: Record<string, unknown>) => void): void
  /** Closes a tab, or detaches from a worker. */
  close(): Promise<void>
}

/** A tab of its own in the Chrome the bot drives. */
export interface Tab extends Session {
  /** Attaches to the running service worker whose script is at `url`, exactly (another origin's or path's worker never matches); throws when none runs. */
  worker(url: string): Promise<Session>
}

/** Opens a new tab in the Chrome on `port` and attaches to it; commands sent through the tab go to its page. On a failure it closes what it opened and throws. */
export const openTab = async (port: number): Promise<Tab> => {
  let browser: string
  try {
    const version = (await (await fetch(`http://127.0.0.1:${port}/json/version`)).json()) as {
      webSocketDebuggerUrl: string
    }
    browser = version.webSocketDebuggerUrl
  } catch {
    throw new Error(
      `no Chrome on port ${port}: start it headless with --remote-debugging-port=${port} --mute-audio (docs/standards/playtest.md step 2)`,
    )
  }
  const ws = new WebSocket(browser)
  await new Promise((done, fail) => {
    ws.addEventListener("open", done, { once: true })
    ws.addEventListener("error", () => fail(new Error(`cannot connect to ${browser}`)), {
      once: true,
    })
  })
  let next = 0
  const pending = new Map<
    number,
    { done: (r: Record<string, unknown>) => void; fail: (e: Error) => void }
  >()
  /** Event handlers by target (the session that sends them) and method. */
  const handlers = new Map<string, (params: Record<string, unknown>) => void>()
  const handlerKey = (sessionId: string | undefined, method: string) =>
    `${sessionId ?? ""} ${method}`
  ws.addEventListener("message", (event) => {
    const message = JSON.parse(String(event.data)) as Message
    if (message.id === undefined) {
      if (message.method !== undefined)
        handlers.get(handlerKey(message.sessionId, message.method))?.(message.params ?? {})
      return
    }
    const waiting = pending.get(message.id)
    pending.delete(message.id)
    if (message.error === undefined) waiting?.done(message.result ?? {})
    else waiting?.fail(new Error(message.error.message))
  })
  ws.addEventListener("close", () => {
    for (const waiting of pending.values()) waiting.fail(new Error("Chrome closed the connection"))
    pending.clear()
  })
  const raw = <T>(
    method: string,
    params: object,
    sessionId?: string,
    timeoutMs = COMMAND_TIMEOUT_MS,
  ): Promise<T> =>
    new Promise<Record<string, unknown>>((done, fail) => {
      // A closed socket drops what is sent: fail now rather than at the timeout.
      if (ws.readyState !== WebSocket.OPEN) {
        fail(new Error(`${method}: Chrome closed the connection`))
        return
      }
      const id = ++next
      const timer = setTimeout(() => {
        pending.delete(id)
        fail(new Error(`${method}: no answer in ${timeoutMs / 1000} s`))
      }, timeoutMs)
      pending.set(id, {
        done: (result) => (clearTimeout(timer), done(result)),
        fail: (error) => (clearTimeout(timer), fail(new Error(`${method}: ${error.message}`))),
      })
      ws.send(
        JSON.stringify({ id, method, params, ...(sessionId === undefined ? {} : { sessionId }) }),
      )
    }) as Promise<T>
  const close = async (targetId: string | undefined): Promise<void> => {
    if (targetId !== undefined) await raw("Target.closeTarget", { targetId }).catch(() => undefined)
    ws.close()
  }
  let made: string | undefined
  try {
    const { targetId } = await raw<{ targetId: string }>("Target.createTarget", {
      url: "about:blank",
    })
    made = targetId
    const { sessionId } = await raw<{ sessionId: string }>("Target.attachToTarget", {
      targetId,
      flatten: true,
    })
    const session = (id: string, end: () => Promise<void>): Session => ({
      send: (method, params = {}, timeoutMs) => raw(method, params, id, timeoutMs),
      on: (method, handler) => handlers.set(handlerKey(id, method), handler),
      close: end,
    })
    return {
      ...session(sessionId, () => close(targetId)),
      worker: async (url) => {
        const { targetInfos } = await raw<{
          targetInfos: ReadonlyArray<{ targetId: string; type: string; url: string }>
        }>("Target.getTargets", {})
        const found = targetInfos.find((t) => t.type === "service_worker" && t.url === url)
        if (found === undefined) throw new Error(`no running service worker for ${url}`)
        const attached = await raw<{ sessionId: string }>("Target.attachToTarget", {
          targetId: found.targetId,
          flatten: true,
        })
        return session(attached.sessionId, async () => {
          await raw("Target.detachFromTarget", { sessionId: attached.sessionId }).catch(
            () => undefined,
          )
        })
      },
    }
  } catch (error) {
    // An open socket keeps the process alive: close it, and the tab when it was made.
    await close(made)
    throw error
  }
}

/** Evaluates `expression` in the page, awaiting a promise, and returns its value; a page exception, or no answer in `timeoutMs`, throws. */
export const evaluate = async <T>(
  tab: Session,
  expression: string,
  timeoutMs?: number,
): Promise<T> => {
  const answer = await tab.send<{
    result: { value?: unknown }
    exceptionDetails?: { text: string; exception?: { description?: string } }
  }>("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, timeoutMs)
  const thrown = answer.exceptionDetails
  if (thrown !== undefined) throw new Error(`page: ${thrown.exception?.description ?? thrown.text}`)
  return answer.result.value as T
}

/** Presses and releases a key (`key` and `code` as KeyboardEvent has them). */
export const press = async (
  tab: Tab,
  key: string,
  code: string,
  keyCode: number,
): Promise<void> => {
  const event = { key, code, windowsVirtualKeyCode: keyCode }
  await tab.send("Input.dispatchKeyEvent", { type: "keyDown", ...event })
  await sleep(80)
  await tab.send("Input.dispatchKeyEvent", { type: "keyUp", ...event })
}
