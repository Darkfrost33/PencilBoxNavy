import { test } from 'node:test'
import assert from 'node:assert/strict'
import { active, applyImpact, bearing, createMatch, deckLocal, RAD, target } from '../src/game.js'
import { launch } from '../src/physics.js'
import { startRecon } from '../src/recon.js'
import { HERO } from '../src/roster.js'

function duel(ammo = 0, map = 0) {
  const g = createMatch([0, 1], false, [HERO, HERO], [ammo, 0], map)
  g.shotSeed = 0.3
  g.shieldTime = 2.2
  active(g).angle += bearing(active(g), target(g), 0)
  return g
}

test('a domain leaves genuine hits untouched, including either hop, side pellets, relay and ruler drops', () => {
  for (const [ammo, map, power, part, first] of [
    [0, 0, 0.56, 'ruler'], [0, 0, 0.73, 'hull'], [3, 0, 0.54, 'ruler', 'desk'],
    [3, 0, 0.66, 'desk', 'ruler'], [4, 0, 0.74, 'hull'], [0, 4, 0.49, 'relay'],
  ]) {
    const g = duel(ammo, map)
    if (ammo === 4) target(g).shield = 1
    if (map === 4) active(g).angle = 23 * RAD
    const plain = launch(g, power, false)
    g.domain = { guaranteed: true, target: 1 }
    const expanded = launch(g, power, true, () => 0.5)
    for (const f of [plain, expanded]) f.tick(0.25)
    assert.deepEqual(expanded.ball.position, plain.ball.position)
    const result = plain.tick(4)
    assert.equal(result.part, part)
    assert.equal(result.opening?.part, first)
    if (power === 0.56) assert.equal(result.fall, 'out')
    if (ammo === 4) assert.ok(result.breaks && result.pellet !== 0)
    assert.deepEqual(expanded.tick(4), result)
    assert.deepEqual(expanded.contacts, plain.contacts)
  }
})

test('only an uncontested domain bends misses over obstacles into an ordinary hull contact', () => {
  for (const [map, power, part] of [
    [0, 0.55, 'desk'], [1, 0.38, 'gap'], [2, 0.6, 'cover'], [0, 0.69, 'shield'], [7, 1, 'desk'],
  ]) {
    const g = duel(0, map)
    if (map === 1 || map === 2) active(g).angle = 22 * RAD
    if (part === 'shield') target(g).shield = 4
    if (map === 7) active(g).angle = Math.PI
    const plain = launch(g, power, false).tick(4)
    assert.equal(plain.part, part)
    g.domain = { guaranteed: false, target: 1 }
    assert.deepEqual(launch(g, power, true).tick(4), plain)
    g.domain.guaranteed = true
    const f = launch(g, power, false)
    let p = f.ball.position.clone()
    for (let i = 0; i < 450 && !f.result; i++) {
      f.tick(f.step)
      assert.ok(f.ball.position.distanceTo(p) < 0.28)
      p = f.ball.position.clone()
    }
    const hit = f.result
    assert.equal(hit.part, 'hull')
    assert.ok(hit.damage > 0 && !hit.fall && !hit.breaks)
    assert.ok(deckLocal(target(g), hit.hit).z > target(g).d / 3)
    const cinematic = launch(g, power, true, () => 0)
    assert.deepEqual(cinematic.tick(4), hit)
    assert.equal(cinematic.track.time, f.impactTime)
    const victim = target(g), hp = victim.hp
    applyImpact(g, hit)
    assert.equal(victim.hp, hp - hit.damage)
    if (part === 'shield') assert.equal(victim.shield, 4)
  }
})

test('a backward zero-power launch reaches the selected rival without granting a second guided bounce or salvo', () => {
  for (const ammo of [0, 1, 2, 3, 4]) {
    const g = createMatch([0, 0, 0, 3], false)
    active(g).loads[0] = ammo
    g.foe = 1
    g.shotSeed = 0.3
    g.domain = { guaranteed: true, target: 3 }
    g.boats[3].shield = 4
    active(g).angle += Math.PI + bearing(active(g), g.boats[3], 0)
    startRecon(g, 0, { sight: 2, shellSight: 1, flareShots: 2 })
    const chart = structuredClone(g.recon)
    const f = launch(g, 0, false)
    assert.equal(f.track.hit, undefined)
    const result = f.tick(4)
    const hit = result.opening ?? result
    assert.equal(hit.part, 'hull')
    assert.equal(hit.victim, 3)
    if (ammo === 3) assert.ok(f.rabbit.jumped && result.opening.damage > 0)
    if (ammo === 4) {
      assert.equal(f.contacts.length, 3)
      assert.equal(result.pellet, 0)
      assert.equal(result.hits, 1)
    }
    assert.deepEqual(g.recon, chart)
    assert.equal(g.boats[3].hp, g.boats[3].max)
  }
})
