import { test } from 'node:test'
import assert from 'node:assert/strict'
import practice from '../data/practice.json' with { type: 'json' }
import { active, isCPU } from '../src/game.js'
import { startMatch } from '../src/matches.js'
import { ROUTE, campaignKey, previewSeason } from '../src/season.js'
import { FLEET, compileHull } from '../src/fleet.js'
import { AMMO, compileAmmo } from '../src/roster.js'

test('a restart builds new state, preserves explicit skins and keeps campaign saves separate', () => {
  const run = { ...previewSeason(2), skin: -1 }
  const request = { kind: 'campaign', stage: 'longShot' }
  const game = startMatch(request, run)
  active(game).hp = 1
  const fresh = startMatch(request, run)
  assert.equal(active(fresh).skin, -1)
  assert.equal(active(fresh).hp, active(fresh).max)
  assert.equal(campaignKey('recess'), 'pencilbox.arcade.v1')
  assert.notEqual(campaignKey('junior'), campaignKey('recess'))
})
test('preview shots resolve from IDs and reject invalid equipment', () => {
  for (const shot of practice.shots) {
    const g = startMatch({ kind: 'shot', shot })
    assert.equal(g.boats[1].id, shot.hull)
    assert.equal(g.cpu, false)
  }
  assert.throws(() => compileHull({ ...FLEET[0], art: 9 }), /Unsupported/)
  assert.throws(() => compileHull({ ...FLEET[0], lid: null }), /Unsupported/)
  assert.throws(() => compileAmmo({ ...AMMO.find((a) => a.spread), bounce: true }), /Bouncing/)
})

test('the twelve school challenges always have a single player, including multi-opponent rounds', () => {
  const rivals = ['chen', 'zhao', 'qiu', 'wang', 'shen', 'xu', 'pi', 'shi', 'gu', 'lin', 'zhou', 'yan']
  const hp = [39, 67, 78, 135, 105, 105, 88, 140, 140, 128, 150, 153]
  assert.equal(ROUTE.length, rivals.length)
  for (const [index, stage] of ROUTE.entries()) {
    const game = startMatch({ kind: 'campaign', stage: stage.id }, previewSeason(index))
    assert.equal(game.boats.length, ({ twinPeaks: 3, relay: 3, waves: 4 })[stage.id] ?? 2)
    assert.equal(game.boats[1].perk.id, rivals[index])
    assert.equal(game.boats[1].hp, hp[index])
    assert.equal(new Set(game.boats.map(b => b.team)).size, game.boats.length)
    for (const b of game.boats) {
      game.turn = b.side
      assert.equal(isCPU(game), b.side !== 0)
    }
  }
  for (const kind of ['home', 'lineup', 'online', 'local', 'practice', 'worldCup'])
    assert.throws(() => startMatch({ kind }), /Unknown match type/)
  assert.throws(() => startMatch({ kind: 'campaign', stage: 'sumi' }, previewSeason(12)), /Unknown/)
})
