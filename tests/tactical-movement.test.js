import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  RAD, accept, active, bearing, createMatch, estimate, finishShot, inSupply,
  plan, propose, target,
} from '../src/game.js'
import { mapFor } from '../src/grounds.js'
import { Flight } from '../src/physics.js'
import { cpuArc, cpuPlan, cpuRuler } from '../src/tactics.js'

const middle = () => 0.5

test('shorten a move or stay put to afford turning, without rerolling aim error', () => {
  for (const [degrees, expectedCost] of [[70, 6], [80, 0]]) {
    const g = createMatch([1, 0])
    g.ap = 40
    active(g).angle = degrees * RAD
    target(g).z = active(g).z
    let draws = 0
    const { move, angle } = cpuPlan(g, () => { draws++; return 0.9 })
    assert.equal(draws, 3)
    assert.equal(move.cost, expectedCost)
    assert.ok(accept(g, move))
    const offset = plan(g, () => 0.9).offset
    assert.ok(Math.abs(angle - bearing(active(g), target(g), 0) - offset) < 1e-9)
    assert.ok(accept(g, propose(g, 'aim', { angle })))
  }
})

test('a clear retreat can still jam a turning bow against a nearby hull', () => {
  const g = createMatch([3, 3])
  g.ground = { ...mapFor(g), scale: 1.4 }
  Object.assign(active(g), { x: -11.2, z: 0, angle: 0 })
  Object.assign(target(g), { x: -12.51, z: -8, angle: -92 * RAD })
  const random = () => 0.1
  const { offset } = plan(g, random)
  const full = structuredClone(g)
  assert.ok(accept(full, propose(full, 'move', { dx: -1.30536, dz: -0.50125824 })))
  const blocked = bearing(active(full), target(full), active(full).guns[0]) + offset
  assert.ok(propose(full, 'aim', { angle: blocked }).issue)
  const { move, angle } = cpuPlan(g, random)
  assert.ok(move.cost > 0 && move.cost < 19)
  assert.ok(accept(g, move))
  assert.ok(accept(g, propose(g, 'aim', { angle })))
})

test('a refunded sprint can reach a pickup and still afford a large turn', () => {
  const g = createMatch([2, 0], true, [4, 0])
  g.ap = 40
  Object.assign(active(g), { x: -4, z: 0, angle: 125 * RAD })
  Object.assign(target(g), { x: 4, z: 0 })
  g.supply = { x: -4, z: 3.4, kind: 'shield' }
  const { move, angle } = cpuPlan(g, middle)
  assert.ok(move.sprint && accept(g, move) && inSupply(g))
  const aim = propose(g, 'aim', { angle })
  assert.ok(move.cost + aim.cost > g.ap)
  assert.ok(accept(g, aim))
})

test('an unaffordable about-face turns in place as far as the remaining AP allow', () => {
  const g = createMatch([1, 0])
  g.ap = 10
  active(g).angle = Math.PI
  const { move, angle } = cpuPlan(g, middle)
  assert.equal(move.cost, 0)
  assert.ok(accept(g, propose(g, 'aim', { angle })))
  assert.equal(g.ap, 0)
})

function locked(map = 0) {
  const g = createMatch([3, 0, 0], true, [0, 1, 2], undefined, map)
  Object.assign(active(g), { x: -9, z: 0, angle: 0 })
  Object.assign(g.boats[1], { x: 7, z: 6, angle: Math.PI })
  Object.assign(g.boats[2], { x: 7, z: active(g).guns[1], angle: Math.PI })
  finishShot(g)
  assert.ok(g.followUp)
  g.foe = 1
  return g
}

test('the locked barrel ranges a rival inside its lane without moving or turning', () => {
  const g = locked()
  const { move, angle } = cpuPlan(g, middle)
  assert.ok(move.issue)
  assert.equal(angle, 0)
  assert.equal(g.foe, 2)
  assert.equal(g.ap, 60)
  active(g).shims[g.gun] = cpuArc(g)
  assert.ok(accept(g, propose(g, 'ruler', { value: cpuRuler(g, middle) })))
  g.shotSeed = 0.5
  const result = new Flight(g, estimate(g, middle)).tick(5)
  assert.equal(result.victim, 2)
  assert.ok(result.damage > 0)
})

test('reversing crosswind changes the firing lane of the same fixed second barrel', () => {
  for (const round of [1, 2]) {
    const g = locked(7)
    g.round = round
    g.boats[1].z = active(g).guns[1] + 4
    g.boats[2].z = active(g).guns[1] - 4
    g.foe = round === 1 ? 2 : 1
    cpuPlan(g, middle)
    assert.equal(g.foe, round === 1 ? 1 : 2)
  }
})
