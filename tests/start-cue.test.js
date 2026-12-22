import { test } from 'node:test'
import assert from 'node:assert/strict'
import { startCue } from '../src/start-cue.js'
import { rate } from '../src/music.js'
test('short start motif has a soft attack, three notes and a clean tail', () => {
  const x = startCue()
  const rms = (t, d = 0.03) => {
    const part = x.slice(Math.round(t * rate), Math.round((t + d) * rate))
    return Math.sqrt(part.reduce((sum, v) => sum + v * v, 0) / part.length)
  }
  assert.ok(x.length / rate < 0.8)
  assert.equal(x[0], 0)
  assert.ok(x.every((v) => Math.abs(v) < 0.12))
  for (const t of [0, 0.15625, 0.3125]) assert.ok(rms(t + 0.006) > 0.02)
  assert.ok(rms(0.74) < 0.001)
  assert.ok(Math.abs(x.at(-1)) < 1e-5)
})
