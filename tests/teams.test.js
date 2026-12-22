import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  FLEET, accept, active, applyImpact, commitPosition, createMatch, createMatchFromSpec,
  ended, estimate, finishShot, isCPU, legal, lidSide, propose, rivals, target, winningTeam,
} from '../src/game.js'
import { compileHull } from '../src/fleet.js'
import { deskScale, layout, mapFor, mapSketch, MAPS } from '../src/grounds.js'
import { t } from '../src/i18n.js'
import { Flight } from '../src/physics.js'
import { cpuArc, cpuPlan } from '../src/tactics.js'

// Two teams share identical equipment. Only the assigned team determines allegiance.
const seats = Array.from({ length: 6 }, (_, i) => ({
  team: i % 2 ? 'red' : 'blue',
  pilot: 'qiu',
  hull: 'star',
  ammo: 'cube',
}))

test('match specs resolve IDs and reject unsupported seating, bad team order and unknown content', () => {
  const g = createMatchFromSpec({ seats, map: 'wind', cpu: false })
  assert.equal(mapFor(g).id, 'wind')
  assert.deepEqual(g.boats.map((b) => b.side), [0, 1, 2, 3, 4, 5])
  assert.deepEqual(g.boats.map((b) => b.team), seats.map((s) => s.team))
  assert.deepEqual(g.boats.map((b) => b.teamSlot), [0, 1, 0, 1, 0, 1])
  assert.deepEqual(g.boats.map(lidSide), [-1, 1, -1, 1, -1, 1])
  assert.deepEqual(rivals(g).map((b) => b.side), [1, 3, 5])
  assert.equal(winningTeam(g), undefined)
  assert.throws(() => createMatchFromSpec({ seats: seats.slice(1) }), /seat count/)
  assert.throws(() => createMatchFromSpec({ seats: [seats[1], ...seats.slice(1)] }), /team formation/)
  assert.throws(() => createMatchFromSpec({ seats, map: 'missing' }), /Unknown catalog ID/)
  for (const key of ['pilot', 'hull', 'ammo'])
    assert.throws(() => createMatchFromSpec({
      seats: [{ ...seats[0], [key]: 'missing' }, ...seats.slice(1)],
    }), /Unknown catalog ID/)
})

test('invalid hull geometry, launcher positions and scenery fail before simulation', () => {
  const hull = FLEET[0]
  assert.throws(() => compileHull({ ...hull, hp: 0 }), /stats/)
  assert.throws(() => compileHull({ ...hull, h: 12 }), /Ruler/)
  for (const guns of [[], [0, 0], [hull.w]]) {
    assert.throws(() => compileHull({ ...hull, guns }), /launcher/)
  }
  assert.throws(() => layout(0, { scale: -1 }), /desk scale/)
  assert.throws(() => layout(0, { place: [['missing']] }), /Unknown scenery part/)
  assert.throws(() => layout(0, { place: [['books', 0, 0, 1]] }), /dimensions/)
})

test('six-boat formations fit every map and their minimaps show all six positions', () => {
  assert.ok(deskScale(6) > deskScale(3))
  for (const map of MAPS.keys()) {
    for (const a of FLEET.keys()) {
      for (const b of FLEET.keys()) {
        const g = createMatch([a, b, b, a, b, a], false, undefined, undefined, map)
        assert.equal(mapFor(g).scale, Math.max(MAPS[map].scale ?? 1, deskScale(6)))
        for (const boat of g.boats)
          assert.equal(legal(boat, g.boats.filter((o) => o !== boat), mapFor(g), g.props), '')
        const svg = mapSketch(map, g.boats)
        assert.equal(svg.match(/class="fleet[A-F]"/g)?.length, 6)
        assert.doesNotMatch(svg, /undefined|NaN/)
      }
    }
  }
})

