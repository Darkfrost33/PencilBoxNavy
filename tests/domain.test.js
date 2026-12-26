import { test } from 'node:test'
import assert from 'node:assert/strict'
import { active, bearing, createMatch, createMatchFromSeats, propose, RAD } from '../src/game.js'
import { chargeDomain, domainShot, energyGain, ENERGY_CAP } from '../src/core/domain.js'
import { BattleSession } from '../src/runtime/battle-session.js'
import { HERO } from '../src/roster.js'
import { rookie, schoolMatch } from '../src/season.js'
import { startRecon } from '../src/recon.js'

const miss = { part: 'desk', damage: 0 }
function table(types = [0, 0]) {
  return createMatch(types, false, types.map(() => HERO), types.map(() => 0))
}

function fire(session, power = 0) {
  assert.ok(session.shoot(power, .45))
  const domain = session.state.domain
  let flight
  for (let i = 0; i < 500 && ['snap', 'flight'].includes(session.state.phase); i++) {
    session.update(.025)
    flight ??= session.flight
  }
  assert.ok(flight.result && !session.scored)
  return { domain, flight, result: flight.result }
}

test('energy tracks damage with 8 misses, about 5 hull hits or 3 ruler hits per charge', () => {
  for (const [part, damage, count] of [
    ['desk', 0, 8], ['shield', 0, 8], ['hull', 18, 5], ['hull', 24, 5],
    ['ruler', 25, 3], ['ruler', 38, 3], ['ruler', 0, 3],
  ]) {
    const g = table()
    for (let i = 1; i <= count; i++) {
      const participants = chargeDomain(g, { part, damage })
      assert.deepEqual(participants, i === count ? [0] : undefined)
      assert.ok(active(g).energy < ENERGY_CAP)
    }
    assert.equal(active(g).energy, 0)
    assert.equal(active(g).domainUntil, 3)
    assert.equal(active(g).domainShots, 2)
  }
  const gain = damage => energyGain({ part: 'hull', damage })
  assert.ok(gain(0) < gain(10) && gain(10) < gain(20) && gain(20) < gain(40))
  assert.equal(energyGain({ damage: 10, opening: { damage: 10 }, others: [{ damage: 10 }] }), gain(30))
  assert.equal(energyGain({ damage: 10, pellets: [{ part: 'hull' }, { part: 'hull' }] }), gain(10))
  assert.equal(energyGain({ damage: 10, pellets: [{ part: 'ruler' }] }), energyGain({ part: 'ruler', damage: 10 }))
})

test('the eighth miss expands on impact and a matching charge cancels both domains immediately', () => {
  const g = table()
  const s = new BattleSession(g, { reduced: true })
  assert.ok(s.startCharge() && s.cancelCharge())
  assert.equal(s.shoot(-1), false)
  assert.equal(active(g).energy, 0)
  for (let i = 1; i <= 16; i++) {
    const b = active(g)
    const { domain, flight, result } = fire(s)
    assert.equal(result.damage, 0)
    assert.equal(domain, null)
    assert.equal(b.energy, (Math.ceil(i / 2) % 8) * 12.5)
    assert.deepEqual(flight.expansion?.participants, i === 16 ? [0, 1] : i === 15 ? [0] : undefined)
    if (i === 15) assert.equal(b.domainShots, 2)
  }
  assert.equal(g.round, 9)
  assert.ok(g.boats.every(b => !b.energy && !b.domainUntil && !b.domainShots))
  for (const b of g.boats) {
    const { domain, result } = fire(s)
    assert.equal(domain, null)
    assert.equal(result.damage, 0)
    assert.equal(b.energy, 12.5)
  }
  assert.ok(table().boats.every(b => b.energy === 0 && b.domainUntil === 0 && b.domainShots === 0))
})

test('one barrel gets two guided shots, including a natural hit, with no cost for previews', () => {
  const g = table(), a = active(g)
  const s = new BattleSession(g, { reduced: true })
  a.energy = 87.5
  assert.equal(fire(s).domain, null)
  const natural = fire(new BattleSession(table(), { reduced: true }), .73).result
  assert.equal(natural.part, 'hull')
  for (const power of [.73, 0]) {
    assert.equal(fire(s).domain, null)
    const remaining = a.domainShots
    assert.equal(remaining, power ? 2 : 1)
    const expected = { target: 1, guaranteed: true }
    assert.deepEqual(domainShot(g, power), expected)
    assert.deepEqual(domainShot(g, power), expected)
    assert.ok(s.startCharge() && s.cancelCharge())
    assert.equal(s.shoot(-1), false)
    assert.equal(a.domainShots, remaining)
    const { domain, result } = fire(s, power)
    assert.deepEqual(domain, expected)
    if (power) assert.deepEqual(result, natural)
    assert.ok(result.damage > 0)
    assert.equal(a.domainShots, remaining - 1)
  }
  assert.equal(a.domainUntil, 0)
  assert.ok(a.energy > 0)
  fire(s)
  assert.equal(fire(s).result.damage, 0)
})

