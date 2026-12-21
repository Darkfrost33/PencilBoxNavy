import { test } from 'node:test'
import assert from 'node:assert/strict'
import { recessBell, strikes } from '../src/bell.js'
import { rate } from '../src/music.js'

test('six separate clapper strikes sound above the resonance, then decay to silence', () => {
  const x = recessBell()
  assert.equal(strikes.length, 6)
  const energy = (start, d = 0.022) => {
    const samples = x.slice(Math.round(start * rate), Math.round((start + d) * rate))
    return Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length)
  }
  for (const t of strikes) assert.ok(energy(t) > 1.8 * (t ? energy(t - 0.026) : 0.015))
  assert.ok(energy(strikes[5] + 0.18) > 0.006)
  assert.ok(energy(1.485) < 0.001)
  assert.equal(x.at(-1), 0)
  assert.ok(x.every((v) => Math.abs(v) < 0.45))
})
