import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  AP, FLEET, accept, active, applyImpact, commitPosition, estimate, finishShot, inSupply, legal,
  plan, prepareTurn, propose, target,
} from '../src/game.js'
import { mapFor, wind } from '../src/grounds.js'
import { Flight } from '../src/physics.js'
import { CLASS, HERO, defaultSkin } from '../src/roster.js'
import { cpuArc, cpuPlan, cpuRuler } from '../src/tactics.js'
import {
  INTERNATIONAL, ROUTE, STAGES, balance, campaignKey, graduate, readSeason, rookie, saveSeason,
  schoolMatch, stageNumber, totalCleared, unlocked, unlockedSkins, validSeason,
} from '../src/season.js'

const legacy = { cleared: 12, levels: [5, 5, 1, 1], hull: 0, ammo: 0, trait: -1 }
const key = campaignKey('recess')

test('Recess completion unlocks only the first international duel and keeps both chapter bounds', () => {
  const s = { ...legacy, cleared: 11, levels: [5, 5, 1, 0] }
  assert.equal(ROUTE.length, 12)
  assert.equal(INTERNATIONAL.length, 7)
  assert.ok(!validSeason({ ...s, international: 1 }))
  for (const international of [-1, 1.5, 8, '3', null]) assert.ok(!validSeason({ ...legacy, international }))
  assert.throws(() => schoolMatch(s, INTERNATIONAL[0].id), /Locked/)
  const last = schoolMatch(s)
  target(last).hp = 0
  finishShot(last)
  assert.ok(graduate(s, last))
  assert.equal(s.cleared, 12)
  assert.equal(schoolMatch(s).stageId, INTERNATIONAL[0].id)
  assert.throws(() => schoolMatch(s, INTERNATIONAL[1].id), /Locked/)
  const game = schoolMatch(s)
  target(game).hp = 0
  finishShot(game)
  assert.ok(!graduate(s, { ...game, campaignId: last.campaignId }))
  assert.ok(!graduate(s, { ...game, stageId: last.stageId }))
  assert.ok(!graduate(s, { ...game, turn: 1 }))
  assert.ok(graduate(s, game))
  assert.ok(!graduate(s, game))
  assert.equal(s.international, 1)
  assert.equal(s.cleared, 12)
  assert.ok(!graduate(s, last))
  assert.equal(schoolMatch(s, 11).stageId, last.stageId)
  assert.equal(totalCleared(s), 13)
  Object.assign(s, rookie())
  assert.ok(validSeason(s))
  assert.throws(() => schoolMatch(s, 12), /Locked/)
})

test('all hulls fit the seven international boards and both players can reach the first supply', () => {
  const s = { ...legacy, international: 7 }
  const expected = [
    ['rin', 'JP', 'fish'], ['bia', 'BR', 'star'], ['nikos', 'GR', 'star'], ['misha', 'RU', 'sun'],
    ['aino', 'FI', 'sun'], ['ravi', 'GB', 'star'], ['hank', 'US', 'sun'],
  ]
  for (const [i, stage] of INTERNATIONAL.entries()) {
    for (const hull of FLEET.keys()) {
      const g = schoolMatch({ ...s, hull }, stage.id)
      const map = mapFor(g), rival = target(g)
      assert.deepEqual([rival.perk.id, rival.perk.country, rival.id], expected[i])
      assert.equal(rival.perk.division, 'open')
      assert.equal(rival.perk.portrait, rival.perk.id)
      assert.equal(defaultSkin(rival.pilot), -1)
      assert.equal(active(g).pilot, HERO)
      assert.equal(map.arena, i === 2 ? 'atlas' : undefined)
      assert.equal(stageNumber(g.stage), i + 1)
      assert.ok(map.name && map.hint)
      g.round = 3
      for (g.turn = 0; g.turn < 2; g.turn++) {
        const b = active(g)
        assert.equal(legal(b, target(g), map, g.props), '')
        g.ap = AP
        prepareTurn(g)
        const { x, z } = g.supply
        assert.ok(accept(g, propose(g, 'move', { dx: x - b.x, dz: z - b.z })), stage.id)
        assert.ok(inSupply(g))
      }
    }
  }
})

test('each international CPU can move, aim and hit the stationary starter without random error', () => {
  const middle = () => 0.5
  for (const stage of INTERNATIONAL) {
    const g = schoolMatch({ ...legacy, international: 7 }, stage.id)
    finishShot(g)
    const { move, angle } = cpuPlan(g, middle)
    assert.ok(accept(g, move))
    assert.ok(accept(g, propose(g, 'aim', { angle })))
    active(g).shims[g.gun] = cpuArc(g)
    assert.ok(accept(g, propose(g, 'ruler', { value: cpuRuler(g, middle) })))
    commitPosition(g)
    g.shotSeed = middle()
    const hit = new Flight(g, estimate(g, middle)).tick(7)
    assert.ok(hit.damage > 0, stage.id)
  }
})

test('a legacy save can clear the international route with live physics and reload each reward', (t) => {
  const prior = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const records = new Map([[key, JSON.stringify(legacy)]])
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (k) => records.get(k), setItem: (k, v) => records.set(k, v) },
  })
  t.after(() => prior ? Object.defineProperty(globalThis, 'localStorage', prior) : delete globalThis.localStorage)
  const s = readSeason()
  assert.deepEqual(s, legacy)
  assert.ok(saveSeason(s))
  assert.equal(records.get(key), JSON.stringify(legacy))
  const skins = unlockedSkins(s)
  for (const [i, stage] of INTERNATIONAL.entries()) {
    const g = schoolMatch(s)
    assert.equal(g.stageId, stage.id)
    assert.equal(g.campaignId, 'international')
    assert.ok(!graduate(s, g))
    assert.ok(!unlocked(s).includes(stage.pilot))
    // As in the original campaign test, the sparring partner always fires short.
    // Compensate for the breeze and use a high arc over the final book wall.
    for (let shot = 0; g.phase !== 'over' && shot < 16; shot++) {
      const b = active(g)
      b.shims[0] = stage.id === 'ninth' ? 0.6 : 0
      const angle = plan(g, () => 0.5).angle + (stage.id === 'samba' ? wind(g) * 0.03 : 0)
      assert.ok(accept(g, propose(g, 'aim', { angle })))
      commitPosition(g)
      g.shotSeed = 0.5
      const flight = new Flight(g, g.turn ? 0.05 : estimate(g, () => 0.5))
      const hit = flight.tick(7)
      if (flight.relay) g.props[flight.relay.id].spent = true
      applyImpact(g, hit)
      finishShot(g)
    }
    assert.ok(graduate(s, g), stage.id)
    assert.ok(!graduate(s, g))
    assert.equal(balance(s), i + 1)
    assert.deepEqual(unlockedSkins(s), skins)
    assert.ok(unlocked(s).includes(stage.pilot))
    assert.equal(s.cleared, ROUTE.length)
    assert.equal(s.international, i + 1)
    assert.ok(saveSeason(s))
    assert.deepEqual(readSeason(), s)
  }
  s.trait = INTERNATIONAL.at(-1).pilot
  s.levels = [5, 5, 5, 4]
  assert.equal(balance(s), 0)
  assert.ok(saveSeason(s))
  assert.equal(JSON.parse(records.get(key)).ids.trait, CLASS[s.trait].id)
  const hero = active(schoolMatch(readSeason(), STAGES.at(-1).id))
  assert.equal(hero.perk.skill, 'pierce')
  assert.equal(hero.perk.id, 'captain')
  assert.equal(hero.perk.country, 'CN')
})
