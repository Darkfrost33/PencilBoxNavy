// Recess Tune · an original 16-bar tune, lightly swung at 96 bpm.
// Render once in memory. Wrap the note tails so the repeat has no seam.
export const rate = 22050
export async function score(yieldFrame) {
  const beat = 60 / 96
  const pcm = new Float32Array(Math.round(64 * beat * rate))
  const at = (b) => Math.round((b + (b % 1 === 0.5 ? 0.066 : 0)) * beat * rate)
  function note(b, midi, len, level, kind = 'keys') {
    voice(pcm, at(b), midi, Math.round(len * beat * rate), level, kind)
  }
  // Root, walking bass note, three-note voicing and the melody (half beats).
  const bars = [
    [48, 43, [59, 64, 67], [0, 76, 0, 74, 72, 0, 67, 0]],
    [45, 40, [55, 60, 64], [0, 0, 69, 72, 0, 0, 76, 0]],
    [41, 48, [57, 60, 64], [77, 0, 76, 0, 74, 72, 0, 69]],
    [43, 47, [55, 59, 62], [0, 67, 0, 0, 0, 0, 0, 0]],
    [48, 43, [59, 64, 67], [0, 76, 0, 74, 72, 0, 79, 0]],
    [45, 49, [55, 61, 64], [0, 0, 76, 0, 73, 0, 69, 0]],
    [38, 45, [57, 60, 65], [74, 0, 0, 72, 69, 0, 65, 0]],
    [43, 47, [57, 59, 65], [67, 0, 0, 0, 0, 0, 67, 69]],
    [41, 48, [57, 60, 64], [72, 0, 0, 0, 0, 69, 72, 0]],
    [43, 50, [59, 62, 65], [74, 0, 0, 71, 0, 67, 0, 0]],
    [40, 47, [55, 59, 62], [0, 67, 71, 0, 74, 0, 0, 76]],
    [45, 40, [55, 60, 64], [72, 0, 0, 0, 0, 0, 0, 0]],
    [38, 45, [53, 57, 60], [0, 69, 0, 72, 77, 0, 76, 0]],
    [43, 47, [53, 59, 62], [74, 0, 0, 0, 71, 0, 67, 0]],
    [48, 43, [55, 60, 64], [72, 0, 0, 0, 0, 0, 0, 0]],
    [43, 47, [53, 59, 62], [0, 0, 0, 0, 0, 0, 67, 0]],
  ]
  let seed = 1994
  for (const [i, [root, second, chord, melody]] of bars.entries()) {
    if (yieldFrame) await yieldFrame()
    const b = i * 4
    note(b, root, 1.83, 0.105, 'bass')
    note(b + 2, second, 1.54, 0.078, 'bass')
    chord.forEach((m, k) => {
      note(b + 0.5 + k * 0.021, m, 1.55, 0.048)
      if (i % 4 !== 3) note(b + 2.5 + k * 0.021, m, 1.19, 0.031)
    })
    melody.forEach((m, k) => {
      if (!m) return
      const time = b + k / 2
      note(time, m, melody[k + 1] ? 0.72 : 1.46, 0.112, 'mallet')
      note(time + 0.75, m, 1.02, 0.014, 'mallet')
    })
    for (const offset of [1, 2.5, 3]) {
      let low = 0,
        prev = 0
      const start = at(b + offset)
      for (let j = 0; j < 2300; j++) {
        seed = (1664525 * seed + 1013904223) >>> 0
        low = low * 0.66 + 0.34 * (seed / 2147483648 - 1)
        pcm[start + j] +=
          (low - prev) * Math.sin((Math.PI * j) / 2300) ** 2 * (offset === 2.5 ? 0.017 : 0.031)
        prev = low
      }
    }
  }
  return pcm
}

// The start cue and music share the same electric piano and wooden mallets.
export function voice(pcm, start, midi, n, level, kind) {
  const wave = Math.sin,
    tau = 2 * Math.PI
  const step = (tau * 440 * 2 ** ((midi - 69) / 12)) / rate
  const bass = kind === 'bass',
    lead = kind === 'mallet'
  for (let j = 0; j < n; j++) {
    const x = j * step,
      t = j / rate,
      u = j / n
    const amp =
      Math.min(1, t / (bass ? 0.023 : 0.01), (1 - u) * 6) * Math.exp(-(bass ? 2.4 : lead ? 4.8 : 3.8) * u)
    const sound = bass
      ? wave(x) + 0.16 * wave(2 * x)
      : lead
        ? wave(x + 0.38 * Math.exp(-19 * t) * wave(2 * x)) + 0.12 * wave(3.98 * x) * Math.exp(-11 * t)
        : wave(x) + 0.32 * wave(x * 1.003) + 0.17 * wave(2 * x) * Math.exp(-4 * t)
    pcm[(start + j) % pcm.length] += sound * level * amp
  }
}
