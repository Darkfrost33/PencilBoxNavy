import { rate, voice } from './music.js'

// Three sixteenths at the backing track's tempo. The piano carries the
// notes. Only a little mallet is mixed in for a soft, rounded onset.
export function startCue() {
  const cue = new Float32Array(Math.round(0.78 * rate))
  for (const [i, midi] of [64, 67, 72].entries()) {
    const offset = Math.round((i * rate * 60) / 96 / 4)
    const duration = Math.min(cue.length - offset, Math.round((i < 2 ? 0.32 : 0.47) * rate))
    voice(cue, offset, midi, duration, 0.042, 'keys')
    voice(cue, offset, midi, Math.round(0.26 * rate), 0.027, 'mallet')
  }
  voice(cue, 0, 48, Math.round(0.56 * rate), 0.025, 'bass')
  return cue
}
