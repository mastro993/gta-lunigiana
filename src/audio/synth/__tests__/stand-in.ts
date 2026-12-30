/**
 * A Web Audio stand-in for the synths' graph tests: it records each node, its options, its connections, its
 * sources' starts and stops and every value scheduled on its params, and renders nothing.
 */
import type { Kit, VoiceIo } from "../../types.ts"

/** A scheduled change of a param: its method and arguments. */
type Call = readonly [string, ...ReadonlyArray<unknown>]

/** A param that keeps every change scheduled on it. */
class Param {
  value: number
  readonly calls: Array<Call> = []
  constructor(value = 0) {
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
  setValueCurveAtTime(...args: ReadonlyArray<unknown>) {
    this.calls.push(["setValueCurveAtTime", ...args])
  }
  cancelScheduledValues(...args: ReadonlyArray<unknown>) {
    this.calls.push(["cancelScheduledValues", ...args])
  }
}

/** A fresh stand-in, installed on `globalThis`: a voice's io, its kit and what the graph built. */
export const stubs = () => {
  const nodes: Array<Node> = [],
    sources: Array<Source> = [],
    connects: Array<readonly [unknown, unknown]> = []
  class Node {
    readonly options: Record<string, unknown>
    gain: Param
    frequency = new Param()
    detune = new Param()
    Q = new Param()
    pan = new Param()
    playbackRate: Param
    offset: Param
    constructor(_ctx: unknown, options: Record<string, unknown> = {}) {
      this.options = options
      this.gain = new Param(Number(options.gain ?? 1))
      this.playbackRate = new Param(Number(options.playbackRate ?? 1))
      this.offset = new Param(Number(options.offset ?? 1))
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
    currentTime: 0,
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
