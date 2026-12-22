import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  AP_UNIT, FLEET, RAD, accept, active, applyImpact, clamp, commitPosition,
  createLocalMatch, createMatch, ended, estimate, finishShot, isCPU, isLocalPlayer,
  legal, propose, rivals, target, winningTeam,
} from '../src/game.js'
import { ARENAS, MAPS, mapFor } from '../src/grounds.js'
import { TEAM_IDS, MAX_SEATS, seatLabel } from '../src/formations.js'
import { startMatch } from '../src/matches.js'
import { Flight } from '../src/physics.js'
import { captain } from '../src/roster.js'
import { cpuArc, cpuPlan, cpuRuler } from '../src/tactics.js'

function seats(teams) {
  return teams.map((team) => ({ team, pilot: 'lin', hull: 'star', ammo: 'cube', skin: null, controller: 'cpu' }))
}

// Enumerate every partition of ordered seats once, up to renaming the teams.
function* partitions(order = [0]) {
  const largest = Math.max(...order)
  if (largest > 0) yield order
  if (order.length === MAX_SEATS) return
  for (let next = 0; next <= largest + 1; next++) yield* partitions([...order, next])
}

test('all seat partitions keep teams adjacent, in bounds and clear of obstacles on every board', () => {
  const boards = [
    ...MAPS.map(({ id: map }) => ({ map })),
    ...ARENAS.filter(({ ground }) => ground.local).map(({ id: arena, ground }) => ({ arena, map: ground.id })),
  ]
  const orders = [...partitions()]
  assert.equal(orders.length, 272)
  for (const [index, order] of orders.entries()) {
    const teams = order.map((n) => TEAM_IDS[(index + n) % TEAM_IDS.length])
    for (const board of boards) {
      for (const hull of FLEET.keys()) {
        const crew = seats(teams)
        crew.forEach((seat, i) => { seat.hull = FLEET[(hull + i) % FLEET.length].id })
        const g = createLocalMatch({ ...board, seats: crew })
        const { boats } = g
        assert.deepEqual(boats.map((b) => b.team), teams)
        assert.equal(new Set(boats.map(seatLabel)).size, boats.length)
        assert.ok(boats[0].x < 0 && boats.some((b) => b.x > 0))
        for (const boat of boats) {
          assert.equal(legal(boat, boats.filter((b) => b !== boat), mapFor(g), g.props), '')
          const allies = boats.filter((b) => b.team === boat.team)
          assert.ok(allies.every((b) => b.x * boat.x > 0))
          const ranks = allies.map((b) => b.z)
          assert.ok(!boats.some((b) => b.x * boat.x > 0 && b.team !== boat.team &&
            b.z > Math.min(...ranks) && b.z < Math.max(...ranks)))
        }
      }
    }
  }
})

test('local setup rejects invalid participants, controllers and content before the first turn', () => {
  const valid = seats(['teal', 'blue'])
  for (const crew of [[], valid.slice(1), seats(['red', 'red']), [...valid, ...valid, ...valid, valid[0]]])
    assert.throws(() => createLocalMatch({ seats: crew }))
  for (const other of [
    { team: 'unknown' }, { controller: 'remote' }, { pilot: captain.id },
    { hull: 'unknown' }, { ammo: 'unknown' }, { skin: 'unknown' }, { skin: 1 },
  ]) assert.throws(() => createLocalMatch({ seats: [valid[0], { ...valid[1], ...other }] }))
  assert.throws(() => createLocalMatch({ seats: valid, arena: 'atlas', map: 'bridge' }))
})

test('control follows each seat and restarts restore the original order and equipment', () => {
  const spec = { seats: seats(['orange', 'teal', 'green', 'orange', 'green']) }
  spec.seats[1].controller = spec.seats[3].controller = 'local'
  const original = structuredClone(spec)
  const request = { kind: 'local', spec }
  const g = startMatch(request)
  assert.ok(g.local && g.cpu)
  assert.deepEqual(g.boats.map((b) => b.member), [1, null, 1, 2, 2])
  for (const [side, seat] of spec.seats.entries()) {
    assert.equal(g.turn, side)
    assert.equal(isLocalPlayer(g), seat.controller === 'local')
    assert.equal(isCPU(g), seat.controller === 'cpu')
    assert.ok(isLocalPlayer(g, g.boats[1]))
    finishShot(g)
  }
  assert.equal(g.round, 2)
  assert.deepEqual(spec, original)
  assert.deepEqual(startMatch(request), createLocalMatch(original))
  for (const seat of spec.seats) seat.controller = 'local'
  const shared = createLocalMatch(spec)
  assert.equal(shared.cpu, false)
  assert.ok(shared.boats.every((boat) => isLocalPlayer(shared, boat)))
  const legacy = createMatch()
  assert.equal(isCPU(legacy), false)
  finishShot(legacy)
  assert.equal(isCPU(legacy), true)
})

test('players can spectate after their last boat sinks and play continues after seat zero is eliminated', () => {
  const crew = seats(['teal', 'orange', 'green', 'purple', 'green', 'red'])
  crew[0].hull = 'twins'
  crew[1].controller = crew[3].controller = 'local'
  const g = createLocalMatch({ seats: crew })
  function sink(side) {
    assert.ok(isCPU(g))
    applyImpact(g, { victim: side, part: 'hull', damage: g.boats[side].hp })
    finishShot(g)
  }
  sink(1)
  assert.equal(g.turn, 0)
  assert.equal(g.gun, 1)
  sink(3)
  assert.equal(g.turn, 2)
  sink(0)
  assert.equal(g.turn, 4)
  assert.equal(ended(g), false)
  assert.deepEqual(rivals(g).map((b) => b.side), [5])
  sink(5)
  assert.equal(g.phase, 'over')
  assert.equal(winningTeam(g), 'green')
  assert.equal(target(g).side, 5)
})

test('CPU-only local battles finish with a surviving team on school and world boards', () => {
  for (const [map, arena, order] of [
    ['goal', undefined, '01234'], ['playground', undefined, '011111'],
    ['playground', 'atlas', '012012'], ['playground', 'atlas', '012345'],
  ]) {
    const crew = seats([...order].map((n) => TEAM_IDS[n]))
    crew.forEach((seat, i) => { seat.hull = FLEET[i % FLEET.length].id })
    const g = createLocalMatch({ map, arena, seats: crew })
    let seed = 102
    const random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32)
    for (let shots = 0; !ended(g) && shots < 100; shots++) {
      const b = active(g)
      assert.ok(isCPU(g) && b.hp > 0)
      assert.notEqual(target(g).team, b.team)
      const { move, angle } = cpuPlan(g, random)
      if (!g.followUp) {
        accept(g, move)
        const limit = b.turn * RAD * g.ap / AP_UNIT
        accept(g, propose(g, 'aim', { angle: clamp(angle, -limit, limit) }))
      }
      const old = b.extensions[g.gun], span = g.ap / AP_UNIT
      b.shims[g.gun] = cpuArc(g)
      accept(g, propose(g, 'ruler', { value: clamp(cpuRuler(g, random), old - span, old + span) }))
      const power = estimate(g, random)
      commitPosition(g)
      g.shotSeed = random()
      const flight = new Flight(g, power)
      let result
      while (!result && flight.elapsed < 8) result = flight.tick(0.1)
      assert.ok(result)
      if (flight.relay) g.props[flight.relay.id].spent = true
      applyImpact(g, result)
      finishShot(g)
    }
    assert.equal(g.phase, 'over', order)
    assert.equal(winningTeam(g), active(g).team)
  }
})
