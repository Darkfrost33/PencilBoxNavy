import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  FLEET, active, applyImpact, createMatch, createMatchFromSpec,
  finishShot, legal, lidSide, propose, rivals, target, winningTeam,
} from '../src/game.js'
import { compileHull } from '../src/fleet.js'
import { deskScale, layout, mapFor, mapSketch, MAPS } from '../src/grounds.js'
import { t } from '../src/i18n.js'
import { Flight } from '../src/physics.js'

// Two teams share identical equipment. Only the assigned team determines allegiance.
const seats = Array.from({ length: 4 }, (_, i) => ({
  team: i % 2 ? 'red' : 'blue',
  pilot: 'qiu',
  hull: 'star',
  ammo: 'cube',
}))

test('match specs resolve IDs and reject unsupported seating, invalid teams and unknown content', () => {
  const g = createMatchFromSpec({ seats, map: 'wind', cpu: false })
  assert.equal(mapFor(g).id, 'wind')
  assert.deepEqual(g.boats.map((b) => b.side), [0, 1, 2, 3])
  assert.deepEqual(g.boats.map((b) => b.team), seats.map((s) => s.team))
  assert.deepEqual(g.boats.map((b) => b.teamSlot), [0, 1, 0, 1])
  assert.deepEqual(g.boats.map(lidSide), [-1, 1, -1, 1])
  assert.deepEqual(rivals(g).map((b) => b.side), [1, 3])
  assert.equal(winningTeam(g), undefined)
  assert.throws(() => createMatchFromSpec({ seats: [...seats, ...seats.slice(0, 2)] }), /seat count/)
  assert.throws(() => createMatchFromSpec({ seats: seats.map(() => seats[0]) }), /teams/)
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

test('every campaign formation fits the board and appears on the minimap', () => {
  for (const count of [2, 3, 4]) {
    for (const map of MAPS.keys()) {
      for (const hull of FLEET.keys()) {
        const g = createMatch(Array(count).fill(hull), true, undefined, undefined, map)
        assert.equal(mapFor(g).scale ?? 1, Math.max(MAPS[map].scale ?? 1, deskScale(count)))
        for (const boat of g.boats)
          assert.equal(legal(boat, g.boats.filter((o) => o !== boat), mapFor(g), g.props), '')
        const svg = mapSketch(map, g.boats)
        assert.equal(svg.match(/class="fleet[A-D]"/g)?.length, count)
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

test('twin follow-up selects another living enemy and never hands off between shots', () => {
  const g = createMatchFromSpec({ seats: seats.map(({ pilot, hull, ammo }, i) => ({ pilot, hull: i ? hull : 'twins', ammo })) })
  applyImpact(g, { victim: g.foe, part: 'hull', damage: target(g).hp })
  finishShot(g)
  assert.equal(g.turn, 0)
  assert.equal(g.gun, 1)
  assert.ok(target(g).hp > 0)
  assert.notEqual(target(g).team, active(g).team)
  assert.equal(rivals(g).length, 2)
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
  assert.ok(!g.boats[2].spent)
})
