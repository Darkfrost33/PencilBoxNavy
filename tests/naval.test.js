import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  AP, FLEET, accept, active, applyImpact, arenaAim, createMatch, createMatchFromSeats,
  finishShot, legal, prepareTurn, propose, resolveSeat, restore, rivals, target,
} from '../src/game.js'
import { mapFor, wind } from '../src/grounds.js'
import { t } from '../src/i18n.js'
import { SHIPS, concealment, fitFleet, shipById } from '../src/naval.js'
import { launch } from '../src/physics.js'
import { AMMO } from '../src/roster.js'

function battle(ids, pilot = 'qiu') {
  const seats = ids.map((id, i) => resolveSeat({ ...shipById(id), pilot: i ? 'qiu' : pilot, team: i % 2 }))
  const g = createMatchFromSeats({ seats, arena: 'atlas' })
  fitFleet(g, ids)
  g.shotSeed = 0.5
  return prepareTurn(g)
}

function fire(g, side = 1, bias = 0, camera = false) {
  g.foe = side
  const { angle, power } = arenaAim(active(g), target(g), g.gun, wind(g), bias)
  assert.ok(accept(g, propose(g, 'aim', { angle })))
  const flight = launch(g, power, camera, () => 0.5)
  let hit
  while (!hit && flight.elapsed < 8) hit = flight.tick(0.1)
  assert.ok(hit)
  return hit
}

