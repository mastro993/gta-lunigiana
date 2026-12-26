import { bufferOf } from "../buffers.ts"
import type { OneShot, Shot } from "../types.ts"
import { jitter, normalise, perContext, playBuffer } from "./graph.ts"

type Sound = Extract<OneShot, { readonly kind: "melee" }>

/** Short cloth sweeps, dull body strikes, and sharper guarded contacts, rendered once per context. */
export const melee: Shot<Sound> = {
  prepare: (ctx, kit) => sounds.prepare(ctx, kit),
  play: (io, sound, when) => {
    const bank = sounds.get(io.ctx)
    return bank === undefined
      ? when
      : playBuffer(io, bank[sound.contact], when, jitter(0.09) * (sound.heavy ? 0.84 : 1))
  },
}

const samples = (rate: number, contact: Sound["contact"]): Float32Array<ArrayBuffer> => {
  const out = new Float32Array(Math.ceil(rate * 0.14))
  const swing = contact === "swing",
    hit = contact === "hit"
  let low = 0,
    cloth = 0
  for (let i = 0; i < out.length; i++) {
    const t = i / rate,
      noise = Math.random() * 2 - 1
    low += (noise - low) * Math.min(1, (2 * Math.PI * 220) / rate)
    cloth += (noise - cloth) * Math.min(1, (2 * Math.PI * 2300) / rate)
    out[i] = swing
      ? (cloth - low) * Math.sin((Math.PI * t) / 0.141) ** 4
      : Math.min(1, t / 0.002) *
        ((cloth - low) * (hit ? 0.22 : 0.7) * Math.exp(-t / (hit ? 0.008 : 0.017)) +
          (low + 0.39 * Math.sin((2 * Math.PI * (hit ? 107 : 183) * t) / (1 + 5 * t))) *
            Math.exp(-t / (hit ? 0.038 : 0.019))) *
        Math.max(0, 1 - t / 0.14)
  }
  normalise([out], 0.5)
  return out
}

const sounds = perContext((ctx) =>
  Promise.resolve({
    swing: bufferOf(ctx, samples(ctx.sampleRate, "swing")),
    hit: bufferOf(ctx, samples(ctx.sampleRate, "hit")),
    block: bufferOf(ctx, samples(ctx.sampleRate, "block")),
  }),
)
