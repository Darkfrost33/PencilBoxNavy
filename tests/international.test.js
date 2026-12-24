import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  AP, FLEET, accept, active, applyImpact, arenaAim, commitPosition, estimate, finishShot,
  isCPU, legal, prepareTurn, propose, target, winningTeam,
} from '../src/game.js'
import { mapFor, wind } from '../src/grounds.js'
import { t } from '../src/i18n.js'
import { SHIPS, shipById } from '../src/naval.js'
import { Flight } from '../src/physics.js'
import { observeFleet, recordSalvo } from '../src/recon.js'
import { CLASS, HERO, defaultSkin } from '../src/roster.js'
import { cpuArc, cpuPlan, cpuRuler } from '../src/tactics.js'
import {
  INTERNATIONAL, ROUTE, STAGES, balance, campaignKey, campaignWon, cupLoadout, graduate, readSeason,
  rookie, saveSeason, schoolMatch, stageNumber, teammates, totalCleared, unlocked, unlockedSkins,
  upgrades, validSeason,
} from '../src/season.js'

const legacy = { cleared: 12, levels: [5, 5, 1, 1], hull: 0, ammo: 0, trait: -1 }
const key = campaignKey('recess')
const completed = { ...legacy, international: 7 }
const pilot = (id) => CLASS.findIndex((p) => p.id === id)
const middle = () => 0.5

function storage(context) {
  const prior = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const records = new Map([[key, JSON.stringify(legacy)]])
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (k) => records.get(k), setItem: (k, v) => records.set(k, v) },
  })
  context.after(() => prior ? Object.defineProperty(globalThis, 'localStorage', prior) : delete globalThis.localStorage)
  return records
}

