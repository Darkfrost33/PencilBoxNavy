import { test } from 'node:test'
import assert from 'node:assert/strict'
import practice from '../data/practice.json' with { type: 'json' }
import { active, createMatch, finishShot, propose, accept, applyImpact } from '../src/game.js'
import { startMatch } from '../src/matches.js'
import { Duel } from '../src/match-sync.js'
import { seatLabel } from '../src/formations.js'
import { campaignKey } from '../src/season.js'
import { roster } from '../src/loadouts.js'
import { FLEET, compileHull } from '../src/fleet.js'
import { AMMO, compileAmmo } from '../src/roster.js'

test('a restart builds new state, preserves explicit skins and keeps campaign saves separate', () => {
  const lineup = roster(true)
  lineup.skins[0] = -1
  const request = { kind: 'lineup', lineup }
  const game = startMatch(request)
  active(game).hp = 1
  const fresh = startMatch(request)
  assert.equal(active(fresh).skin, -1)
  assert.equal(active(fresh).hp, active(fresh).max)
  assert.equal(campaignKey('recess'), 'pencilbox.arcade.v1')
  assert.notEqual(campaignKey('junior'), campaignKey('recess'))
})
test('preview lineups resolve from IDs and team labels distinguish allies', () => {
  for (const shot of practice.shots) {
    const g = startMatch({ kind: 'shot', shot })
    assert.equal(g.boats[1].id, shot.hull)
    assert.equal(g.cpu, false)
  }
  const { boats } = startMatch({ kind: 'practice', spec: practice.squads })
  assert.equal(new Set(boats.map(seatLabel)).size, 6)
  assert.deepEqual(boats.map((b) => b.member), [1, 1, 2, 2, 3, 3])
  assert.throws(() => compileHull({ ...FLEET[0], art: 9 }), /Unsupported/)
  assert.throws(() => compileHull({ ...FLEET[0], lid: null }), /Unsupported/)
  assert.throws(() => compileAmmo({ ...AMMO.find((a) => a.spread), bounce: true }), /Bouncing/)
})
test('movement and checkpoints replay without localized names, in duels and free-for-alls', () => {
  for (const size of [2, 3, 4]) {
    const game = () => createMatch(Array(size).fill(0), false)
    const local = game(), remote = game()
    const guest = new Duel(1, assert.fail, assert.fail)
    const host = new Duel(0, (m) => guest.receive(structuredClone({ ...m, from: 0 })), assert.fail)
    const step = propose(local, 'aim', { angle: 0.08 })
    assert.ok(accept(local, step))
    host.action(step)
    guest.pump(remote, { history: [] }, { shadows() {} }, assert.fail, () => {})
    assert.equal(active(local).angle, active(remote).angle)
    applyImpact(local, { victim: 1, damage: 12, part: 'hull' })
    finishShot(local)
    assert.ok(host.settle(local))
    assert.doesNotMatch(JSON.stringify(guest.queue), /\p{Script=Han}|pilot|name|trait/u)
    assert.ok(guest.settle(remote))
    assert.equal(remote.turn, local.turn)
    assert.equal(remote.boats[1].hp, local.boats[1].hp)
    assert.equal(guest.serial, host.serial)
  }
})
test('a rejected remote checkpoint cannot partially mutate earlier seats', () => {
  const g = createMatch()
  const before = structuredClone(g)
  const guest = new Duel(1, assert.fail, () => false)
  const host = new Duel(0, (m) => guest.receive(structuredClone(m)), assert.fail)
  host.settle(g)
  guest.queue[0].boats[0].hp = 1
  guest.queue[0].boats[1].hp = -1
  assert.equal(guest.settle(g), false)
  assert.deepEqual(g, before)
})
