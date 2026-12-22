import { test } from 'node:test'
import assert from 'node:assert/strict'
import practice from '../data/practice.json' with { type: 'json' }
import {
  AP_UNIT, RAD, accept, active, applyImpact, bearing, clamp, commitPosition,
  createMatchFromSpec, distance, estimate, finishShot, plan, propose, target, velocity, winningTeam,
} from '../src/game.js'
import { Flight, launch } from '../src/physics.js'
import { cpuArc, cpuPlan, cpuRuler } from '../src/tactics.js'

const middle = () => 0.5
function trial(shooter = {}) {
  const { seats, arena } = practice.world
  const g = createMatchFromSpec({ arena, seats: [{ ...seats[0], ...shooter }, seats[1]] })
  g.shotSeed = 0.5
  return g
}

test('arena boost scales both launch axes without changing the classroom match', () => {
  const g = trial()
  assert.ok(distance(g) > 80)
  const boat = active(g)
  const normal = active(createMatchFromSpec({ seats: practice.world.seats }))
  assert.equal(boat.speed, normal.speed * g.ground.mobility)
  const boosted = velocity(0.75, boat)
  const ordinary = velocity(0.75, normal)
  for (const axis of ['flat', 'up'])
    assert.ok(Math.abs(boosted[axis] - ordinary[axis] * g.ground.launchSpeed) < 1e-9)
})

test('wind changes the required bearing and small errors in bearing or charge miss at full range', () => {
  for (const round of [1, 2]) {
    const g = trial(), b = active(g)
    g.round = round
    const straight = bearing(b, target(g), 0)
    const { angle } = plan(g, middle)
    assert.ok((angle - straight) * (round === 1 ? 1 : -1) > 3 * RAD)
    assert.ok(accept(g, propose(g, 'aim', { angle })))
    const power = estimate(g, middle)
    assert.ok(power > 0.8 && power < 0.9)
    const flight = new Flight(g, power)
    const hit = flight.tick(4)
    assert.ok(hit.damage > 0 && !hit.fall)
    assert.ok(flight.impactTime > 2 && flight.impactTime < 3)
    for (const sign of [-1, 1]) {
      assert.equal(new Flight(g, power + 0.04 * sign).tick(4).damage, 0)
      b.angle += 4 * sign * RAD
      assert.equal(new Flight(g, power).tick(4).damage, 0)
      b.angle -= 4 * sign * RAD
    }
  }
})

test('all launch loads can cross the opening gap with the ruler retracted', () => {
  for (const ammo of ['cube', 'brick', 'clay', 'bunny', 'spread']) {
    const g = trial({ ammo })
    assert.ok(accept(g, propose(g, 'ruler', { value: 0.08 })))
    assert.ok(accept(g, propose(g, 'aim', { angle: plan(g, middle).angle })))
    const hit = new Flight(g, estimate(g, middle)).tick(4.5)
    assert.ok(hit.damage || hit.opening?.damage, ammo)
  }
})

test('a fast shot cannot bypass a moving shield between frames or consume a plate in a camera probe', () => {
  const g = trial()
  target(g).shield = 2
  g.shieldTime = 0.5
  active(g).angle += plan(g, middle).angle
  const power = estimate(g, middle)
  for (const dt of [1 / 24, 1 / 144]) {
    const f = launch(g, power, true, middle)
    let r
    while (!r && f.elapsed < 4) r = f.tick(dt)
    assert.equal(r.part, 'shield')
    assert.equal(r.breaks.length, 1)
    assert.equal(target(g).shield, 2)
  }
})

test('a full-power high clay arc lands after five seconds without the old timeout or a false gap', () => {
  const g = trial({ hull: 'fish', ammo: 'clay' })
  const b = active(g)
  b.extensions[0] = 0
  b.shims[0] = 1
  b.angle = Math.PI
  const f = launch(g, 1, true, middle)
  assert.equal(f.tick(5.05), undefined)
  const result = f.tick(1)
  assert.equal(result.part, 'desk')
  assert.ok(result.hit.x < -150)
  assert.ok(Math.abs(result.hit.y) < 0.01)
  assert.equal(result.damage, 0)
})

test('CPU planning, moving, adjusting rulers and firing finish both arena trials', () => {
  for (const spec of [practice.world, practice.worldSquads]) {
    const g = createMatchFromSpec(spec)
    for (let shots = 0; shots < 60 && g.phase !== 'over'; shots++) {
      const b = active(g)
      if (!g.followUp) {
        const { move, angle } = cpuPlan(g, middle)
        accept(g, move)
        const limit = b.turn * RAD * g.ap / AP_UNIT
        accept(g, propose(g, 'aim', { angle: clamp(angle, -limit, limit) }))
      }
      b.shims[g.gun] = cpuArc(g)
      const span = g.ap / AP_UNIT, old = b.extensions[g.gun]
      accept(g, propose(g, 'ruler', { value: clamp(cpuRuler(g, middle), old - span, old + span) }))
      const power = estimate(g, middle)
      commitPosition(g)
      g.shotSeed = middle()
      const flight = new Flight(g, power)
      let result
      while (!result && flight.elapsed < 8) result = flight.tick(0.1)
      assert.ok(result)
      assert.notEqual(g.boats[result.victim].team, b.team)
      if (flight.relay) g.props[flight.relay.id].spent = true
      applyImpact(g, result)
      finishShot(g)
    }
    assert.equal(g.phase, 'over')
    assert.equal(winningTeam(g), active(g).team)
  }
})
