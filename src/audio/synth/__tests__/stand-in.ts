/**
 * A Web Audio stand-in for the synths' graph tests: it records each node, its options, its connections, its
 * sources' starts and stops and every value scheduled on its params, and renders nothing. A param refuses curves that
 * overlap, as the browser's does.
 */
import type { Kit, VoiceIo } from "../../types.ts"

/** A scheduled change of a param: its method and arguments. */
type Call = readonly [string, ...ReadonlyArray<unknown>]

/** A param that keeps every change scheduled on it, on the context's `clock`. */
class Param {
  value: number
  readonly calls: Array<Call> = []
  private readonly clock: () => number
  /** When each curve set on it starts and ends, s. */
  private readonly curves: Array<readonly [number, number]> = []
  constructor(clock: () => number, value = 0) {
    this.clock = clock
    this.value = value
  }
  setTargetAtTime(...args: ReadonlyArray<unknown>) {
    this.calls.push(["setTargetAtTime", ...args])
  }
  setValueAtTime(...args: ReadonlyArray<unknown>) {
    this.calls.push(["setValueAtTime", ...args])
  }
  linearRampToValueAtTime(...args: ReadonlyArray<unknown>) {
    this.calls.push(["linearRampToValueAtTime", ...args])
  }
  exponentialRampToValueAtTime(...args: ReadonlyArray<unknown>) {
    this.calls.push(["exponentialRampToValueAtTime", ...args])
  }
  /** As Chromium's (`AudioParamHandler::SetValueCurveAtTime`): a start in the past moves to the present, and a curve over another throws. */
  setValueCurveAtTime(curve: Float32Array, at: number, seconds: number) {
    const start = Math.max(at, this.clock()),
      end = start + seconds
    if (this.curves.some(([from, to]) => start < to && from < end))
      throw new DOMException("setValueCurveAtTime overlaps", "NotSupportedError")
    this.curves.push([start, end])
    this.calls.push(["setValueCurveAtTime", curve, at, seconds])
  }
  cancelScheduledValues(...args: ReadonlyArray<unknown>) {
    this.calls.push(["cancelScheduledValues", ...args])
  }
}

/** A fresh stand-in, installed on `globalThis`, its context's time read from `clock`: a voice's io, its kit and what the graph built. */
export const stubs = (clock: () => number = () => 0) => {
  const nodes: Array<Node> = [],
    sources: Array<Source> = [],
    connects: Array<readonly [unknown, unknown]> = []
  class Node {
    readonly options: Record<string, unknown>
    gain: Param
    frequency = new Param(clock)
    detune = new Param(clock)
    Q = new Param(clock)
    pan = new Param(clock)
    playbackRate: Param
    offset: Param
    constructor(_ctx: unknown, options: Record<string, unknown> = {}) {
      this.options = options
      this.gain = new Param(clock, Number(options.gain ?? 1))
      this.playbackRate = new Param(clock, Number(options.playbackRate ?? 1))
      this.offset = new Param(clock, Number(options.offset ?? 1))
      nodes.push(this)
    }
    connect<T>(to: T): T {
      connects.push([this, to])
      return to
    }
    disconnect() {}
    setPeriodicWave() {}
  }
  class Source extends Node {
    readonly starts: Array<readonly [number, number]> = []
    readonly stops: Array<number> = []
    onended: (() => void) | null = null
    constructor(ctx: unknown, options: Record<string, unknown> = {}) {
      super(ctx, options)
      sources.push(this)
    }
    start(when = 0, offset = 0) {
      this.starts.push([when, offset])
    }
    stop(when = 0) {
      this.stops.push(when)
    }
  }
  Object.assign(globalThis, {
    GainNode: Node,
    BiquadFilterNode: Node,
    WaveShaperNode: Node,
    StereoPannerNode: Node,
    PeriodicWave: Node,
    AudioBufferSourceNode: Source,
    ConstantSourceNode: Source,
    OscillatorNode: Source,
  })
  const buffer = (duration: number) => ({ duration, copyToChannel: () => {} })
  const ctx = {
    sampleRate: 8000,
    get currentTime() {
      return clock()
    },
    createBuffer: (_: number, length: number, rate: number) => buffer(length / rate),
  }
  const kit = {
    white: buffer(4),
    pink: buffer(4),
    brown: buffer(4),
    crackle: buffer(3),
    gust: buffer(64),
  }
  const cents = new Source(ctx)
  const io = { ctx, out: new Node(ctx), cents, kit } as unknown as VoiceIo
  /** The nodes `from` feeds directly. */
  const fed = (from: unknown): ReadonlyArray<Node> =>
    connects.flatMap(([a, b]) => (a === from && b instanceof Node ? [b] : []))
  return { io, kit: kit as unknown as Kit, cents, nodes, sources, connects, fed }
}