test('allies block movement but cannot be hit, lose shields or receive secondary damage', () => {
  const g = createMatchFromSpec({ seats })
  const ally = g.boats[2]
  Object.assign(ally, { x: active(g).x + 7, z: active(g).z, shield: 2 })
  assert.equal(propose(g, 'move', { dx: 4 }).issue, t('move.boat'))
  const flight = new Flight(g, 0.7)
  assert.equal(flight.racks.has(ally), false)
  assert.equal(flight.plates.length, 0)
  const friendlyHit = { victim: 2, part: 'hull', damage: 5 }
  applyImpact(g, {
    ...friendlyHit, opening: { ...friendlyHit }, others: [{ ...friendlyHit }],
    breaks: [{ victim: 2, index: 0 }],
  })
  assert.equal(ally.hp, ally.max)
  assert.equal(ally.shield, 2)
  assert.notEqual(target(g).team, ally.team)
  ally.hp = 0
  assert.equal(propose(g, 'move', { dx: 4 }).issue, '')
})

test('a solo match continues after the player sinks and ends when their last ally falls', () => {
  const g = createMatchFromSpec({ seats })
  const sink = (side) => {
    applyImpact(g, { victim: side, part: 'hull', damage: g.boats[side].hp })
    finishShot(g)
  }
  finishShot(g)
  sink(0)
  assert.equal(ended(g), false)
  assert.equal(g.turn, 2)
  assert.ok(isCPU(g))
  finishShot(g)
  sink(2)
  assert.equal(g.turn, 4)
  finishShot(g)
  sink(4)
  assert.equal(g.phase, 'over')
  assert.equal(winningTeam(g), 'red')
  assert.equal(g.foe, 4)
  assert.equal(target(g).hp, 0)
})

test('twin follow-up selects another living enemy and never hands off between shots', () => {
  const g = createMatchFromSpec({ seats: [{ ...seats[0], hull: 'twins' }, ...seats.slice(1)] })
  applyImpact(g, { victim: g.foe, part: 'hull', damage: target(g).hp })
  finishShot(g)
  assert.equal(g.turn, 0)
  assert.equal(g.gun, 1)
  assert.ok(target(g).hp > 0)
  assert.notEqual(target(g).team, active(g).team)
  assert.equal(rivals(g).length, 2)
})

test('a complete 3v3 with real CPU planning and projectile physics awards the surviving team', () => {
  const g = createMatchFromSpec({ seats })
  const middle = () => 0.5
  g.shotSeed = middle()
  for (let shots = 0; !ended(g) && shots < 60; shots++) {
    const boat = active(g)
    assert.ok(boat.hp > 0)
    assert.notEqual(target(g).team, boat.team)
    const plan = cpuPlan(g, middle)
    accept(g, plan.move)
    accept(g, propose(g, 'aim', { angle: plan.angle }))
    boat.shims[g.gun] = cpuArc(g)
    commitPosition(g)
    const result = new Flight(g, estimate(g, middle)).tick(4)
    assert.notEqual(g.boats[result.victim].team, boat.team)
    applyImpact(g, result)
    finishShot(g)
  }
  assert.equal(g.phase, 'over')
  assert.equal(winningTeam(g), active(g).team)
  assert.equal(g.foe, target(g).side)
  assert.equal(target(g).hp, 0)
  assert.ok(g.boats.filter((b) => b.hp > 0).length > 1)
  assert.equal(rivals(g).length, 0)
})

test('a volley advances shot skills once and resolves damage skills separately on each victim', () => {
  const crew = seats.map((seat, i) => ({ ...seat, pilot: i % 2 ? 'wang' : 'zhou' }))
  const g = createMatchFromSpec({ seats: crew })
  const shooter = active(g)
  shooter.springEnd = -1
  shooter.extensions[0] = 1
  const hit = { victim: 1, part: 'hull', damage: 60, others: [{ victim: 3, part: 'hull', damage: 60 }] }
  applyImpact(g, hit)
  assert.equal(shooter.springCount, 1)
  assert.deepEqual(hit.events.map((e) => e.skill), ['spring', 'snack'])
  assert.deepEqual(hit.others[0].events.map((e) => e.skill), ['snack'])
  assert.equal(g.boats[1].hp, g.boats[3].hp)
  assert.ok(g.boats[1].spent && g.boats[3].spent)
  assert.ok(!g.boats[5].spent)
})
