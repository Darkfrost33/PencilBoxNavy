import { test } from 'node:test'
import assert from 'node:assert/strict'
import { active, accept, createMatch, propose, RAD, snapshot } from '../src/game.js'
import { dragPreview } from '../src/controls.js'
import { rookie, schoolMatch } from '../src/season.js'
import { CLASS } from '../src/roster.js'
import { t } from '../src/i18n.js'

function preview(g, mode, args, title) {
  const before = snapshot(g)
  const action = propose(g, mode, args)
  assert.equal(action.issue, '')
  const text = dragPreview(g, action)
  assert.deepEqual(snapshot(g), before)
  assert.ok(accept(g, action))
  const budget = action.sprint ? t('drag.sprint', { left: before.ap }) :
    t('drag.cost', { cost: before.ap - g.ap, left: g.ap })
  assert.equal(text, title + '\n' + budget)
}
const move = (action, distance) => t('drag.distance', { action, distance })

test('one gesture shows its own distance, while evasion uses the turn origin', () => {
  const g = createMatch()
  preview(g, 'move', { dx: 1.5 }, move(t('drag.move'), 75))
  preview(g, 'move', { dx: 0.5 }, move(t('drag.evade'), 25))
  preview(g, 'aim', { angle: -12.3 * RAD }, t('drag.cw', { degrees: '12.3' }))
  preview(g, 'aim', { angle: 0.2 * RAD }, t('drag.ccw', { degrees: '0.2' }))
})

test('the ruler percentage refers to the selected barrel, including after shot one', () => {
  const g = createMatch([3, 0])
  g.gun = 1
  g.followUp = true
  preview(g, 'ruler', { value: 0.25 }, t('drag.retract', { value: 25 }))
  preview(g, 'ruler', { value: 0.7 }, t('drag.extend', { value: 70 }))
  assert.equal(active(g).extensions[0], 0.5)
})

test('dock, supply, free sprint and irreversible exploration take priority over generic movement', () => {
  preview(schoolMatch(rookie()), 'move', { dz: -3.4 }, move(t('drag.depart'), 170))
  const pilot = CLASS.findIndex((p) => p.skill === 'sprint')
  const g = createMatch([0, 1], true, [pilot, 1])
  const label = t('supply.shield')
  g.supply = { kind: 'shield', label, x: active(g).x + 2.1, z: active(g).z }
  preview(g, 'move', { dx: 2.1 }, move(t('drag.preview', { item: label }), 105))
  assert.equal(g.ap, 60)
  g.recon = {}
  preview(g, 'move', { dx: 0.2 }, move(t('world.commitMove'), 10))
})

test('invalid previews show the rejection and never promise the sprint refund', () => {
  const g = schoolMatch(rookie())
  const blocked = propose(g, 'move', { dx: 2.1 })
  assert.equal(dragPreview(g, blocked), t('move.dock') + '\n' + t('drag.invalid'))
  active(g).perk = CLASS.find((p) => p.skill === 'sprint')
  g.ap = 1
  const denied = propose(g, 'move', { dz: -3.4 })
  assert.ok(denied.sprint)
  assert.equal(dragPreview(g, denied), t('drag.shortage', { cost: denied.cost, ap: 1 }) + '\n' + t('drag.invalid'))
  assert.equal(g.ap, 1)
})
