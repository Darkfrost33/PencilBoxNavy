import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyImpact, finishShot, lever, rivals } from '../src/game.js'
import { boatVisible, rulerPose } from '../src/effects.js'
import { rookie, schoolMatch } from '../src/season.js'

test('stage 7 knockout stays hidden between shots and during later flights', () => {
  const g = schoolMatch(rookie(), 6)
  const green = g.boats[2]
  applyImpact(g, { victim: 2, part: 'hull', damage: green.hp })
  assert.equal(boatVisible(green, { sunk: [2] }), true)
  finishShot(g)
  assert.equal(rivals(g).includes(green), false)
  for (const flight of [null, undefined, {}, { sunk: [1] }]) {
    assert.equal(boatVisible(green, flight), false)
    assert.equal(boatVisible(g.boats[0], flight), true)
  }
})

test('stage 7 NPC direct hit slides the ruler without resizing it or delaying scoring', () => {
  const g = schoolMatch(rookie(), 6)
  finishShot(g)
  assert.equal(g.boats[g.turn].perk.skill, 'prank')
  const green = g.boats[2]
  const start = lever(green)
  const hit = { victim: 2, part: 'ruler', damage: 10 }
  applyImpact(g, hit)
  const end = lever(green)
  assert.equal(green.extensions[0], 0)
  assert.deepEqual(lever(rulerPose(green, hit, 0)), start)
  const mid = lever(rulerPose(green, hit, 0.16))
  assert.equal(mid.length, start.length)
  assert.ok(mid.outside < start.outside && mid.outside > end.outside)
  assert.equal(rulerPose(green, hit, 0.32), green)
  assert.equal(green.extensions[0], 0)
})