test('a counter after the first guided shot erases the second without resetting new energy', () => {
  const g = table(), [a, b] = g.boats
  const s = new BattleSession(g, { reduced: true })
  b.energy = 87.5
  fire(s)
  assert.deepEqual(fire(s).flight.expansion.participants, [1])
  fire(s)
  assert.ok(fire(s).domain.guaranteed)
  assert.equal(b.domainShots, 1)
  const energy = b.energy
  assert.ok(energy > 0)
  a.energy = 87.5
  assert.deepEqual(fire(s).flight.expansion.participants, [1, 0])
  assert.ok(g.boats.every(boat => !boat.domainUntil && !boat.domainShots))
  assert.equal(b.energy, energy)
  assert.equal(fire(s).domain, null)
  assert.equal(fire(s).domain, null)
})

test('free-for-all guidance still follows the chosen target', () => {
  for (const side of [1, 2]) {
    const g = table([0, 0, 0])
    const a = active(g)
    a.energy = 87.5
    chargeDomain(g, miss)
    a.angle += bearing(a, g.boats[side], 0)
    const shot = fire(new BattleSession(g, { reduced: true }))
    assert.deepEqual(shot.domain, { target: side, guaranteed: true })
    assert.equal(shot.result.victim, side)
    assert.ok(shot.result.damage > 0)
    assert.equal(a.domainShots, 1)
  }
})

test('allied domains coexist until one enemy expansion cancels every opposing owner', () => {
  const seats = [0, 0, 1, 1].map(team => ({ team, hull: 0, pilot: HERO, ammo: 0 }))
  const g = createMatchFromSeats({ seats, cpu: false })
  const s = new BattleSession(g, { reduced: true })
  const [a, b, c, d] = g.boats
  a.energy = b.energy = c.energy = 87.5
  assert.deepEqual(fire(s).flight.expansion.participants, [0])
  assert.deepEqual(fire(s).flight.expansion.participants, [1])
  assert.deepEqual(g.boats.map(boat => boat.domainShots), [2, 2, 0, 0])
  d.energy = 37.5
  assert.deepEqual(fire(s).flight.expansion.participants, [0, 1, 2])
  assert.ok(g.boats.every(boat => !boat.domainUntil && !boat.domainShots))
  assert.equal(d.energy, 37.5)
})

test('a twin can spend one shot immediately and only one more on the next turn', () => {
  const g = table([3, 0])
  const s = new BattleSession(g, { reduced: true })
  const a = active(g)
  a.energy = 87.5
  assert.equal(fire(s).domain, null)
  assert.equal(g.gun, 1)
  assert.equal(fire(s).domain.guaranteed, true)
  assert.equal(a.domainShots, 1)
  assert.equal(g.turn, 1)
  assert.equal(fire(s).domain, null)
  assert.equal(g.round, 2)
  assert.equal(fire(s).domain.guaranteed, true)
  assert.equal(a.domainShots, 0)
  assert.equal(a.domainUntil, 0)
  assert.ok(a.energy > 0)
  assert.equal(g.gun, 1)
  assert.equal(fire(s).domain, null)
})

test('unseen targets cost no shots, but the final barrel of the second full turn still expires the domain', () => {
  const g = table([3, 0]), a = active(g)
  const s = new BattleSession(g, { reduced: true })
  startRecon(g, 0, { sight: 2, shellSight: 1, flareShots: 2 })
  a.energy = 87.5
  fire(s)
  for (let i = 0; i < 6; i++) {
    assert.equal(domainShot(g, 0), null)
    const shot = fire(s)
    assert.equal(shot.domain, null)
    assert.equal(shot.flight.domainEnd, undefined)
    assert.equal(a.domainShots, 2)
    assert.equal(a.domainUntil, 3)
  }
  assert.equal(g.round, 3)
  assert.equal(g.gun, 1)
  const last = fire(s)
  assert.equal(last.domain, null)
  assert.equal(last.flight.domainEnd.side, 0)
  assert.equal(a.domainShots, 0)
  assert.equal(a.domainUntil, 0)
  assert.ok(a.energy > 0)
})

