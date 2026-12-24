import { test } from 'node:test'
import assert from 'node:assert/strict'
import { active, accept, combat, createMatch, createMatchFromSpec, gauge, propose, RAD, target } from '../src/game.js'
import practice from '../data/practice.json' with { type: 'json' }
import { Flight } from '../src/physics.js'
import { AMMO, CLASS } from '../src/roster.js'
import { MAPS } from '../src/grounds.js'
import { rookie, schoolMatch } from '../src/season.js'
import { dockTip } from '../src/training.js'
import { prepareMeter, renderPower } from '../src/charge.js'
import { renderSight } from '../src/scope.js'
import { t } from '../src/i18n.js'

test('the starter lesson suggests a real shot only from the instructed position', () => {
  const g = schoolMatch(rookie())
  const b = active(g)
  const generic = t('coach.fire')
  assert.equal(dockTip(g), generic)
  assert.ok(accept(g, propose(g, 'move', { dz: -b.z })))
  assert.equal(dockTip(g), t('coach.firstShot', { power: 65 }))
  const f = new Flight(g, .65)
  let result
  for (let i = 0; !result && i < 100; i++) result = f.tick(.05)
  assert.equal(result.damage, target(g).hp)
  for (const override of [{ stageId: 'chase' }, { round: 2 }, { turn: 1 }, { followUp: true }])
    assert.equal(dockTip({ ...g, ...override }), generic)
  const brick = AMMO.findIndex((a) => a.id === 'brick')
  for (const override of [
    { x: b.x + 1 }, { z: .7 }, { angle: 4 * RAD }, { shims: [.01] }, { extensions: [.51] },
    { id: 'sun' }, { loads: [brick] }, { perk: { skill: 'memory' } },
  ]) assert.equal(dockTip({ ...g, boats: [{ ...b, ...override }, target(g)] }), generic)
})

function meter() {
  const ids = { powerNote: {}, lastMark: { style: {} }, pierceMark: { style: {} }, lastPower: {} }
  ids.piercePower = { classList: { toggle: (key, value) => { ids.piercePower[key] = value } } }
  return ids
}

test('a shared display shows the active boat’s last shot, including zero, without changing the memory pause', () => {
  const ids = meter()
  const g = createMatch([0, 1], false, [CLASS.findIndex((c) => c.skill === 'memory'), 1])
  const b = active(g)
  prepareMeter(g, ids)
  renderPower(ids, .65)
  assert.equal(ids.powerNote.textContent, '65%')
  assert.ok(ids.lastMark.hidden && ids.lastPower.hidden && ids.pierceMark.hidden)
  b.lastPower = .5
  prepareMeter(g, ids)
  assert.equal(ids.lastMark.style.bottom, '50%')
  assert.equal(ids.lastPower.textContent, t('scope.previous', { power: 50 }))
  for (const elapsed of [.8, .92, 1]) {
    renderPower(ids, gauge(elapsed, b))
    assert.equal(ids.powerNote.textContent, '50%')
  }
  g.turn = 1
  prepareMeter(g, ids)
  assert.ok(ids.lastMark.hidden && ids.lastPower.hidden)
  active(g).lastPower = 0
  prepareMeter(g, ids)
  assert.ok(!ids.lastMark.hidden && !ids.lastPower.hidden)
  assert.equal(ids.lastMark.style.bottom, '0%')
})

test('the pierce cue agrees with the actual flight at the threshold and disappears without cover', () => {
  const ids = meter()
  const books = MAPS.findIndex((m) => m.id === 'books')
  const pilot = CLASS.findIndex((c) => c.skill === 'pierce')
  const g = createMatch([0, 1], false, [pilot, 1], [0, 0], books)
  active(g).lastPower = combat.piercePower
  prepareMeter(g, ids)
  assert.ok(!ids.pierceMark.hidden && !ids.piercePower.hidden && !ids.lastMark.hidden)
  assert.equal(ids.pierceMark.style.bottom, ids.lastMark.style.bottom)
  for (const power of [combat.piercePower - .001, combat.piercePower, 1]) {
    renderPower(ids, power)
    const shot = new Flight(g, power)
    assert.equal(ids.piercePower.ready, shot.pierce)
    assert.equal(parseInt(ids.powerNote.textContent) >= combat.piercePower * 100, shot.pierce)
  }
  g.turn = 1
  prepareMeter(g, ids)
  assert.ok(ids.pierceMark.hidden && ids.piercePower.hidden)
  g.turn = 0
  g.ground = { ...MAPS[books], blocks: [] }
  prepareMeter(g, ids)
  assert.ok(ids.pierceMark.hidden && ids.piercePower.hidden)
})

test('scope and meter round the previous shot down near the threshold only when piercing is possible', () => {
  const pilot = CLASS.find((c) => c.skill === 'pierce').id
  const { arena, seats } = practice.world
  const g = createMatchFromSpec({ arena, seats: [{ ...seats[0], pilot }, seats[1]] })
  const ids = { ...meter(), bearingDial: {}, scopeRange: {}, scopeWind: {} }
  const board = { scope: true, scopeCenter: { x: 50, y: 50 }, screen: () => board.scopeCenter }
  const threshold = Math.round(combat.piercePower * 100)
  function check(power, expected) {
    active(g).lastPower = power
    prepareMeter(g, ids)
    renderSight(g, ids, board)
    assert.equal(ids.lastPower.textContent, t('scope.previous', { power: expected }))
    assert.ok(ids.scopeWind.textContent.endsWith(ids.lastPower.textContent))
  }
  check(combat.piercePower - .001, threshold - 1)
  check(combat.piercePower, threshold)
  g.turn = 1
  check(combat.piercePower - .001, threshold)
  g.turn = 0
  g.ground = { ...g.ground, blocks: [] }
  check(combat.piercePower - .001, threshold)
})
