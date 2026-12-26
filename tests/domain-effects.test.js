import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createMatch, point } from '../src/game.js'
import { flashRecoil, SINK_DURATION, WAVE_CREST } from '../src/effects.js'
import { startRecon } from '../src/recon.js'
import { launch } from '../src/physics.js'
import { BattleCamera } from '../src/battle-camera.js'
import { domainFrame } from '../src/rendering/domain-effects.js'

test('colour contact precedes a six-frame silhouette at 60 Hz, with no flash in fog or reduced motion', () => {
  const g = createMatch([0, 1])
  const flash = { victim: 1, age: 0, hit: g.boats[1], incoming: { x: 11, y: -7, z: 0 } }
  const f = { result: { victim: 1, hit: flash.hit }, blackFlash: flash }
  for (let frame = 0; frame <= 10; frame++) {
    flash.age = frame / 60
    assert.equal(domainFrame(g, f).silhouette, frame >= 4 && frame < 10)
    assert.equal(domainFrame(g, f, true).silhouette, false)
    assert.equal(flashRecoil(g.boats[1], flash, 0).y > 0, frame === 10)
  }
  flash.age = .10
  assert.equal(domainFrame(g, f).silhouette, true)
  startRecon(g, 123, { sight: 2, shellSight: 1, flareShots: 1 })
  assert.equal(domainFrame(g, f).silhouette, false)
})

test('only the struck case recoils along the incoming pellet regardless of hull orientation', () => {
  for (const angle of [0, .73, Math.PI]) {
    const b = Object.freeze({ side: 1, angle, x: 0, z: 0 })
    for (const x of [-12, 12]) {
      const flash = { victim: 1, age: .26, incoming: { x, y: -9, z: 5 } }
      const pose = flashRecoil(b, flash, 0)
      const world = point(b, pose.x, pose.z)
      assert.ok(world.x * x > 0 && world.z > 0 && pose.y > 0)
      assert.ok(Math.abs(world.x * 5 - world.z * x) < 1e-10)
      assert.equal(flashRecoil({ ...b, side: 2 }, flash, 0), null)
    }
  }
})

test('the case and ship meet under the crest with or without slow motion', () => {
  const b = { side: 1, angle: Math.PI }
  const crest = SINK_DURATION * WAVE_CREST
  for (const age of [.32, .62]) {
    const flash = { victim: 1, age, incoming: { x: 8, y: -5, z: 0 } }
    const at = time => flashRecoil(b, flash, time)
    assert.ok(at(crest - .001).y < -1 && at(crest + .001).y < -1)
    assert.ok(at(crest + .15).y > at(crest).y)
    assert.equal(at(.5), null)
  }
})

test('only surviving, visible domain owners can contribute a boundary or a camera cue', () => {
  const g = createMatch([0, 1, 2, 3])
  g.boats.forEach(b => b.domainUntil = 2)
  const owners = () => domainFrame(g).owners.map(b => b.side)
  assert.deepEqual(owners(), [0, 1, 2, 3])
  g.boats[2].hp = 0
  g.boats[3].domainUntil = 0
  assert.deepEqual(owners(), [0, 1])
  startRecon(g, 321, { sight: 2, shellSight: 1, flareShots: 1 })
  g.turn = 1
  const flight = { elapsed: 1, expansion: { time: 1, participants: [0, 1] } }
  assert.deepEqual(owners(), [0])
  assert.equal(domainFrame(g, flight).expansion, null)
})

test('simultaneous flash and expansion use flight time and never replay on the next barrel', () => {
  const g = createMatch([3, 1])
  g.boats[0].domainUntil = 2
  const hit = { x: 4, y: .8, z: 2 }
  const f = { elapsed: 1.125, result: { hit }, blackFlash: { hit, age: .125 }, expansion: { time: 1, participants: [0] } }
  const first = domainFrame(g, f)
  assert.equal(first.flashAge, .125)
  assert.ok(first.expansion < 0)
  assert.deepEqual(domainFrame(g, f), first)
  f.elapsed += .5
  assert.equal(domainFrame(g, f).expansion, .375)
  g.gun = 1
  const second = domainFrame(g, { elapsed: .1 })
  assert.equal(second.flash, null)
  assert.equal(second.expansion, null)
  assert.deepEqual(second.owners, [g.boats[0]])
})

test('a visible expansion leaves the close-up once and respects static camera preferences', () => {
  const g = createMatch()
  g.shotSeed = .4
  const f = launch(g, .65, true, () => .5)
  f.tick(4)
  const overview = { x: 0, y: .35, z: .25, height: 21 }
  for (const [reduced, followShots] of [[false, true], [true, true], [false, false]]) {
    const camera = new BattleCamera()
    const frame = expansion => camera.update(g, overview, f, 1.6, 1 / 60, { reduced, followShots, overview, expansion })
    const initial = frame(null)
    assert.notDeepEqual(initial, overview)
    const wide = reduced || !followShots ? initial : overview
    assert.deepEqual(frame(.4), wide)
    assert.deepEqual(frame(1), wide)
  }
})
