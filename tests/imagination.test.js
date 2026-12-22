import { CLASS, AMMO } from '../src/roster.js'
import { t as message } from '../src/i18n.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createMatch, active, RAD, FLEET } from '../src/game.js'
import { launch } from '../src/physics.js'
import { advance, closeup } from '../src/effects.js'
import { score, rate } from '../src/music.js'
import { attributes } from '../src/charts.js'

test('a near miss may be tracked, a clear miss never is, and both remain misses', () => {
  const g = createMatch()
  assert.equal(launch(g, 0.12, true, () => 0).cinema, undefined)
  assert.equal(launch(g, 0.53, true, () => 0.99).cinema, undefined)
  const f = launch(g, 0.53, true, () => 0.15)
  assert.equal(f.cinema.heavy, false)
  let tracked = false,
    r
  for (let i = 0; i < 300 && !r; i++) {
    r = advance(f, 1 / 60, false)
    if (!f.result && closeup(f) > 0.2) tracked = true
  }
  assert.ok(tracked)
  assert.equal(r.text, message('hit.miss'))
  assert.equal(r.damage, 0)
  assert.equal(f.fxAge, undefined)
  advance(f, 1, false)
  assert.equal(closeup(f), 0)
})

test('cinema starts midair and preserves the unmodified simulation for both ruler drops', () => {
  const g = createMatch([0, 1], false)
  active(g).angle = 23 * RAD
  const original = structuredClone(g)
  for (const force of [0.59, 0.69]) {
    const normal = launch(g, force, false)
    assert.equal(normal.cinema, undefined)
    const result = normal.tick(4)
    const f = launch(g, force, true, () => 0.99)
    assert.ok(f.cinema.heavy)
    assert.ok(f.cinema.start > 0 && f.cinema.start < f.cinema.moment)
    let tracked = false,
      r
    for (let i = 0; i < 360 && !r; i++) {
      r = advance(f, 1 / 60, false)
      if (!f.result && closeup(f) > 0.2) tracked = true
    }
    assert.ok(tracked)
    assert.equal(f.impactTime, normal.impactTime)
    assert.equal(r.fall, result.fall)
    assert.equal(r.damage, result.damage)
    assert.deepEqual(r.hit, result.hit)
    assert.deepEqual(g, original)
  }
})
test('each loadout supplies four finite bars and no portrait in the summary', () => {
  const pick = { types: [2, 3], pilots: [2, 4] }
  for (const [s, n] of [CLASS.length, FLEET.length, AMMO.length].entries()) {
    for (let i = 0; i < n; i++) {
      const html = attributes(s, pick, 0, i)
      assert.doesNotMatch(html, /NaN|undefined|face|img/)
      assert.equal((html.match(/width:/g) || []).length, s?4:0)
      if(!s)assert.match(html,/skillCard/)
    }
  }
})
test('music is a continuous 40-second loop with headroom for effects', async () => {
  const samples = await score()
  assert.equal(samples.length, rate * 40)
  let energy = 0,
    peak = 0
  for (const x of samples) {
    energy += x * x
    peak = Math.max(peak, Math.abs(x))
  }
  assert.ok(peak < 0.5)
  assert.ok(Math.sqrt(energy / samples.length) > 0.025)
  assert.ok(Math.abs(samples.at(-1) - samples[0]) < 0.003)
})