test('a winning shot clears the defeated domain without announcing a new one', () => {
  const g = table(), [a, b] = g.boats
  const s = new BattleSession(g, { reduced: true })
  b.energy = 87.5
  fire(s)
  fire(s)
  assert.equal(b.domainShots, 2)
  b.hp = 1
  a.energy = 87.5
  const { flight } = fire(s, .73)
  assert.equal(g.phase, 'over')
  assert.equal(flight.expansion, undefined)
  assert.equal(a.energy, ENERGY_CAP)
  assert.equal(a.domainUntil, 0)
  assert.equal(a.domainShots, 0)
  assert.equal(b.domainUntil, 0)
  assert.equal(b.domainShots, 0)
})

test('a ruler knockout can expand only while another opponent survives', () => {
  for (const reduced of [false, true]) for (const remaining of [false, true]) {
    const g = schoolMatch({ ...rookie(), ammo: 1, trait: 1, levels: [0, 5, 0, 0] }, 'twinPeaks')
    if (!remaining) g.boats[1].hp = 0
    const s = new BattleSession(g, { reduced, closeups: !reduced })
    const shooter = active(g)
    shooter.energy = 85
    assert.ok(s.apply(propose(g, 'aim', { angle: -13.75 * RAD })))
    const { flight } = fire(s, 1459 / 1520)
    assert.equal(flight.blackFlash.victim, 2)
    assert.equal(g.boats[2].hp, 0)
    assert.equal(g.phase === 'over', !remaining)
    assert.deepEqual(flight.expansion?.participants, remaining ? [0] : undefined)
    assert.equal(shooter.domainShots, remaining ? 2 : 0)
  }
})

for (const closeups of [false, true]) test(`one hit stop holds the projectile through the flash (closeups: ${closeups})`, () => {
  const g = schoolMatch(rookie(), 'dock')
  const s = new BattleSession(g, { closeups })
  s.apply(propose(g, 'move', { dz: -active(g).z }))
  for (let i = 0; i < 80 && s.voyage; i++) s.update(.025)
  assert.ok(s.shoot(.65, .45))
  for (let i = 0; i < 200 && !s.scored; i++) s.update(.025)
  const f = s.flight
  assert.equal(f.blackFlash.age, 0)
  assert.equal(f.blackFlash.victim, f.result.victim)
  assert.ok(f.blackFlash.incoming.x > 0 && f.blackFlash.incoming.y < 0)
  assert.notEqual(f.blackFlash.incoming, f.ball.velocity)
  const time = f.elapsed
  s.update(.04)
  assert.equal(f.elapsed, time)
  assert.equal(f.blackFlash.age, .04)
  s.update(.11)
  assert.equal(f.elapsed, time)
  s.update(.05)
  // The 40 ms after release must carry into the next step, including
  // the slower cinematic clock, without a second heavy-hit freeze.
  assert.ok(f.elapsed > time)
  assert.ok(f.elapsed - time <= (closeups ? .017 : .046))
  assert.deepEqual(s.stats[0], { shots: 1, hits: 1 })
})

test('a decisive ruler strike flashes at contact without changing damage or consuming randomness', () => {
  for (const reduced of [false, true]) {
    const g = schoolMatch(rookie(), 'dock')
    const s = new BattleSession(g, { reduced, closeups: !reduced, random: () => assert.fail('unexpected RNG') })
    assert.ok(s.apply(propose(g, 'move', { dz: -active(g).z })))
    for (let i = 0; i < 80 && s.voyage; i++) s.update(.025)
    const { flight, result } = fire(s, .65)
    assert.equal(result.part, 'ruler')
    assert.equal(result.damage, g.boats[1].max)
    assert.deepEqual(flight.blackFlash.hit, result.hit)
    assert.ok(flight.blackFlash.age > 0)
    assert.equal(g.phase, 'over')
  }
  const g = table()
  g.boats[1].hp = 1
  const { flight, result } = fire(new BattleSession(g), .73)
  assert.equal(result.part, 'hull')
  assert.equal(g.phase, 'over')
  assert.equal(flight.blackFlash, undefined)
})
