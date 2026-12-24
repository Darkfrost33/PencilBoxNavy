import { test } from 'node:test'
import assert from 'node:assert/strict'
import { active, aimError, bearing, createMatch, evades, prepareTurn, propose, snapshot, target } from '../src/game.js'
import { AMMO, HERO } from '../src/roster.js'
import { rookie, schoolMatch } from '../src/season.js'
import { homeChart, startRecon } from '../src/recon.js'
import { BattleSession } from '../src/runtime/battle-session.js'
import { Duel } from '../src/match-sync.js'

const middle = () => .5
function until(session, done) {
  for (let i = 0; i < 600 && !done(); i++) session.update(.05)
  const { phase, turn, gun } = session.state
  assert.ok(done(), 'Session stalled in ' + phase + ' at seat ' + turn + ', gun ' + gun)
}

test('dock departure previews the same evasion used by the CPU on its first shot', () => {
  const g = schoolMatch(rookie(), 'dock')
  const session = new BattleSession(g, { reduced: true, random: middle })
  const move = dz => propose(g, 'move', { dz })
  assert.equal(evades(g, move(-1.99).pose), false)
  assert.equal(evades(g, move(-2).pose), true)
  assert.ok(session.apply(move(-active(g).z)))
  assert.ok(session.shoot(0))
  until(session, () => session.cpuTurn)
  assert.equal(aimError(g), 1.55 * 1.4)
  assert.ok(!session.setShim(.5))
})

test('elevation adjustments are local, bounded and locked during charging', () => {
  const session = new BattleSession(createMatch())
  const boat = active(session.state)
  assert.ok(session.setShim(-1))
  for (const value of [NaN, -1.1, 1.1, '0']) assert.ok(!session.setShim(value))
  assert.equal(boat.shims[0], -1)
  assert.ok(session.startCharge() && !session.setShim(.1))
  assert.ok(session.cancelCharge() && session.setShim(1))
  assert.equal(boat.shims[0], 1)
})

test('travel locks input, undo restores AP and pose, and only firing spends a supply', () => {
  const g = createMatch([0, 1], false, [HERO, HERO])
  const b = active(g), start = snapshot(g)
  const session = new BattleSession(g)
  g.supply = { x: b.x + 2, z: b.z, kind: 'shield' }
  const move = () => session.apply(propose(g, 'move', { dx: 2 }))
  assert.ok(!session.apply(propose(g, 'move', { dx: 100 })))
  assert.ok(move())
  assert.equal(b.x, start.x + 2)
  assert.equal(active(session.display).x, start.x)
  assert.ok(g.ap < start.ap && !session.undo() && !session.startCharge())
  assert.ok(!session.apply(propose(g, 'aim', { angle: .01 })))
  until(session, () => !session.voyage)
  assert.equal(b.shield, 0)
  assert.ok(session.undo())
  assert.deepEqual(snapshot(g), start)
  assert.ok(!session.undo() && move())
  until(session, () => !session.voyage)
  assert.ok(session.startCharge() && session.cancelCharge())
  assert.ok(g.supply && !b.shield)
  assert.ok(session.shoot(0))
  assert.equal(b.shield, 2)
  assert.equal(g.supply, null)
  until(session, () => g.turn === 1)
  assert.ok(!session.undo())
  assert.equal(session.flight, null)
})

test('the dock lesson enforces departure and resolves one real 65% shot through game over', () => {
  const g = schoolMatch(rookie(), 'dock')
  const enemy = target(g), hp = enemy.hp, events = []
  let draws = 0
  const session = new BattleSession(g, { random: () => { draws++; return .5 }, reduced: true, events: {
    charge() { events.push(g.phase) },
    shot() { events.push(g.phase) },
    launch() { events.push(g.phase) },
    impact(hit, before) {
      assert.equal(before, hp)
      assert.equal(hit.damage, hp)
      assert.equal(enemy.hp, 0)
      events.push('hit')
    },
    handoff() { events.push(g.phase) },
  } })
  const depart = () => session.apply(propose(g, 'move', { dz: -active(g).z }))
  assert.ok(!session.startCharge() && !session.shoot(.65))
  assert.ok(depart() && session.undo() && !session.startCharge())
  assert.ok(depart() && session.startCharge() && session.cancelCharge())
  assert.equal(g.phase, 'aim')
  assert.ok(session.startCharge())
  for (const power of [-.1, 1.1, NaN]) assert.equal(session.shoot(power), false)
  assert.equal(session.stats[0].shots, 0)
  assert.ok(session.shoot(.65) && !session.shoot(.65))
  assert.equal(g.shotSeed, .5)
  session.update(.08)
  assert.equal(g.phase, 'snap')
  session.update(.01)
  assert.equal(g.phase, 'flight')
  until(session, () => g.phase === 'over')
  session.update(.1)
  assert.deepEqual(events, ['charge', 'charge', 'snap', 'flight', 'hit', 'over'])
  assert.deepEqual(session.stats[0], { shots: 1, hits: 1 })
  assert.ok(!session.startCharge() && !session.shoot(.65))
  assert.equal(draws, 1, 'only the accepted shot should draw a seed')
})

