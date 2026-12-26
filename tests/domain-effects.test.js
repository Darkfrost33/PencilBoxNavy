import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createMatch, point } from '../src/game.js'
import { flashRecoil, SINK_DURATION, WAVE_CREST } from '../src/effects.js'
import { startRecon } from '../src/recon.js'
import { launch } from '../src/physics.js'
import { BattleCamera } from '../src/battle-camera.js'
import { domainFrame } from '../src/rendering/domain-effects.js'
import { BattleSession } from '../src/runtime/battle-session.js'
import { shotFeedback } from '../src/ui/shot-feedback.js'
import { DOMAIN_BREAK, DOMAIN_CLASH_END, DOMAIN_SOLO_END, DOMAIN_REDUCED_END, DOMAIN_FADE } from '../src/domain-timing.js'

test('a clash outlives both fields, holds through the break and clears before the next shot', () => {
  for (const reduced of [false, true]) {
    const g = createMatch([0, 0], false)
    const s = new BattleSession(g, { reduced })
    g.boats.forEach(b => b.energy = 87.5)
    for (const clash of [false, true]) {
      const turn = g.turn
      assert.ok(s.shoot(0, .55))
      const end = reduced ? DOMAIN_REDUCED_END : clash ? DOMAIN_CLASH_END : DOMAIN_SOLO_END
      let last = -1
      for (let i = 0; i < 240 && g.turn === turn; i++) {
        s.update(.025)
        if (!s.flight?.expansion) continue
        const view = domainFrame(g, s.flight, reduced)
        if (view.expansion === null) continue
        assert.equal(view.clash, clash)
        assert.equal(view.ending, null)
        assert.deepEqual(view.participants.map(b => b.side), clash ? [0, 1] : [0])
        assert.equal(view.owners.length, clash ? 0 : 1)
        assert.ok(view.expansion > last && view.expansion < end)
        last = view.expansion
      }
      assert.ok(last >= end - .04)
      if (!reduced && clash) assert.ok(last > DOMAIN_BREAK)
      assert.notEqual(g.turn, turn)
      assert.equal(s.flight, null)
      assert.deepEqual(domainFrame(g, s.flight).participants, [])
    }
  }
})

test('the final shot of a domain fades once at impact without delaying the second barrel', () => {
  for (const reduced of [false, true]) {
    const g = createMatch([3, 0], false)
    const s = new BattleSession(g, { reduced })
    const shooter = g.boats[0]
    Object.assign(shooter, { domainUntil: 2, domainShots: 1 })
    assert.ok(s.shoot(0, .55))
    let last = -1, end
    for (let i = 0; i < 240 && !g.followUp; i++) {
      s.update(.025)
      const f = s.flight
      if (!f) continue
      const frame = domainFrame(g, f, reduced)
      if (!f.domainEnd) {
        assert.equal(frame.ending, null)
        assert.deepEqual(frame.owners, [shooter])
        continue
      }
      end ??= f.domainEnd
      assert.equal(f.domainEnd, end)
      assert.equal(shooter.domainUntil, 0)
      assert.deepEqual(frame.owners, [])
      if (frame.ending) {
        assert.equal(frame.ending.boat, shooter)
        assert.ok(frame.ending.elapsed > last)
        last = frame.ending.elapsed
      }
    }
    assert.ok(last >= DOMAIN_FADE - .04 && last < DOMAIN_FADE)
    assert.equal(g.gun, 1)
    assert.equal(domainFrame(g, s.flight).ending, null)
    assert.ok(s.shoot(0, .55))
    for (let i = 0; i < 240 && g.turn === 0; i++) {
      s.update(.025)
      assert.equal(domainFrame(g, s.flight).ending, null)
    }
    assert.equal(g.turn, 1)
  }
})

test('timeouts use the last working barrel, without disclosing hidden boats or replaying the seal', () => {
  const g = createMatch([3, 0], false)
  const a = g.boats[0]
  startRecon(g, 123, { sight: 2, shellSight: 1, flareShots: 1 })
  Object.assign(a, { domainUntil: 1, domainShots: 2, disabled: [1] })
  const s = new BattleSession(g)
  assert.ok(s.shoot(0, .55))
  let ending
  for (let n = 0; n < 200 && g.turn === 0; n++) {
    s.update(.025)
    const frame = domainFrame(g, s.flight)
    if (s.flight?.domainEnd) {
      assert.equal(a.domainShots, 2)
      assert.deepEqual(frame.owners, [])
      ending ??= frame.ending
    }
  }
  assert.equal(ending.boat, a)
  assert.equal(a.domainShots, 0)
  assert.equal(g.turn, 1)
  const f = { domainEnd: { side: 1, time: 0 }, elapsed: .42 }
  assert.equal(domainFrame(g, f).ending, null)
})

test('a hidden counter never reveals the missing portrait or its position', () => {
  const g = createMatch([0, 1])
  startRecon(g, 321, { sight: 2, shellSight: 1, flareShots: 1 })
  const f = { elapsed: 1, expansion: { time: .4, participants: [1, 0] } }
  const frame = domainFrame(g, f)
  assert.deepEqual(frame.participants, [])
  assert.equal(frame.clash, false)
  assert.equal(frame.expansion, null)
})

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

test('a knockout gives the banner to the domain once, even after the wave has faded', () => {
  const g = createMatch([0, 0, 0], false)
  g.boats[2].hp = 0
  for (const reduce of [false, true]) {
    const burst = { hidden: true }
    const feedback = shotFeedback({ g, ids: { burst }, reduce }, [], {})
    feedback.launch()
    const f = {
      result: { fall: 'out', victim: 2, damage: 43 }, sinking: true,
      blackFlash: { age: 1.3 }, expansion: { time: 1, participants: [0] },
    }
    for (const age of [0, .5, .95, 1.5, 2.4]) {
      f.elapsed = 1 + age
      feedback.score(f, age)
      assert.equal(burst.hidden, age >= .95)
      const cue = domainFrame(g, f, reduce)
      if (age === .5) assert.ok(cue.expansion < 0)
      if (age === .95) assert.ok(cue.expansion > 0)
      if (age === 2.4) assert.equal(cue.expansion, null)
    }
  }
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
    // A long sinking animation can continue after the strip disappears.
    assert.deepEqual(frame(null), wide)
  }
})
