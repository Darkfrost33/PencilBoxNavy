import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  createMatch,
  FLEET,
  RAD,
  active,
  target,
  legal,
  propose,
  accept,
  finishShot,
  velocity,
} from '../src/game.js'
import { CLASS, HERO } from '../src/roster.js'
import {
  ROUTE,
  rookie,
  schoolMatch,
  validSeason,
  balance,
  graduate,
  unlocked,
  readSeason,
  saveSeason,
} from '../src/season.js'
import { mapFor, MAPS } from '../src/grounds.js'
import { Flight, launch } from '../src/physics.js'

test('rookie starts neutral, upgrades stack with exactly one earned classmate perk', () => {
  const s = rookie()
  assert.equal(balance(s), 0)
  const b = active(schoolMatch(s))
  assert.equal(b.pilot, HERO)
  for (const field of ['hp', 'turn', 'speed']) assert.equal(b[field], FLEET[0][field])
  assert.equal(b.perk.hit, 1)
  assert.equal(b.perk.pace, undefined)
  assert.ok(!validSeason({ ...s, trait: 0 }))
  assert.ok(!validSeason({ ...s, levels: [1, 0, 0, 0] }))
  s.cleared = 12
  s.levels = [1, 3, 4, 4]
  for (let i = 0; i < 12; i++) {
    s.trait = i
    const hero = active(schoolMatch(s, 11))
    assert.equal(hero.perk.trait, CLASS[i].trait)
    assert.equal(hero.max, 106 + (CLASS[i].hp || 0))
    assert.equal(hero.speed, FLEET[0].speed * (1.32 * (CLASS[i].stride || 1)))
    assert.equal(hero.turn, FLEET[0].turn * (1.4 * (CLASS[i].steering || 1)))
    assert.equal(hero.perk.hit, (CLASS[i].hit || 1) * 1.15)
    assert.equal(hero.perk.launch, CLASS[i].launch)
    assert.equal(hero.perk.guard, CLASS[i].guard)
  }
})
test('all stages allow every starting hull and change scenery at least every two matches', () => {
  assert.equal(ROUTE.length, CLASS.length)
  assert.equal(new Set(ROUTE.map((r) => r.map)).size, MAPS.length)
  for (let i = 0; i < 12; i++) {
    if (i >= 2) assert.ok(ROUTE[i - 1].map !== ROUTE[i].map || ROUTE[i - 2].map !== ROUTE[i].map)
    for (const hull of FLEET.keys()) {
      const g = schoolMatch({ ...rookie(), hull }, i)
      for (const side of [0, 1]) assert.equal(legal(g.boats[side], g.boats[1 - side], mapFor(g)), '')
    }
  }
})
test('complete a 12-stage campaign via real rigid-body hits and grant each reward just once', () => {
  // Recorded legal opening shots. The seventh and eighth require a change of lane.
  const shots = [
    [0, 21.22, 0, 752],
    [0, 12.56, 0, 620],
    [0, 13.49, 0, 858],
    [0, 6.12, 0, 686],
    [0, 16.92, 1, 832],
    [0, 8.32, 1, 832],
    [2, 21.19, 0, 805],
    [-1, 18.07, 0, 818],
    [0, 12.26, 0, 832],
    [0, 24.69, 0, 779],
    [0, 12.28, 1, 1003],
    [0, 17.04, 1, 858],
  ]
  const s = rookie()
  for (const [i, [dz, angle, arc, ms]] of shots.entries()) {
    const g = schoolMatch(s)
    assert.equal(g.stage, i)
    assert.ok(!graduate(s, g))
    assert.ok(accept(g, propose(g, 'move', { dz })))
    assert.ok(accept(g, propose(g, 'aim', { angle: angle * RAD - active(g).angle })))
    active(g).arc = arc
    const r = new Flight(g, ms / 1320).tick(3.5)
    assert.ok(r.fall, 'stage ' + (i + 1) + ' ' + r.text)
    target(g).hp -= r.damage
    finishShot(g)
    assert.equal(g.phase, 'over')
    assert.ok(graduate(s, g))
    assert.ok(!graduate(s, g))
    assert.equal(balance(s), i + 1)
    assert.ok(unlocked(s).includes(ROUTE[i].pilot))
    assert.ok(validSeason(s))
  }
  assert.equal(new Set(unlocked(s)).size, 12)
})
test('losing and replaying cannot grant an upgrade, malformed saves safely reset', (t) => {
  let raw
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: () => raw, setItem: (_, v) => (raw = v) },
  })
  t.after(() =>
    old ? Object.defineProperty(globalThis, 'localStorage', old) : delete globalThis.localStorage,
  )
  const s = { ...rookie(), cleared: 3, levels: [0, 2, 0, 1], trait: 9 }
  saveSeason(s)
  assert.deepEqual(readSeason(), s)
  const g = schoolMatch(s)
  g.turn = 1
  target(g).hp = 0
  finishShot(g)
  assert.equal(graduate(s, g), false)
  const replay = schoolMatch(s, 0)
  target(replay).hp = 0
  finishShot(replay)
  assert.equal(graduate(s, replay), false)
  for (const bad of [
    '???',
    JSON.stringify({ ...s, cleared: 13 }),
    JSON.stringify({ ...s, trait: 11 }),
    JSON.stringify({ ...s, levels: [4, 0, 0, 0] }),
  ]) {
    raw = bad
    assert.deepEqual(readSeason(), rookie())
  }
})
test('cover absorbs a low or standard shot, a lob with the same heading and power clears it', () => {
  const g = createMatch()
  g.map = 2
  active(g).angle = 22 * RAD
  const speeds = []
  for (let arc of [2, 0, 1]) {
    active(g).arc = arc
    speeds.push(velocity(0.63, active(g)).up)
    const f = launch(g, 0.63, true, () => 0),
      r = f.tick(4)
    if (arc === 1) {
      assert.equal(r.part, 'ruler')
      assert.ok(r.damage > 0)
    } else {
      assert.equal(r.part, 'cover')
      assert.equal(r.damage, 0)
      assert.equal(f.cinema, undefined)
    }
  }
  assert.ok(speeds[0] < speeds[1] && speeds[1] < speeds[2])
})
test('split desks reject movement, gap shots miss completely and stationery blocks path', () => {
  const g = createMatch()
  g.map = 1
  const a = propose(g, 'move', { dx: 4.1 })
  assert.match(a.issue, /桌缝/)
  assert.equal(accept(g, a), false)
  active(g).angle = 22 * RAD
  const r = new Flight(g, 0.38).tick(4)
  assert.equal(r.part, 'gap')
  assert.equal(r.damage, 0)
  g.map = 2
  assert.match(propose(g, 'move', { dx: 4, dz: -1 }).issue, /书堆/)
  g.map = 3
  assert.match(propose(g, 'move', { dx: 4, dz: -2.4 }).issue, /笔筒/)
  assert.equal(g.ap, 6)
})

test('opponents can sidestep a pencil tower using real AP, or lob when the wall stays in the way', async () => {
  const { cpuPlan, cpuArc } = await import('../src/tactics.js')
  for (const i of [4, 6, 7]) {
    const g = schoolMatch(rookie(), i)
    g.turn = 1
    assert.equal(cpuArc(g), 1)
    const p = cpuPlan(g, () => 0.5)
    assert.ok(accept(g, p.move))
    assert.ok(accept(g, propose(g, 'aim', { angle: p.angle })))
    assert.ok(g.ap >= 0 && g.ap < 6)
    assert.equal(cpuArc(g), i === 4 ? 1 : 0)
  }
})