test('ship IDs select hulls and fixed ammunition without replacing pilot skills or legacy matches', () => {
  const before = createMatch()
  for (const ship of SHIPS) {
    const g = battle([ship.id, 'pathfinder'], 'gu')
    const b = active(g)
    assert.ok(g.naval && g.local && g.cpu)
    assert.equal(b.ship, ship)
    assert.equal(b.id, FLEET[ship.hullSlot].id)
    assert.equal(b.hp, ship.hp)
    assert.equal(b.speed, ship.speed)
    assert.equal(b.turn, ship.turn)
    assert.equal(b.perk.skill, 'vip')
    assert.ok(b.shield > 0)
    assert.ok(b.loads.every((slot) => AMMO[slot].id === ship.ammo))
    assert.ok(ship.name && ship.desc && !/NaN|undefined|\{/.test(ship.desc))
    g.round = 5
    b.hp = 1
    prepareTurn(g)
    assert.equal(g.supply, null)
  }
  assert.throws(() => fitFleet(before, ['swift', 'swift']), /hull/)
  assert.throws(() => fitFleet(before, ['swift']), /seat/)
  assert.throws(() => shipById('unknown'), /Unknown/)
  assert.deepEqual(createMatch(), before)
})

test('main guns choose a maneuver even on a free sprint, with undo, stale previews and new turns respected', () => {
  for (const id of ['dreadnought', 'broadside']) {
    const g = battle([id, 'swift'], 'zhao')
    const aim = () => propose(g, 'aim', { angle: 0.12 })
    const move = () => propose(g, 'move', { dx: 2.2 })
    const oldAim = aim(), first = move()
    assert.ok(first.sprint && accept(g, first))
    assert.equal(g.ap, AP)
    assert.equal(aim().issue, t('naval.turnLock'))
    assert.equal(accept(g, oldAim), false)
    assert.ok(accept(g, propose(g, 'ruler', { value: 0.25 })))
    restore(g, first.from)
    assert.ok(accept(g, aim()))
    assert.equal(move().issue, t('naval.moveLock'))
    assert.ok(accept(g, aim()))
    do finishShot(g)
    while (g.round === 1)
    assert.ok(accept(g, move()))
  }
  const g = battle(['swift', 'dreadnought'])
  assert.ok(accept(g, propose(g, 'move', { dx: 6 })))
  assert.ok(accept(g, propose(g, 'aim', { angle: 1.2 })))
})

test('both main ships can turn and reach every opposing opening station on the world board', () => {
  for (const id of ['dreadnought', 'broadside']) {
    for (let side = 0; side < 6; side++) {
      const g = battle(Array(6).fill(id))
      g.turn = side
      prepareTurn(g)
      const start = propose(g, 'move').from
      for (const foe of rivals(g)) {
        const hit = fire(g, foe.side)
        assert.equal(hit.victim, foe.side)
        assert.ok(hit.damage > 0)
        restore(g, start)
      }
    }
  }
})

test('scout damage stays capped after paint, upgrades, high torque and three pellets hitting one hull', () => {
  for (const [id, close] of [['swift', false], ['pathfinder', false], ['swift', true]]) {
    const g = battle([id, 'swift'], 'shen')
    const [b, enemy] = g.boats
    b.perk = { ...b.perk, hit: 20 }
    enemy.painted = true
    if (close) Object.assign(enemy, { x: b.x + 9, z: b.z, angle: Math.PI })
    const hit = fire(g)
    if (close) assert.equal(hit.hits, 3)
    else assert.ok(hit.part === 'ruler' && hit.torque > 9)
    assert.ok(hit.detonated && !hit.slip && !hit.fall && !hit.lost)
    assert.equal(hit.damage, Math.floor(enemy.max * b.ship.damageCap))
    applyImpact(g, hit)
    assert.ok(enemy.hp > 0 && !enemy.painted)
    assert.deepEqual(enemy.disabled, [])
  }
})

test('the same heavy ruler strike sinks a battleship but leaves an armored gun in place', () => {
  const gun = battle(['broadside', 'dreadnought'])
  const tank = battle(['broadside', 'bulwark'])
  tank.boats[1].extensions[0] = gun.boats[1].extensions[0]
  const kill = fire(gun, 1, 0.8)
  const held = fire(tank, 1, 0.8)
  assert.ok(kill.fall && kill.damage === gun.boats[1].hp)
  assert.equal(held.torque, kill.torque)
  assert.ok(!held.slip && !held.fall && held.damage > 0 && held.damage < tank.boats[1].hp)
  applyImpact(gun, kill)
  finishShot(gun)
  assert.equal(gun.phase, 'over')
  applyImpact(tank, held)
  finishShot(tank)
  assert.equal(tank.gun, 1)
  assert.ok(tank.followUp)
})

test('frigate interception spends a charge only on live hits, preventing damage, paint and dislodging', () => {
  const g = battle(['broadside', 'dreadnought', 'pathfinder', 'escort', 'swift', 'decoy'], 'shen')
  const victim = g.boats[1], guard = g.boats[3]
  for (let left = guard.ship.intercepts; left > 0; left--) {
    const hit = fire(g, 1, 0.8, true)
    assert.equal(guard.intercepts, left)
    assert.equal(hit.interceptor, guard.side)
    assert.ok(hit.blocked && !hit.damage && !hit.fall)
    applyImpact(g, hit)
    assert.equal(guard.intercepts, left - 1)
    assert.ok(victim.hp === victim.max && !victim.painted)
  }
  const exposed = fire(g, 1, 0.8)
  assert.ok(exposed.fall && exposed.damage > 0)
})

test('a split volley cannot use the last interception twice', () => {
  const g = battle(['swift', 'pathfinder', 'pathfinder', 'escort', 'swift', 'pathfinder'])
  const guard = g.boats[3], first = g.boats[1], other = g.boats[5]
  guard.intercepts = 1
  Object.assign(other, { x: first.x, z: first.z + 8.5, angle: first.angle })
  const hit = fire(g)
  assert.ok(hit.damage > 0 && hit.others[0].blocked)
  applyImpact(g, hit)
  assert.equal(guard.intercepts, 0)
  assert.equal(first.hp, first.max)
  assert.ok(other.hp < other.max)
})

test('jamming only protects nearby living allies, and overlapping fields never stack', () => {
  const g = battle(['dreadnought', 'swift', 'jammer', 'escort', 'jammer', 'decoy'])
  const [ally, enemy, one, , two] = g.boats
  assert.equal(concealment(g, ally), one.ship.concealment)
  assert.equal(concealment(g, one), one.ship.concealment)
  assert.equal(concealment(g, enemy), 1)
  one.hp = 0
  two.x = ally.x + two.ship.jamRadius + 1
  assert.equal(concealment(g, ally), 1)
  two.x = enemy.x
  two.z = enemy.z
  assert.equal(concealment(g, enemy), 1)
})

test('fixed whirlpools obstruct a ship but cannot be launched as a projectile', () => {
  const g = battle(['dreadnought', 'swift'])
  const b = active(g)
  const prop = { x: b.x, y: 10, z: b.z, w: 5, d: 6, h: 20, fixed: true }
  assert.equal(legal(b, [], mapFor(g), [prop]), t('move.whirlpool'))
  assert.equal(legal(b, [], { ...mapFor(g), blocks: [prop] }), t('move.reef'))
  g.props.push({ ...prop, x: 0, z: 0, w: 8, d: 60, h: 60 })
  assert.ok(fire(g).damage > 0)
})
