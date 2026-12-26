import { test } from 'node:test'
import assert from 'node:assert/strict'
import { advance } from '../src/effects.js'
import { RAD, active, bearing, createMatch, target } from '../src/game.js'
import { launch } from '../src/physics.js'
import { HERO } from '../src/roster.js'
import { startRecon } from '../src/recon.js'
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

test('the camera frames both ends of a late reversal and returns to the actual impact', () => {
  const g = createMatch([0, 1], false, [HERO, HERO])
  g.shotSeed = .39
  g.domain = { target: 1, guaranteed: true }
  active(g).angle += bearing(active(g), target(g), 0)
  const f = launch(g, .91, true, middle)
  const { start, origin, end } = f.guidance
  f.tick(start + .01)
  const bend = frame(f)
  assert.ok(Math.abs(bend.x - (origin.x + end.x) / 2) < .01)
  f.tick(.2)
  assert.ok(distance(bend, frame(f)) < .01)
  assert.ok(distance(bend, f.ball.position) > 1)
  const hit = f.tick(3)
  assert.ok(distance(frame(f), hit.hit) < 1e-8)
})

test('the mist uses only the launch arc and live shell until a real impact', () => {
  const g = startRecon(createMatch(), 0, { sight: 2, shellSight: 1, flareShots: 2 })
  g.shotSeed = .5
  const before = structuredClone(g.recon)
  const f = launch(g, .88, false)
  assert.equal(f.track.hit, undefined)
  assert.ok(f.track.time > 0 && f.track.range > 0)
  f.tick(f.track.time / 2)
  assert.ok(!f.result)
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
