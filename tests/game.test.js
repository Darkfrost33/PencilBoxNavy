import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  FLEET,
  RAD,
  AP,
  active,
  target,
  createMatch,
  finishShot,
  propose,
  accept,
  point,
  local,
  legal,
  plan,
  estimate,
  gauge,
  lever,
  leverPoint,
  loadHeight,
  setSlide,
  velocity,
  muzzle,
  pivot,
  distance,
  rangeClass,
  bearing,
  snapshot,
  restore,
  multiplier,
} from '../src/game.js'
import { advance, HEAVY, closeup } from '../src/effects.js'
import { shotBonus, AMMO, CLASS } from '../src/roster.js'
import { Flight, assess } from '../src/physics.js'

function trial(angle, power, dt = 1 / 60) {
  const g = createMatch()
  active(g).angle = angle * RAD
  const flight = new Flight(g, power)
  for (let t = 0; t < 3; t += dt) {
    const result = flight.tick(dt)
    if (result) return { result, flight, g }
  }
  assert.fail('The eraser did not land')
}
test('all hull pairings fit the desk, with reversible local coordinates', () => {
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) {
      const g = createMatch([i, j])
      for (const b of g.boats) {
        assert.equal(legal(b, g.boats[1 - b.side]), '')
        const p = local(b, point(b, 1.25, -0.71))
        assert.ok(Math.abs(p.x - 1.25) < 1e-6 && Math.abs(p.z + 0.71) < 1e-6)
      }
    }
})
test('light boats move and turn farther for the same AP, and AP never goes negative', () => {
  const distances = [],
    turns = []
  for (const i of [1, 0, 2]) {
    const g = createMatch([i, 0]),
      start = { ...active(g) }
    accept(g, propose(g, 'move', { dz: -start.speed }))
    const b = active(g)
    distances.push(Math.hypot(b.x - start.x, b.z - start.z))
    accept(g, propose(g, 'aim', { angle: b.turn * RAD }))
    turns.push(b.angle - start.angle)
    assert.equal(g.ap, AP - 2)
    accept(g, propose(g, 'aim', { angle: b.turn * RAD * 4 }))
    assert.equal(g.ap, 0)
    const last = { ...b }
    assert.ok(!accept(g, propose(g, 'move', { dz: 0.1 })))
    assert.deepEqual(b, last)
  }
  for (const values of [turns, distances]) assert.ok(values[0] < values[1] && values[1] < values[2])
})
test('a blocked move spends nothing and cannot overlap the other boat', () => {
  const g = createMatch(),
    b = active(g)
  Object.assign(b, { x: 10.82, z: 0, angle: 0 })
  assert.ok(propose(g, 'move', { dx: 0.24 }).issue)
  assert.equal(g.ap, AP)
  assert.ok(legal({ ...b, ...target(g) }, target(g)))
})
test('both guns fire before handoff, with a fixed hull between shots', () => {
  const g = createMatch([3, 0], false)
  accept(g, propose(g, 'aim', { angle: 0.15 }))
  const a = active(g).angle,
    ap = g.ap
  finishShot(g)
  assert.equal(g.turn, 0)
  assert.equal(g.gun, 1)
  assert.ok(!accept(g, propose(g, 'aim', { angle: -0.5 })))
  assert.equal(active(g).angle, a)
  assert.equal(g.ap, ap)
  finishShot(g)
  assert.equal(g.gun, 0)
  assert.equal(g.ap, AP)
  assert.equal(g.turn, 1)
  finishShot(g)
  assert.equal(g.round, 2)
  target(g).hp = 0
  finishShot(g)
  assert.equal(g.phase, 'over')
  assert.equal(g.turn, 0)
})
test('the strength gauge reverses at each end', () => {
  assert.equal(gauge(0), 0)
  assert.equal(gauge(0.66), 0.5)
  assert.equal(gauge(1.32), 1)
  assert.equal(gauge(2.64), 0)
  assert.ok(Math.abs(gauge(1.98) - 0.5) < 1e-7)
})
test('a ruler may be adjusted without moving the case and is reversible', () => {
  const g = createMatch(),
    before = snapshot(g)
  const p = propose(g, 'ruler', { value: 0.75 })
  assert.deepEqual(snapshot(g), before)
  assert.ok(accept(g, p))
  assert.deepEqual(snapshot(g), { ...before, extensions: [0.75], ap: 5.75 })
  restore(g, p.from)
  assert.deepEqual(snapshot(g), before)
})
test('normal hits can end a match without dislodging a ruler', () => {
  const g = createMatch([0, 1], false)
  while (g.phase !== 'over' && g.round < 12) {
    const damage = new Flight(g, g.turn ? 0.04 : 0.67).tick(2).damage
    target(g).hp -= damage
    finishShot(g)
  }
  assert.equal(g.phase, 'over')
  assert.equal(g.turn, 0)
  assert.equal(target(g).hp, 0)
  assert.ok(g.round > 1)
})
test('near misses, hull, fulcrum and balanced ruler damage are graded', () => {
  const b = target(createMatch())
  const hit = (part, x, z) => assess(b, part, 0, point(b, x, z), { x: 0, y: -4, z: 0 }).damage
  const v = [
    hit('desk', 5.3, 0),
    hit('desk', 4.2, 0),
    hit('hull', 1.19, 1),
    hit('hull', -0.26, -2.4),
    hit('ruler', 0, -2.7),
  ]
  assert.equal(v[0], 0)
  assert.deepEqual(
    v,
    [...v].sort((l, r) => l - r),
  )
  assert.ok(new Set(v).size === 5)
})
test('three shots in the same direction can knock out, rock or knock inward', () => {
  for (const [charge, expected] of [
    [0.59, 'out'],
    [0.63, ''],
    [0.69, 'in'],
  ]) {
    const { result, flight, g } = trial(23, charge)
    assert.equal(result.part, 'ruler')
    assert.equal(result.fall, expected)
    if (expected) {
      assert.equal(result.damage, target(g).hp)
      assert.ok(flight.fallen)
      assert.ok(flight.resolved)
      const q = local(target(g), flight.fallen.position)
      assert.equal(Math.abs(q.z) < target(g).d / 2, expected === 'in')
    } else assert.ok(result.damage < target(g).hp)
  }
})
test('fixed physics substeps keep the outcome stable across frame rates', () => {
  for (const [angle, power] of [
    [23, 0.59],
    [23, 0.69],
    [23, 0.63],
    [23, 0.7],
    [36, 0.05],
  ]) {
    const a = trial(angle, power, 1 / 144),
      b = trial(angle, power, 1 / 25)
    assert.equal(a.result.damage, b.result.damage)
    assert.equal(a.result.fall, b.result.fall)
    assert.deepEqual(a.result.hit, b.result.hit)
    assert.equal(a.flight.tick(1), a.result)
  }
})
test('all boats can make an AI turn and fire both minimum and maximum charge', () => {
  for (let i = 0; i < FLEET.length; i++)
    for (let j = 0; j < FLEET.length; j++) {
      const g = createMatch([i, j])
      g.turn = 1
      const a = plan(g, () => 0.5)
      accept(g, propose(g, 'aim', { angle: a.angle }))
      for (let k = 0; k < active(g).guns.length; k++) {
        g.gun = k
        for (const p of [0, estimate(g, () => 0.5), 1]) {
          const f = new Flight(g, p),
            r = f.tick(3.2)
          assert.ok(Number.isFinite(r.damage))
          assert.ok(r.damage >= 0 && r.damage <= target(g).hp)
          assert.ok(f.ball.velocity.length() < 3.2)
        }
      }
    }
})