test('a twin CPU plays both barrels and returns control once, with or without travel animation', () => {
  for (const reduced of [false, true]) {
    const g = createMatch([0, 3], true, [HERO, HERO])
    const turns = []
    const session = new BattleSession(g, { random: middle, reduced, events: {
      handoff() { turns.push([g.turn, g.gun]) },
    } })
    assert.ok(session.shoot(0))
    until(session, () => session.cpuTurn)
    assert.ok(!session.apply(propose(g, 'aim', { angle: .1 })))
    until(session, () => g.phase === 'charge')
    assert.ok(!session.cancelCharge())
    until(session, () => !session.cpuTurn)
    assert.deepEqual(turns, [[1, 0], [1, 1], [0, 0]])
    assert.deepEqual(session.stats, [{ shots: 1, hits: 0 }, { shots: 2, hits: 2 }])
    assert.equal(g.round, 2)
    assert.equal(session.computer, null)
    assert.equal(session.flight, null)
    assert.ok(!session.undo() && session.startCharge())
  }
})

test('a rabbit scores the first impact immediately and the second exactly once, in a single shot', () => {
  const ammo = AMMO.findIndex(a => a.id === 'bunny')
  const g = createMatch([0, 1], false, [HERO, HERO], [ammo, 0])
  const victim = target(g), hp = victim.hp
  startRecon(g, 0, { sight: 3, shellSight: 1.5, flareShots: 2 })
  const chart = homeChart(g), explored = chart.explored.length
  const session = new BattleSession(g)
  assert.ok(session.apply(propose(g, 'aim', { angle: bearing(active(g), victim, 0) })))
  assert.ok(session.shoot(.75, .3))
  until(session, () => session.flight?.rabbit)
  const f = session.flight, first = f.rabbit.first
  assert.ok(first.damage > 0 && !f.result)
  assert.ok(chart.explored.length > explored && !chart.flares.length)
  assert.equal(victim.hp, hp - first.damage)
  until(session, () => g.turn === 1)
  assert.ok(f.result.damage > 0)
  assert.equal(victim.hp, hp - first.damage - f.result.damage)
  assert.equal(chart.flares.length, 2)
  assert.equal(g.recon.step, 1)
  assert.deepEqual(session.stats[0], { shots: 1, hits: 1 })
})

test('moving through fog discovers a passing hull without drawing a frame and commits the route', () => {
  function cross(reduced) {
    const g = createMatch([0, 0], false, [HERO, HERO])
    Object.assign(active(g), { x: -8, z: -2.5, angle: 0 })
    Object.assign(target(g), { x: 1, z: 0, angle: Math.PI })
    startRecon(prepareTurn(g), 0, { sight: 9.1, shellSight: 1.5, flareShots: 2 })
    const chart = homeChart(g), session = new BattleSession(g, { reduced })
    assert.ok(!chart.visible.has(1))
    assert.ok(session.apply(propose(g, 'ruler', { value: .4 })))
    assert.ok(session.apply(propose(g, 'move', { dz: 5 })))
    if (!reduced) {
      session.update(session.voyage.duration / 2)
      assert.ok(chart.visible.has(1))
      until(session, () => !session.voyage)
    }
    assert.ok(!chart.visible.has(1) && !session.undo())
    assert.deepEqual(chart.memory, [{ x: 1, z: 0 }])
    assert.ok(session.apply(propose(g, 'aim', { angle: .01 })) && session.undo())
    assert.ok(!session.undo())
    return g.recon
  }
  assert.deepEqual(cross(false), cross(true))
})

test('a guest waiting for a delayed host checkpoint never scores twice or takes an early turn', () => {
  const state = createMatch([0, 1], false, [HERO, HERO])
  const packets = []
  const host = new BattleSession(state, { duel: new Duel(0, packet => packets.push(packet), assert.fail) })
  const guestState = structuredClone(state)
  let waiting = false, impacts = 0
  const guest = new BattleSession(guestState, {
    duel: new Duel(1, assert.fail, assert.fail),
    events: { wait() { waiting = true }, impact() { impacts++ } },
  })
  assert.ok(!guest.startCharge() && !guest.apply(propose(guestState, 'aim', { angle: .01 })))
  assert.ok(host.shoot(.65, .25))
  const fire = packets.shift()
  assert.equal(fire.type, 'fire')
  assert.ok(guest.shoot(fire.p, fire.seed))
  until(guest, () => waiting)
  for (let i = 0; i < 5; i++) guest.update(.1)
  assert.ok(guest.remote && !guest.startCharge())
  until(host, () => host.remote)
  const checkpoint = packets.shift()
  assert.equal(checkpoint.type, 'state')
  guest.duel.receive(checkpoint)
  guest.update(.05)
  assert.equal(impacts, 1)
  assert.deepEqual(guest.stats, host.stats)
  assert.equal(guestState.turn, state.turn)
  assert.ok(!guest.remote && guest.startCharge())
})
