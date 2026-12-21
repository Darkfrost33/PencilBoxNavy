import { rate } from './music.js'

// A metal dome sounds in several modes after each strike. The two close
// frequencies produce the slight shimmer of an old electric school bell.
export const strikes = [0, 0.153, 0.299, 0.495, 0.647, 0.794]
const modes = [
  // Hz, peak level, decay constant in seconds
  [977, 0.073, 0.135],
  [985, 0.043, 0.125],
  [1532, 0.035, 0.102],
  [2087, 0.029, 0.084],
  [2683, 0.046, 0.093],
  [3451, 0.024, 0.058],
  [4630, 0.016, 0.037],
  [6068, 0.009, 0.022],
]
export function recessBell() {
  const out = new Float32Array(Math.round(1.52 * rate))
  let seed = 1996
  for (const [i, start] of strikes.entries()) {
    const first = Math.round(start * rate)
    const accent = [1, 0.83, 0.89, 1, 0.84, 0.94][i]
    const tail = i === strikes.length - 1 ? 1.22 : 1
    for (let n = first; n < out.length; n++) {
      const t = (n - first) / rate
      const attack = Math.min(1, t / 0.0013)
      let value = 0
      for (const [frequency, amplitude, decay] of modes) {
        const ring = Math.sin(2 * Math.PI * frequency * t + 0.04 * i)
        value += ring * amplitude * Math.exp(-t / (tail * decay))
      }
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      const hammer =
        (0.049 * (seed / 2147483648 - 1) + 0.036 * Math.sin(2 * Math.PI * 485 * t)) * Math.exp(-t / 0.006)
      out[n] += (value + hammer) * accent * attack * Math.min(1, (out.length - 1 - n) / (0.05 * rate))
    }
  }
  return out
}
