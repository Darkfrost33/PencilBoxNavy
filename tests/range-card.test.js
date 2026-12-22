import assert from 'node:assert/strict'
import { test } from 'node:test'
import { NAVAL_CELL, wind } from '../src/grounds.js'
import { muzzle } from '../src/game.js'
import { Flight } from '../src/physics.js'
import { rangeCard, waterRange } from '../src/range-card.js'
import { cupLoadout, previewSeason, schoolMatch, STAGES } from '../src/season.js'

function battle(stage, main) {
  const run = previewSeason(STAGES.length)
  run.cup = { ...cupLoadout(run), main }
  return schoolMatch(run, stage)
}

test('range card predictions match real open-water splashes and wind on both launcher types', () => {
  for (const stage of ['sumi', 'samba', 'ice']) {
    for (const main of ['broadside', 'dreadnought']) {
      const g = battle(stage, main)
      const b = g.boats[0]
      b.angle = Math.PI // shoot away from the fleet, parallel to the chart axis
      for (const gun of b.guns.keys()) {
        g.gun = gun
        for (const shim of [-1, 0, 1]) {
          b.shims[gun] = shim
          for (const extension of [0, .5, 1]) {
            b.extensions[gun] = extension
            for (const power of [.5, .9, 1]) {
              const { cells, drift } = waterRange(b, gun, extension, power, wind(g))
              const result = new Flight(g, power).tick(10)
              assert.equal(result.part, 'desk')
              const forward = Math.abs(result.hit.x - b.x) / NAVAL_CELL
              const lateral = Math.abs(result.hit.z - muzzle(b, gun).z) / NAVAL_CELL
              // The live eraser tumbles and can hit on an edge before its centre lands.
              assert.ok(Math.abs(forward - cells) < .18, [stage, main, shim, forward, cells].join(' '))
              assert.ok(Math.abs(lateral - drift) < .1, [stage, main, shim, lateral, drift].join(' '))
            }
          }
        }
      }
    }
  }
})

test('the card follows the actual ruler and shim but never looks up an enemy or modifies the match', () => {
  const g = battle('sumi', 'dreadnought')
  const b = g.boats[0]
  const before = structuredClone(g)
  const text = rangeCard(g)
  assert.deepEqual(structuredClone(g), before)
  assert.match(text, /class="selected">\s*<th scope="row">10%/)
  g.boats = [b]
  g.foe = null
  assert.equal(rangeCard(g), text)
  b.extensions[0] = .473
  assert.match(rangeCard(g), /class="selected">\s*<th scope="row">47%/)
  const normal = rangeCard(g)
  b.shims[0] = .75
  assert.notEqual(rangeCard(g), normal)
})
