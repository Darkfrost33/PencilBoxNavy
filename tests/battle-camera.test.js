import { test } from 'node:test'
import assert from 'node:assert/strict'
import practice from '../data/practice.json' with { type: 'json' }
import { BattleCamera, playerFrame, shipFrame } from '../src/battle-camera.js'
import { active, createMatchFromSpec, createMatch } from '../src/game.js'
import { launch } from '../src/physics.js'
import { previewSeason, schoolMatch } from '../src/season.js'
import { homeChart } from '../src/recon.js'

const table = Object.freeze({ x: 0, y: 0, z: 15, height: 115 })
const settings = { followShots: true, reduced: false }
const middle = () => .5

test('the nearest ship view matches the original scale on either flank and opens to one whole-table view', () => {
  const g = createMatchFromSpec(practice.world)
  for (const side of [0, 1]) {
    g.turn = side
    const b = active(g)
    for (const aspect of [1300 / 800, 390 / 844, 667 / 375]) {
      const view = playerFrame(g, table, aspect, 0)
      const width = view.height * aspect
      assert.ok(Math.abs(view.x - b.x) < width / 4)
      assert.ok(b.d / width > .14 && b.d / width < .34)
      assert.ok((view.x - b.x) * Math.cos(b.angle) > 0)
      const between = playerFrame(g, table, aspect, .5)
      assert.ok(between.height > view.height && between.height < table.height)
      assert.deepEqual(playerFrame(g, table, aspect, 1), table)
    }
  }
})

test('the original short-range composition stays put on release, a distant formation closes in', () => {
  const g = createMatch()
  const duel = { ...table, z: 0, height: 18 }
  assert.deepEqual(playerFrame(g, duel, 1.6, 0), duel)
  g.phase = 'charge'
  assert.deepEqual(playerFrame(g, duel, 1.6, 0), duel)
  const near = playerFrame(g, table, 1.6, 0)
  assert.deepEqual(near, shipFrame(active(g), 1.6))
  g.phase = 'snap'
  assert.deepEqual(playerFrame(g, table, 1.6, 0), near)
})

test('the handoff leaves the impact smoothly and ends on the next shooter or the same ship for a second barrel', () => {
  for (const next of [0, 1]) {
    const g = createMatchFromSpec(practice.world)
    const camera = new BattleCamera()
    const frame = (f, dt = 1 / 60, options = {}) => camera.update(
      g, playerFrame(g, table, 1.6, 0), f, 1.6, dt, { ...settings, ...options })
    const start = frame(null)
    g.shotSeed = .4
    const shot = launch(g, .7, true, middle)
    assert.deepEqual(frame(shot), start)
    shot.tick(4)
    const hit = frame(shot)
    assert.ok(Math.abs(hit.x - shot.result.hit.x) < .001)
    g.turn = next
    const first = frame(null)
    assert.ok(Math.abs(first.x - hit.x) < 1)
    for (let i = 0; i < 60; i++) frame(null)
    const end = frame(null)
    assert.deepEqual(end, shipFrame(active(g), 1.6))
    active(g).x += 2
    assert.deepEqual(frame(null, .2, { locked: true }), end)
    assert.ok(frame(null).x > end.x)
  }
})

test('hidden shooters and unseen splashes never steer the home camera', () => {
  const g = schoolMatch(previewSeason(12), 'sumi', middle)
  g.turn = 1
  const camera = new BattleCamera()
  const view = () => playerFrame(g, table, 1.6, 0)
  const home = view()
  assert.deepEqual(home, shipFrame(g.boats[0], 1.6))
  assert.ok(!homeChart(g).visible.has(1))
  active(g).x -= 5
  active(g).angle += .4
  assert.deepEqual(view(), home)
  g.shotSeed = .25
  const f = launch(g, .05, false)
  const sample = () => camera.update(g, view(), f, 1.6, .05, settings)
  assert.deepEqual(sample(), home)
  f.tick(.1)
  assert.deepEqual(sample(), home)
  f.tick(4)
  assert.equal(f.result.damage, 0)
  assert.deepEqual(sample(), home)
})

test('reduced motion and disabled tracking use static views during flight', () => {
  const g = createMatchFromSpec(practice.world)
  const base = playerFrame(g, table, 1.6, 0)
  for (const options of [{ reduced: true, followShots: true }, { reduced: false, followShots: false }]) {
    const camera = new BattleCamera()
    const f = launch(g, .8, false)
    const sample = () => camera.update(g, base, f, 1.6, .05, options)
    f.tick(.8)
    assert.deepEqual(sample(), base)
    f.tick(3)
    const landing = sample()
    assert.equal(landing.x, f.result.hit.x)
    assert.equal(landing.z, f.result.hit.z)
    assert.deepEqual(sample(), landing)
  }
})