test('Recess completion unlocks only the first international match and keeps both chapter bounds', () => {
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
  for (const enemy of game.boats.filter((b) => b.team !== active(game).team)) enemy.hp = 0
  finishShot(game)
  assert.ok(!graduate(s, { ...game, naval: false }))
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

test('the seven national captains keep their identities and art across every legal ship combination', () => {
  const expected = [
    ['sumi', 'rin', 'JP', 'atlas'], ['samba', 'bia', 'BR', 'shoals'],
    ['aegean', 'nikos', 'GR', 'atlas'], ['viaduct', 'misha', 'RU', 'beacons'],
    ['ice', 'aino', 'FI', 'shoals'], ['tea', 'ravi', 'GB', 'beacons'], ['ninth', 'hank', 'US', 'atlas'],
  ]
  const ids = (role) => SHIPS.filter((ship) => ship.role === role).map((ship) => ship.id)
  const kits = ids('main').flatMap((main) => ids('scout').flatMap((scout) =>
    ids('support').map((support) => ({ ...cupLoadout(completed), main, scout, support }))))
  assert.ok(kits.length >= 12)
  assert.deepEqual(new Set(SHIPS.map((ship) => ship.hull)), new Set(FLEET.map((hull) => hull.id)))
  for (const [i, stage] of INTERNATIONAL.entries()) {
    for (const cup of kits) {
      const g = schoolMatch({ ...completed, cup }, stage.id)
      const map = mapFor(g), rival = g.boats[1]
      assert.deepEqual([g.stageId, rival.perk.id, rival.perk.country, map.arena], expected[i])
      assert.deepEqual(g.countries, ['CN', rival.perk.country])
      assert.equal(rival.perk.division, 'open')
      assert.equal(rival.perk.portrait, rival.perk.id)
      assert.equal(defaultSkin(rival.pilot), -1)
      assert.equal(rival.name, t('pilot.' + rival.perk.id + '.gear'))
      assert.equal(active(g).pilot, HERO)
      assert.ok(g.naval && g.local && g.recon)
      assert.deepEqual(g.boats.map((b) => b.teamSlot), [0, 1, 0, 1, 0, 1])
      assert.deepEqual(g.boats.map((b) => b.ship.id),
        [cup.main, stage.main, cup.scout, stage.scout, cup.support, stage.support])
      assert.deepEqual(g.boats.map((b) => b.ship.role), ['main', 'main', 'scout', 'scout', 'support', 'support'])
      assert.equal(new Set(g.boats.map((b) => b.perk.id)).size, 6)
      assert.deepEqual(g.boats.filter((b) => b.unit).map((b) => b.unit), ['scout', 'support'])
      assert.equal(stageNumber(g.stage), i + 1)
      assert.ok(map.name && map.hint && map.noSupplies)
      g.round = 3
      for (const b of g.boats) {
        assert.ok(!b.boss && b.perk.division !== 'staff')
        assert.equal(b.id, b.ship.hull)
        assert.ok(b.loads.every((slot) => slot === b.ship.ammoSlot))
        assert.equal(legal(b, g.boats.filter((o) => o !== b), map, g.props), '')
        g.turn = b.side
        g.ap = AP
        b.hp = 1
        prepareTurn(g)
        assert.equal(isCPU(g), b.side !== 0)
        assert.equal(g.supply, null)
      }
    }
  }
})

test('campaign upgrades apply only to the captain and the two chapters keep distinct loadouts', () => {
  const cup = { ...cupLoadout(legacy), main: 'broadside', scout: 'pathfinder', support: 'jammer', trait: pilot('gu') }
  const s = { ...legacy, cup, trait: pilot('shen'), skin: defaultSkin(pilot('pi')) }
  assert.ok(validSeason(s))
  const original = schoolMatch(s, ROUTE.at(-1).id)
  assert.equal(active(original).perk.skill, 'paint')
  assert.equal(active(original).skin, s.skin)
  const [hero, , scout, , support] = schoolMatch(s).boats
  assert.equal(hero.perk.skill, 'vip')
  assert.equal(hero.skin, defaultSkin(cup.trait))
  assert.equal(hero.shield, CLASS[cup.trait].shields)
  const main = shipById(cup.main)
  assert.equal(hero.max, main.hp + s.levels[0] * upgrades.hp)
  assert.equal(hero.perk.hit, 1 + s.levels[1] * upgrades.hit)
  assert.equal(hero.speed, main.speed * (1 + s.levels[2] * upgrades.move))
  assert.equal(hero.turn, main.turn * (1 + s.levels[3] * upgrades.turn))
  for (const [boat, index] of [[scout, cup.scoutPilot], [support, cup.supportPilot]]) {
    assert.equal(boat.pilot, index)
    assert.equal(boat.perk.skill, CLASS[index].skill)
    assert.equal(boat.skin, defaultSkin(index))
    assert.equal(boat.max, boat.ship.hp)
    assert.equal(boat.speed, boat.ship.speed)
    assert.equal(boat.turn, boat.ship.turn)
  }
})

test('a surviving teammate can earn the reward after the captain sinks, but a loss or replay cannot', () => {
  const run = structuredClone(legacy)
  const g = schoolMatch(run)
  finishShot(g)
  g.boats[0].hp = 0
  for (const gun of g.boats[1].guns.keys()) {
    assert.equal(g.gun, gun)
    finishShot(g)
  }
  assert.equal(g.turn, 2)
  assert.equal(g.phase, 'aim')
  assert.ok(isCPU(g))
  assert.ok(!graduate(run, g))
  const loss = schoolMatch(run)
  finishShot(loss)
  for (const b of loss.boats) if (b.team !== active(loss).team) b.hp = 0
  finishShot(loss)
  assert.ok(!campaignWon(loss) && !graduate(run, loss))
  for (const b of g.boats) if (b.team !== active(g).team) b.hp = 0
  finishShot(g)
  assert.ok(campaignWon(g) && graduate(run, g))
  assert.equal(balance(run), 1)
  assert.ok(!graduate(run, g))
  assert.equal(schoolMatch(run, g.stageId).boats[0].hp, g.boats[0].max)
  assert.equal(schoolMatch(run).stageId, INTERNATIONAL[1].id)
})

test('saved fleet IDs restore student choices and invalid fleets cannot erase earned progress', (context) => {
  const records = storage(context)
  const cup = { ...cupLoadout(completed), main: 'broadside', support: 'decoy', trait: INTERNATIONAL[0].pilot }
  const run = { ...completed, cup }
  assert.ok(saveSeason(run))
  const saved = JSON.parse(records.get(key))
  assert.deepEqual(saved.ids.cup, {
    ...cup, trait: 'rin', scoutPilot: CLASS[cup.scoutPilot].id, supportPilot: CLASS[cup.supportPilot].id,
  })
  assert.equal(saved.cup, undefined)
  saved.cup = { ...cup, scoutPilot: 999 }
  records.set(key, JSON.stringify(saved))
  assert.deepEqual(readSeason(), run)
  assert.ok(teammates(run).every((slot) => CLASS[slot].division !== 'staff'))
  for (const invalid of [
    { scoutPilot: pilot('zhou') }, { scoutPilot: cup.supportPilot }, { supportPilot: INTERNATIONAL[0].pilot },
    { main: cup.scout }, { scout: 'missing' }, { support: cup.main }, { trait: CLASS.length },
  ]) {
    const bad = { ...run, cup: { ...cup, ...invalid } }
    assert.ok(!validSeason(bad))
    assert.throws(() => saveSeason(bad))
    assert.throws(() => schoolMatch(bad, INTERNATIONAL[0].id), /loadout/)
  }
  assert.ok(!validSeason({ ...legacy, cup }))
  for (const broken of [{ support: 'retired' }, { scoutPilot: 'retired' }, { supportPilot: saved.ids.cup.scoutPilot }]) {
    const ids = { ...saved.ids, cup: { ...saved.ids.cup, ...broken } }
    records.set(key, JSON.stringify({ ...saved, ids }))
    assert.deepEqual(readSeason(), completed)
  }
  records.set(key, JSON.stringify({ ...saved, ids: { ...saved.ids, campaign: 'other' } }))
  assert.deepEqual(readSeason(), rookie())
})

function fire(g, power) {
  commitPosition(g)
  g.shotSeed = middle()
  const flight = new Flight(g, power)
  let hit
  while (!hit && flight.elapsed < 8) {
    hit = flight.tick(0.1)
    observeFleet(g, flight)
  }
  assert.ok(hit)
  if (flight.relay) g.props[flight.relay.id].spent = true
  applyImpact(g, hit)
  finishShot(g)
  return hit
}

test('each opposing captain can hit a reported contact with every gun and scouts can then move', () => {
  const cup = { ...cupLoadout(completed), support: 'bulwark' }
  for (const stage of INTERNATIONAL) {
    const g = schoolMatch({ ...completed, cup }, stage.id)
    finishShot(g)
    assert.ok(!g.recon.charts[1].visible.has(0))
    recordSalvo(g, { hit: g.boats[0] })
    assert.ok(g.recon.charts[1].visible.has(0))
    for (const gun of g.boats[1].guns.keys()) {
      assert.equal(g.turn, 1)
      assert.equal(g.gun, gun)
      const { move, angle } = cpuPlan(g, middle)
      assert.equal(g.recon.order.x, g.boats[0].x)
      if (!g.followUp) {
        assert.ok(accept(g, move))
        assert.ok(accept(g, propose(g, 'aim', { angle })))
      }
      active(g).shims[g.gun] = cpuArc(g)
      assert.ok(accept(g, propose(g, 'ruler', { value: cpuRuler(g, middle) })))
      const hit = fire(g, estimate(g, middle))
      assert.equal(hit.victim, 0)
      assert.ok(hit.damage > 0, stage.id)
    }
    assert.equal(g.turn, 2)
    const { move } = cpuPlan(g, middle)
    assert.ok(move.cost > 0 && accept(g, move))
  }
})

test('a legacy save can clear the international route with live physics and reload each reward', (context) => {
  const records = storage(context)
  const s = readSeason()
  assert.deepEqual(s, { ...legacy, international: 0 })
  assert.equal(records.get(key), JSON.stringify(legacy))
  assert.ok(saveSeason(s))
  assert.deepEqual(JSON.parse(records.get(key)).ids.stages, ROUTE.map(({ id }) => id))
  const skins = unlockedSkins(s)
  for (const [i, stage] of INTERNATIONAL.entries()) {
    const g = schoolMatch(s)
    assert.equal(g.stageId, stage.id)
    assert.equal(g.campaignId, 'international')
    assert.ok(!graduate(s, g))
    assert.ok(!unlocked(s).includes(stage.pilot))
    // This deterministic marksmanship exercise gives the home side known
    // coordinates. The sparring fleet fires short. All six ships use real shots.
    for (let shot = 0; g.phase !== 'over' && shot < 60; shot++) {
      const b = active(g)
      let power = 0.05
      if (b.team === g.boats[0].team) {
        b.shims[g.gun] = 1
        const solution = arenaAim(b, target(g), g.gun, wind(g))
        if (!g.followUp) assert.ok(accept(g, propose(g, 'aim', { angle: solution.angle })))
        power = solution.power
      }
      fire(g, power)
    }
    assert.equal(winningTeam(g), g.boats[0].team)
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
  s.cup = { ...cupLoadout(s), trait: s.trait }
  s.levels = [5, 5, 5, 4]
  assert.equal(balance(s), 0)
  assert.ok(saveSeason(s))
  assert.equal(JSON.parse(records.get(key)).ids.trait, CLASS[s.trait].id)
  const hero = active(schoolMatch(readSeason(), STAGES.at(-1).id))
  assert.equal(hero.perk.skill, 'pierce')
  assert.equal(hero.perk.id, 'captain')
  assert.equal(hero.perk.country, 'CN')
})
