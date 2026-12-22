import assert from 'node:assert/strict'
import { test } from 'node:test'
import practice from '../data/practice.json' with { type: 'json' }
import { createMatch, createMatchFromSpec, distance, legal, FLEET } from '../src/game.js'
import { mapFor, wind } from '../src/grounds.js'
import { rookie, ROUTE, schoolMatch } from '../src/season.js'
import { copyRoster, roster } from '../src/loadouts.js'
import { startMatch } from '../src/matches.js'
import { sightRange } from '../src/scope.js'

test('world starts use separate desk units for duels and squads; classic starts stay unchanged', () => {
  const classic = createMatch()
  assert.ok(distance(classic) > 16 && distance(classic) < 18)
  for (const spec of [practice.world, practice.worldSquads]) {
    const g = createMatchFromSpec(spec)
    const map = mapFor(g)
    assert.equal(map.arena, spec.arena)
    assert.ok(distance(g) > distance(classic) * 4)
    assert.ok(map.scale >= 4)
    for (const b of g.boats) {
      const base = FLEET.find((row) => row.id === b.id)
      assert.equal(b.w, base.w)
      assert.equal(b.d, base.d)
      assert.equal(b.speed, base.speed * map.mobility)
      assert.equal(b.launchSpeed, map.launchSpeed)
      assert.equal(legal(b, g.boats.filter((o) => o !== b), map, g.props), '')
    }
    assert.ok(wind(g))
    assert.equal(wind({ ...g, round: 2 }), -wind(g))
    g.props[0].spent = true
    assert.ok(!createMatchFromSpec(spec).props[0].spent)
  }
  assert.deepEqual(createMatch(), classic)
  for (const stage of ROUTE) {
    const g = schoolMatch(rookie(), stage.id)
    assert.equal(mapFor(g).arena, undefined)
    assert.ok(g.boats.every((b) => b.launchSpeed === undefined))
  }
})

test('unknown arenas and unsupported seating cannot silently start on the small desk', () => {
  assert.throws(() => createMatchFromSpec({ ...practice.world, arena: 'missing' }), /Unknown/)
  assert.throws(() => createMatchFromSpec({
    ...practice.world, seats: [...practice.world.seats, practice.world.seats[0]],
  }), /spawn layout/)
})

test('local players can reuse or restart an arena without overwriting the classic map index', () => {
  for (const cpu of [true, false]) {
    const lineup = copyRoster({ ...roster(cpu), arena: practice.world.arena })
    const g = startMatch({ kind: 'lineup', lineup })
    assert.equal(g.cpu, cpu)
    assert.equal(mapFor(g).arena, practice.world.arena)
    assert.ok(distance(g) > 80)
    const legacy = copyRoster({ ...lineup, arena: 'retired' })
    assert.deepEqual(legacy, roster(cpu))
    assert.equal(mapFor(startMatch({ kind: 'lineup', lineup: legacy })).arena, undefined)
  }
})

test('optical readout ignores allies and the rear hemisphere, and never changes firing state', () => {
  const g = createMatchFromSpec(practice.worldSquads)
  const before = structuredClone(g)
  const board = { scopeCenter: { x: 200, y: 100 }, screen: (b) => ({ x: 200 + b.z, y: 100 }) }
  assert.equal(sightRange(g, g.boats[0], board), Math.hypot(82, 10))
  assert.equal(sightRange(g, { ...g.boats[0], angle: Math.PI }, board), undefined)
  const offScreen = { ...board, screen: () => ({ x: 420, y: 30 }) }
  assert.equal(sightRange(g, g.boats[0], offScreen), undefined)
  assert.deepEqual(g, before)
})
