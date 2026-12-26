import { test } from 'node:test'
import assert from 'node:assert/strict'
import { active, aimError, bearing, createMatch, evades, prepareTurn, propose, RAD, snapshot, target } from '../src/game.js'
import { flashRecoil, impactBurst, IMPACT_RELEASE } from '../src/effects.js'
import { AMMO, HERO } from '../src/roster.js'
import { rookie, schoolMatch } from '../src/season.js'
import { homeChart, startRecon } from '../src/recon.js'
import { BattleSession } from '../src/runtime/battle-session.js'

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

test('Twin Peaks flashes as the brick strikes the ruler, before its flight or score', () => {
  for (const closeups of [false, true]) {
    const g = schoolMatch({ ...rookie(), ammo: 1, trait: 1, levels: [0, 5, 0, 0] }, 'twinPeaks')
    const victim = g.boats[2], hp = victim.hp
    let impacts = 0
    const s = new BattleSession(g, { closeups, events: { impact() { impacts++ } } })
    assert.ok(s.apply(propose(g, 'aim', { angle: -13.75 * RAD })))
    assert.ok(s.shoot(1459 / 1520, .45))
    until(s, () => s.flight?.result)
    const f = s.flight, flash = f.blackFlash
    assert.equal(flash.victim, 2)
    assert.equal(flash.age, 0)
    assert.equal(f.elapsed, f.impactTime)
    assert.ok(f.fallen && !f.resolved)
    assert.equal(impactBurst(f), null)
    const contact = f.fallen.position.clone()
    s.update(.08)
    assert.equal(impactBurst(f), null)
    s.update(.07)
    assert.deepEqual(f.fallen.position, contact)
    assert.equal(f.elapsed, f.impactTime)
    assert.equal(f.outcome, undefined)
    s.update(.09)
    assert.ok(f.fallen.position.distanceTo(contact) > .05)
    assert.ok(impactBurst(f).age > 0 && impactBurst(f).strength < f.result.damage)
    assert.ok(flashRecoil(victim, flash, f.sinkAge).y > 0)
    assert.ok(!s.scored && !f.sinking)
    assert.equal(victim.hp, hp)
    assert.equal(active(g).energy, 0)
    assert.equal(impacts, 0)
    until(s, () => s.scored)
    assert.equal(f.blackFlash, flash)
    assert.ok(flash.age > .8 && f.resolved && f.sinking)
    assert.equal(f.stop, 0)
    assert.deepEqual(f.sunk, [2])
    assert.equal(victim.hp, 0)
    until(s, () => s.cpuTurn)
    assert.equal(impacts, 1)
    assert.deepEqual(s.stats[0], { shots: 1, hits: 1 })
  }
})

test('only a released ruler gets a short colour burst after the silhouette', () => {
  const f = { result: { damage: 78 }, elapsed: 1.04, impactTime: 1 }
  const ordinary = impactBurst(f)
  assert.equal(ordinary.age, f.elapsed - f.impactTime)
  assert.equal(ordinary.strength, 78)
  f.blackFlash = { age: IMPACT_RELEASE }
  assert.equal(impactBurst(f), null)
  f.flashOnRelease = true
  assert.equal(impactBurst(f).age, 0)
  f.blackFlash.age += .25
  // A cinematic camera still sees the ruler close to the contact point.
  // The centre of the star must be gone even if simulation time barely moved.
  assert.ok(impactBurst(f).age >= .33)
})

test('losing one twin ruler flashes on release but never sinks the case', () => {
  for (const reduced of [false, true]) {
    const g = createMatch([0, 3], false, [HERO, HERO])
    const b = target(g)
    active(g).angle = 14 * RAD
    const s = new BattleSession(g, { reduced })
    assert.ok(s.shoot(.56, .45))
    until(s, () => s.flight?.result)
    const f = s.flight
    assert.equal(f.blackFlash.age, 0)
    assert.deepEqual(b.disabled, [])
    s.update(.08)
    assert.equal(f.elapsed > f.impactTime, reduced)
    until(s, () => s.scored)
    assert.equal(f.result.lost, 'out')
    assert.deepEqual(b.disabled, [0])
    assert.ok(!f.sinking && !f.sunk)
    assert.equal(b.hp, b.max)
    until(s, () => g.turn === 1)
    assert.equal(g.gun, 1)
  }
})

test('a nonlethal rim catch or bookmark rescue does not flash', () => {
  for (const [angle, power, pilot] of [[20, .599, HERO], [23, .59, 8]]) {
    const g = createMatch([0, 1], false, [HERO, pilot])
    active(g).angle = angle * RAD
    const s = new BattleSession(g, { closeups: true })
    assert.ok(s.shoot(power, .45))
    until(s, () => s.flight?.fallen)
    const f = s.flight
    assert.equal(f.blackFlash, undefined)
    until(s, () => s.scored)
    assert.ok(!f.result.fall && !f.result.lost && !f.sinking)
    assert.equal(!!f.result.rescued, pilot === 8)
    assert.equal(f.blackFlash, undefined)
  }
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