test('each eraser starts below the lip, inside an open well, then lifts clear', () => {
  for (let i = 0; i < 4; i++) {
    const b = active(createMatch([i, 0])),
      r = lever(b)
    assert.ok(r.inside > r.outside)
    for (let j = 0; j < b.guns.length; j++) {
      const p = leverPoint(b, j, r.seat, loadHeight(b, j), r.tilt)
      const inside = local(b, p)
      assert.ok(Math.abs(inside.z) < b.d / 2 - 0.38)
      assert.ok(p.y < b.h && p.y > 0.39)
      assert.ok(muzzle(b, j).y > pivot(b, j).y)
      assert.deepEqual(muzzle(b, j), leverPoint(b, j, r.seat, loadHeight(b, j), r.lift))
    }
  }
})
test('normal openings have more than twice the old range', () => {
  const start = distance(createMatch()),
    old = Math.hypot(6.62, 4)
  assert.ok(start > old * 2 && start < old * 3)
  assert.equal(rangeClass(start), '远距')
})
test('only an affordable, confirmed drag commits the final displacement', () => {
  const g = createMatch(),
    b = active(g),
    from = snapshot(g)
  propose(g, 'move', { dx: 3 })
  const p = propose(g, 'move', { dx: b.speed })
  assert.deepEqual(snapshot(g), from)
  assert.ok(accept(g, p))
  assert.ok(Math.abs(g.ap - 5) < 1e-6)
  restore(g, p.from)
  assert.deepEqual(snapshot(g), from)
  const a = bearing(from, target(g), b.guns[0])
  assert.ok(accept(g, propose(g, 'aim', { angle: a })))
  assert.ok(Math.abs(local(b, target(g)).x - b.guns[0]) < 1e-6)
})
test('red previews cancel in full, with no forced partial action', () => {
  const g = createMatch()
  g.ap = 0.09
  const from = snapshot(g)
  for (const [mode, args] of [
    ['ruler', { value: 1 }],
    ['move', { dx: 2 }],
    ['aim', { angle: 0.3 }],
  ]) {
    const p = propose(g, mode, args)
    assert.equal(p.issue, '行动力不足')
    assert.ok(!accept(g, p))
    assert.deepEqual(snapshot(g), from)
  }
  assert.ok(accept(g, propose(g, 'ruler', { value: 0.59 })))
  assert.equal(g.ap, 0)
})
test('moving closer increases actual hit tolerance, while distant shots hit harder', () => {
  const sweep = (d) => {
    const g = createMatch()
    Object.assign(active(g), { angle: 0, x: -d / 2, z: 0 })
    Object.assign(target(g), { angle: Math.PI, x: d / 2, z: 0 })
    active(g).z = 0.97
    const damage = []
    for (let i = 0; i <= 100; i++) {
      const f = new Flight(g, i / 100)
      let r
      while (!r && f.elapsed < 2.9) r = f.tick(0.05)
      assert.ok(r)
      if (r.part === 'hull') damage.push(r.damage)
    }
    return { hits: damage.length, peak: Math.max(...damage) }
  }
  const close = sweep(8.5),
    far = sweep(17)
  assert.ok(close.hits > far.hits * 1.3)
  assert.ok(far.peak > close.peak * 1.3)
  assert.ok(multiplier(17, 0.76) > multiplier(17, 0.62))
  assert.ok(multiplier(17, 0.62) > multiplier(5, 1))
})
test('a full charge away from the table edge still lands and ends the turn', () => {
  const g = createMatch()
  Object.assign(active(g), { x: 10.6, z: 4, angle: 0 })
  assert.equal(legal(active(g), target(g)), '')
  const f = new Flight(g, 1)
  const result = f.tick(2.4)
  assert.equal(result.part, 'desk')
  assert.equal(result.damage, 0)
  assert.ok(result.hit.x > 40)
})
test('every loaded lever lies along the long axis and slides through the same short-edge pivot', () => {
  for (const spec of FLEET) {
    const g = createMatch([spec.art, 1])
    const b = active(g)
    for (let j = 0; j < b.guns.length; j++) {
      g.gun = j
      const start = pivot(b, j),
        rest = lever(b, j)
      for (const val of [0, 0.35, 0.7, 1]) {
        assert.ok(setSlide(g, val))
        const arm = lever(b, j),
          lip = local(b, start)
        assert.deepEqual(start, pivot(b, j))
        assert.ok(Math.abs(arm.inside + arm.outside - rest.length) < 1e-8)
        assert.ok(Math.abs(lip.z + b.d / 2) < 0.1)
        assert.ok(arm.length > b.w / b.guns.length)
        const end = local(b, leverPoint(b, j, -arm.outside, 0, arm.tilt))
        assert.ok(Math.abs(end.x - b.guns[j]) < 1e-7 && end.z < -b.d / 2)
        assert.ok(leverPoint(b, j, -arm.outside, 0, arm.lift).y > 0.05)
      }
    }
  }
})
test('the two launchers keep independent settings, with a fixed slide once charging begins', () => {
  const g = createMatch([3, 1])
  setSlide(g, 0.17)
  finishShot(g)
  setSlide(g, 0.93)
  g.phase = 'charge'
  assert.equal(setSlide(g, 0), false)
  assert.deepEqual(active(g).extensions, [0.17, 0.93])
  assert.equal(g.ap, AP - 0.76)
})
test('real landings get closer and direct hits get stronger when more ruler protrudes', () => {
  const measure = (type, x) => {
    const g = createMatch([0, 1], false, [0, 1], [type, 0])
    const b = active(g),
      t = target(g)
    b.angle = Math.PI / 2
    setSlide(g, x)
    const r = new Flight(g, 0.68).tick(3.5)
    assert.equal(r.part, 'desk')
    const damage = assess(t, 'hull', 0, point(t, 0, -1.6), { x: 0, y: -4, z: 0 }, 14, 0.68, b).damage
    return { distance: Math.hypot(r.hit.x - b.x, r.hit.z - b.z), damage }
  }
  for (let i = 0; i < AMMO.length; i++) {
    const inside = measure(i, 0),
      mid = measure(i, 0.5),
      outside = measure(i, 1)
    assert.ok(inside.distance > mid.distance && mid.distance > outside.distance)
    assert.ok(inside.damage < mid.damage && mid.damage < outside.damage)
  }
  const standard = measure(0, 0.5),
    heavy = measure(1, 0.5),
    ball = measure(2, 0.5)
  assert.ok(heavy.distance < standard.distance && heavy.damage > standard.damage)
  assert.ok(ball.distance > standard.distance && ball.damage < standard.damage)
})
test('the rabbit reaches farther on a near miss, without boosting its direct hit', () => {
  const g = createMatch(),
    b = active(g),
    t = target(g)
  const graze = () => assess(t, 'desk', 0, point(t, -t.w / 2 - 1.8, 0), { y: -3 }, 10, 0.55, b).damage
  const standard = shotBonus(b, 0, 0.55)
  assert.equal(graze(), 0)
  b.loads[0] = 3
  assert.ok(graze() > 0)
  assert.ok(shotBonus(b, 0, 0.55) < standard)
})
test('all twelve portraits have a working gameplay effect', () => {
  assert.equal(new Set(CLASS.map((p) => p.name)).size, 12)
  const marine = (i, ammo = 0) => active(createMatch([0, 0], true, [i, 1], [ammo, 0]))
  const plain = marine(4)
  assert.ok(gauge(0.66, marine(0)) < gauge(0.66, plain))
  assert.ok(shotBonus(marine(1), 0, 0.6) > shotBonus(plain, 0, 0.6))
  assert.ok(marine(2).turn > plain.turn)
  assert.equal(marine(3).max, plain.hp + 15)
  assert.ok(marine(4).speed > marine(0).speed)
  assert.ok(velocity(0.5, marine(5)).flat > velocity(0.5, plain).flat)
  assert.ok(shotBonus(marine(6, 2), 0, 0.5) > shotBonus(marine(1, 2), 0, 0.5))
  assert.ok(shotBonus(marine(7), 0, 0.85) > shotBonus(marine(7), 0, 0.75))
  const strike = (b) =>
    assess(b, 'ruler', 0, point(b, 0, lever(b).lip + lever(b).inside * 0.95), { x: 0, y: -8.6, z: 0 })
  assert.ok(strike(plain).slip)
  assert.equal(strike(marine(8)).slip, '')
  const graze = (b) =>
    assess(plain, 'desk', 0, point(plain, plain.w / 2 + 1.65, 0), { y: -2 }, 10, 0.6, b).damage
  assert.ok(graze(marine(9)) > graze(plain))
  const teacher = marine(10)
  teacher.extensions[0] = 0.75
  plain.extensions[0] = 0.75
  assert.ok(shotBonus(teacher, 0, 0.5) > shotBonus(plain, 0, 0.5))
  assert.ok(strike(marine(11)).damage < strike(plain).damage)
})
test('maximum launch with the fastest combination still resolves offscreen', () => {
  const g = createMatch([0, 1], true, [5, 1], [2, 0])
  const b = active(g)
  Object.assign(b, { x: 11.3, z: 5, angle: 0 })
  assert.ok(setSlide(g, 0))
  const f = new Flight(g, 1)
  assert.equal(f.tick(4).part, 'desk')
  assert.ok(f.result.hit.x > 66)
})
test('miss, graze and regular damage stay at normal speed with a fixed camera', () => {
  for (const power of [0.1, 0.56, 0.67]) {
    const f = new Flight(createMatch(), power)
    for (let i = 0; i < 180; i++) {
      advance(f, 1 / 60, false)
      assert.equal(closeup(f), 0)
    }
    assert.ok(f.result.damage < HEAVY)
    assert.ok(Math.abs(f.elapsed - 3) < 0.006)
    assert.equal(f.fxAge, undefined)
  }
})
test('heavy hits freeze exactly on contact, then slow and return to the base view', () => {
  for (let p of [0.59, 0.63, 0.69]) {
    const g = createMatch()
    active(g).angle = 23 * RAD
    const f = new Flight(g, p)
    while (!f.result && f.elapsed < 3) advance(f, 0.065, false)
    assert.ok(f.result.damage >= HEAVY)
    assert.equal(f.elapsed, f.impactTime)
    advance(f, 0.092, false)
    assert.equal(f.elapsed, f.impactTime)
    advance(f, 0.21, false)
    assert.ok(closeup(f) > 0.99)
    assert.ok(f.elapsed - f.impactTime > 0.045 && f.elapsed - f.impactTime < 0.06)
    for (let i = 0; i < 34; i++) advance(f, 0.065, false)
    assert.equal(closeup(f), 0)
    const reduced = new Flight(g, p)
    for (let i = 0; i < 45; i++) advance(reduced, 0.065, true)
    assert.equal(reduced.fxAge, undefined)
    assert.equal(reduced.result.fall, f.result.fall)
  }
})
