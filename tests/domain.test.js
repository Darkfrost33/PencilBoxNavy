import { test } from 'node:test'
import assert from 'node:assert/strict'
import { active, bearing, createMatch, propose } from '../src/game.js'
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
    assert.equal(active(g).domainUntil, 2)
  }
  const gain = damage => energyGain({ part: 'hull', damage })
  assert.ok(gain(0) < gain(10) && gain(10) < gain(20) && gain(20) < gain(40))
  assert.equal(energyGain({ damage: 10, opening: { damage: 10 }, others: [{ damage: 10 }] }), gain(30))
  assert.equal(energyGain({ damage: 10, pellets: [{ part: 'hull' }, { part: 'hull' }] }), gain(10))
  assert.equal(energyGain({ damage: 10, pellets: [{ part: 'ruler' }] }), energyGain({ part: 'ruler', damage: 10 }))
})

test('a canceled charge earns nothing and the eighth real miss expands only after impact', () => {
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
  }
  assert.equal(g.round, 9)
  const blocked = fire(s)
  assert.deepEqual(blocked.domain, { target: 1, guaranteed: false })
  assert.equal(blocked.result.damage, 0)
  assert.deepEqual(g.boats.map(b => b.domainUntil), [0, 9])
  const clear = fire(s)
  assert.deepEqual(clear.domain, { target: 0, guaranteed: true })
  assert.equal(clear.result.part, 'hull')
  assert.ok(clear.result.damage > 0)
  assert.deepEqual(g.boats.map(b => b.domainUntil), [0, 0])
  assert.ok(table().boats.every(b => !b.energy && !b.domainUntil))
})

test('three-way clashes cancel only between active owners and never switch targets', () => {
  for (const side of [1, 2]) {
    const g = table([0, 0, 0])
    const [a, b, c] = g.boats
    a.domainUntil = b.domainUntil = 2
    a.angle += bearing(a, g.boats[side], 0)
    const shot = fire(new BattleSession(g, { reduced: true }))
    assert.deepEqual(shot.domain, { target: side, guaranteed: side === 2 })
    assert.equal(shot.result.damage > 0, side === 2)
    if (side === 2) assert.equal(shot.result.victim, 2)
    assert.equal(b.hp, b.max)
    b.angle += bearing(b, a, 0)
    assert.deepEqual(domainShot(g, 0), { target: 0, guaranteed: false })
    b.angle += bearing(b, c, 0)
    assert.deepEqual(domainShot(g, 0), { target: 2, guaranteed: true })
    g.turn = 2
    assert.equal(domainShot(g, 0), null)
    c.energy = 87.5
    assert.deepEqual(chargeDomain(g, miss), [0, 1, 2])
    assert.equal(domainShot(g, 0).guaranteed, false)
  }
})

test('a twin keeps its domain for both barrels of its next full turn', () => {
  const g = table([3, 0])
  const s = new BattleSession(g, { reduced: true })
  const a = active(g)
  a.energy = 87.5
  assert.equal(fire(s).domain, null)
  assert.equal(g.gun, 1)
  assert.equal(fire(s).domain.guaranteed, true)
  assert.equal(g.turn, 1)
  assert.equal(fire(s).domain, null)
  assert.equal(g.round, 2)
  assert.equal(fire(s).domain.guaranteed, true)
  assert.equal(a.domainUntil, 2)
  assert.equal(fire(s).domain.guaranteed, true)
  assert.equal(a.domainUntil, 0)
  assert.ok(a.energy > 0)
})

test('a domain cannot discover a hidden boat using its private collision position', () => {
  const g = table()
  active(g).domainUntil = 2
  startRecon(g, 0, { sight: 2, shellSight: 1, flareShots: 2 })
  assert.equal(domainShot(g, 0), null)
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
