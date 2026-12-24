import { HERO } from '../src/roster.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyImpact, createMatch, deckLocal, deckPoint, lever, leverPoint, lidSide, RAD } from '../src/game.js'
import { launch } from '../src/physics.js'
import { AMMO } from '../src/roster.js'

const match = (ammo, pilot = 6) => createMatch([0, 0], false, [pilot, HERO], [ammo, 0])

test('spread preserves pellet identity across contact order without granting a paint charge', () => {
  const g = match(4, HERO)
  const t = g.boats[1]
  const r = launch(g, .65).tick(5)
  assert.equal(t.ink, undefined)
  const hp = t.hp
  applyImpact(g, r)
  assert.equal(t.hp, hp - r.damage)
  assert.ok(!t.painted)
  assert.equal(t.ink.length, 3)
  assert.deepEqual(t.ink.map(s => s.color).sort(), [...AMMO[4].colors].sort())
  for (const c of r.pellets) {
    const spot = t.ink.find(s => s.color === AMMO[4].colors[c.pellet])
    if (c.part === 'ruler') {
      const arm = lever(t, c.index)
      assert.equal(spot.gun, c.index)
      const pos = leverPoint(t, c.index, arm.center + spot.z, spot.y, arm.tilt)
      assert.ok(Math.abs(pos.y - c.hit.y) < 1e-6)
    } else {
      const pos = deckLocal(t, c.hit)
      assert.equal(spot.x, pos.x)
      assert.equal(spot.z, pos.z)
    }
  }
  assert.ok(!launch(g, .65).tick(5).detonated)
})

test('a lid hit detonates on a different part and clears the old paint', () => {
  const g = match(0)
  const [b,t] = g.boats
  b.angle += .075
  applyImpact(g, launch(g, .71).tick(5))
  assert.ok(t.painted && t.ink[0].x > t.w / 2)
  b.angle -= .075
  const second = launch(g, .67).tick(5)
  assert.ok(deckLocal(t, second.hit).x < t.w / 2)
  assert.equal(second.extra, 18)
  applyImpact(g, second)
  assert.ok(!t.painted)
  assert.deepEqual(t.ink, [])
})

test('a three-hit volley detonates once and leaves only the new cosmetic spots', () => {
  const g = match(4)
  const t = g.boats[1]
  const r = launch(g, .65).tick(5)
  applyImpact(g, r)
  assert.ok(t.painted)
  const old = t.ink
  const next = launch(g, .65).tick(5)
  assert.equal(next.damage, r.damage + 18)
  applyImpact(g, next)
  assert.ok(!t.painted)
  assert.equal(t.ink.length, 3)
  assert.ok(t.ink.every(s => !old.includes(s)))
})

test('paint from desk splash follows the slope of an open lid', () => {
  const g = match(0)
  const t = g.boats[1]
  const hit = deckPoint(t, lidSide(t) * (t.w / 2 + .2), 0, 0)
  applyImpact(g, { part: 'desk', damage: 5, hit })
  assert.ok(Math.abs(t.ink[0].y - (t.h + .2 * Math.tan(t.lid * RAD))) < 1e-6)
})

test('splash footprint scales with ammunition and ignores blocked shots', () => {
  for (const [id, area] of [.22, .34, .2, .24, .075].entries()) {
    const g = match(id)
    const t = g.boats[1]
    const hit = { x:t.x, y:t.h, z:t.z }
    applyImpact(g, { part:'shield', damage:0, hit })
    assert.ok(!t.ink)
    applyImpact(g, { part:'hull', damage:5, hit, pellet:0 })
    assert.ok(Math.abs(Math.PI * t.ink[0].radius ** 2 / (t.w * t.d) - area) < 1e-6)
  }
})
