import { test } from 'node:test'
import assert from 'node:assert/strict'
import practice from '../data/practice.json' with { type: 'json' }
import { advance } from '../src/effects.js'
import { RAD, active, arenaAim, bearing, createMatch, createMatchFromSpec, target } from '../src/game.js'
import { wind } from '../src/grounds.js'
import { launch } from '../src/physics.js'
import { HERO } from '../src/roster.js'
import { STAGES, cupLoadout, previewSeason, schoolMatch } from '../src/season.js'
import { shotFrame } from '../src/shot-camera.js'

const desk = Object.freeze({ x: 0, y: .4, z: 0, height: 18 })
const frame = (f) => shotFrame(f, desk, 16 / 9)
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
const middle = () => .5

test('a centred duel waits for the shell instead of panning backwards to either shooter', () => {
  for (const direction of [1, -1]) {
    const g = createMatch()
    g.shotSeed = .3
    g.turn = direction === 1 ? 0 : 1
    active(g).angle = (g.turn * 180 + 25) * RAD
    const start = { x: -.5 * direction, y: .3, z: -direction, height: 16.9 }
    const f = launch(g, .61, true, middle)
    while (!f.result && f.elapsed < 3) {
      f.tick(1 / 60)
      const c = shotFrame(f, start, 1.5)
      if (f.elapsed < .35) {
        assert.equal(c.x, start.x)
        assert.equal(c.z, start.z)
      }
      assert.ok((c.x - start.x) * direction >= -.03)
    }
    const end = shotFrame(f, start, 1.5)
    assert.ok((end.x - start.x) * direction > 4)
    assert.ok(distance(end, f.result.hit) < 1e-8)
  }
})

test('ocean framing opens around the live arc and holds the splash on either screen', () => {
  const g = createMatchFromSpec(practice.world)
  const b = active(g)
  const { angle, power } = arenaAim(b, target(g), g.gun, wind(g))
  b.angle += angle
  g.shotSeed = .5
  const f = launch(g, power, true, middle)
  const desktop = { ...desk, x: b.x, z: b.z }
  const phone = { ...desktop, height: 34 }
  assert.deepEqual(shotFrame(f, desktop, 1.7), desktop)
  assert.deepEqual(shotFrame(f, phone, .46), phone)
  f.tick(f.track.time / 2)
  for (const [start, aspect, min, max] of [[desktop, 1.7, 36, 52], [phone, .46, 54, 60]]) {
    const c = shotFrame(f, start, aspect)
    assert.ok(c.height >= min && c.height <= max)
    assert.ok(distance(c, f.ball.position) < c.height * .2)
    assert.deepEqual(shotFrame(f, start, aspect), c)
  }
  const hit = f.tick(3)
  assert.equal(f.impactTime, f.track.time)
  assert.ok(hit.damage)
  for (const [start, aspect] of [[desktop, 1.7], [phone, .46]]) {
    const c = shotFrame(f, start, aspect)
    assert.ok(distance(c, hit.hit) < 1e-8 && c.height < start.height)
    f.tick(.5)
    assert.deepEqual(shotFrame(f, start, aspect), c)
  }
})

test('clear misses, gaps and cover finish on the actual landing even without a slow-motion cut', () => {
  for (const [map, power, part] of [[0, .12, 'desk'], [1, .38, 'gap'], [2, .6, 'cover']]) {
    const g = createMatch()
    g.map = map
    g.shotSeed = .5
    active(g).angle = 22 * RAD
    const f = launch(g, power, true, middle)
    assert.equal(f.cinema, undefined)
    f.tick(f.track.time * .46)
    assert.ok(frame(f).height > desk.height && frame(f).height < desk.height * 1.2)
    const r = f.tick(3)
    assert.equal(r.part, part)
    assert.equal(r.damage, 0)
    assert.ok(distance(frame(f), r.hit) < 1e-8)
  }
})

test('a heavy ruler contact holds through hit stop, the physical drop and the score', () => {
  const g = createMatch([0, 1], false)
  active(g).angle = 23 * RAD
  g.shotSeed = .3
  const f = launch(g, .59, true, middle)
  const original = launch(g, .59, false)
  while (!f.result && f.elapsed < 3) advance(f, 1 / 60, false)
  const frozen = frame(f)
  assert.ok(f.fallen && !f.resolved)
  advance(f, .08, false)
  assert.deepEqual(frame(f), frozen)
  advance(f, 2, false)
  assert.ok(f.resolved && f.result.fall)
  assert.deepEqual(f.result, original.tick(4))
  assert.ok(distance(frame(f), f.result.hit) < 1e-8)
  assert.ok(frame(f).height < frozen.height)
})

test('a shield catching the central pellet does not divert the camera from the main impact', () => {
  const g = createMatch([0, 1], false, [HERO, HERO], [4, 0])
  g.shotSeed = .3
  g.shieldTime = 2.2
  target(g).shield = 1
  active(g).angle += bearing(active(g), target(g), 0)
  const f = launch(g, .74, true, middle)
  f.tick(.93)
  assert.equal(f.contacts[0].part, 'shield')
  assert.notEqual(f.track.pellet, f.contacts[0].pellet)
  const primary = f.balls[f.track.pellet].position
  // The shell sits slightly above centre so there's still water in view.
  assert.equal(frame(f).x, primary.x)
  assert.equal(frame(f).z, primary.z)
  f.tick(.29)
  const main = f.contacts.find((r) => r.pellet === f.track.pellet)
  assert.ok(main.damage && !f.result)
  assert.ok(distance(frame(f), main.hit) < .1)
  assert.equal(f.tick(1).pellet, main.pellet)
  assert.ok(distance(frame(f), main.hit) < 1e-8)
})

test('a bunny hop and a struck pencil change course without a cut or early landing', () => {
  for (const [map, ammo, power, event] of [[0, 3, .69, 'rabbit'], [4, 0, .49, 'relay']]) {
    const g = createMatch([0, 1], false, [0, 1], [ammo, 0], map)
    g.shotSeed = .3
    active(g).angle = 23 * RAD
    const f = launch(g, power, true, middle)
    let previous = frame(f)
    while (!f.result && f.elapsed < 4) {
      f.tick(1 / 60)
      const current = frame(f)
      assert.ok(distance(previous, current) < .75)
      previous = current
    }
    assert.ok(f[event])
    assert.ok(f.impactTime > (f[event].time ?? f[event].start))
    assert.ok(distance(frame(f), f.result.hit) < 1e-8)
  }
})

test('the mist uses only the launch arc and live shell until a real impact', () => {
  const run = previewSeason(STAGES.length)
  run.cup = cupLoadout(run)
  const g = schoolMatch(run, 'sumi')
  g.shotSeed = .5
  const before = structuredClone(g.recon)
  const f = launch(g, .88, false)
  assert.equal(f.track.hit, undefined)
  assert.ok(f.track.time > 2 && f.track.range > 60)
  f.tick(1.25)
  const blind = new Proxy(f, {
    get(f, key) {
      assert.ok(!['target', 'opponents', 'naval'].includes(key))
      return f[key]
    },
  })
  assert.ok(distance(frame(blind), f.ball.position) < 8)
  const r = f.tick(4)
  assert.ok(distance(frame(blind), r.hit) < 1e-8)
  assert.deepEqual(g.recon, before)
})
