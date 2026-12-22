import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { rangeNumbers } from '../src/arena-art.js'
import { FLEET, createMatchFromSeats, legal } from '../src/game.js'
import { ARENAS, WORLD_ARENAS, NAVAL_CELL, arenaById, mapSketch } from '../src/grounds.js'
import { t } from '../src/i18n.js'
import { Flight } from '../src/physics.js'
import { scenery } from '../src/scenery.js'

test('chart coordinates label each half-metre crossing in physical units', () => {
  assert.equal(NAVAL_CELL, 10)
  const labels = []
  rangeNumbers({
    save() {}, restore() {}, strokeText() {},
    fillText: (text, x, z) => labels.push([Number(text), x, z]),
  }, 5)
  for (const index of [-4, -3, -2, -1, 1, 2, 3, 4]) {
    const at = labels.filter(([n]) => n === index * .5)
    assert.ok(at.some(([, x]) => x === index * NAVAL_CELL))
    assert.ok(at.some(([, , z]) => z === index * NAVAL_CELL))
  }
})

test('tournament charts share opening stations without entering ordinary map selectors', () => {
  const atlas = arenaById('atlas').ground
  assert.equal(atlas.launchSpeed, 2.05)
  assert.ok(ARENAS.some(({ id }) => id === 'atlas'))
  for (const id of ['shoals', 'beacons']) {
    const arena = arenaById(id)
    assert.ok(!ARENAS.includes(arena))
    assert.deepEqual(arena.ground.starts, atlas.starts)
    assert.equal(arena.ground.launchSpeed, Math.sqrt(arena.ground.scale))
    assert.notDeepEqual(arena.ground.blocks, atlas.blocks)
  }
  for (const { id, ground } of WORLD_ARENAS) {
    for (const hull of FLEET.keys()) {
      const seats = Array.from({ length: 6 }, () => ({ hull, pilot: 0, ammo: 0 }))
      const g = createMatchFromSeats({ arena: id, seats })
      for (const b of g.boats) {
        assert.equal(legal(b, g.boats.filter((o) => o !== b), ground, g.props), '')
        assert.equal(b.launchSpeed, ground.launchSpeed)
      }
      assert.doesNotMatch(mapSketch(g.map, g.boats, ground), /undefined|NaN|books|pencil|gum|tower/)
    }
  }
})

test('islands, reefs and beacons fill their footprints and reach their configured cover heights', () => {
  const scene = new T.Group(), desk = new T.Group()
  const add = (parent, object, x = 0, y = 0, z = 0) => {
    object.position.set(x, y, z)
    parent.add(object)
    return object
  }
  const draw = scenery(scene, desk, {
    group: (p, ...xyz) => add(p, new T.Group(), ...xyz),
    box: (p, w, h, d, color, x, y, z) => add(p, new T.Mesh(new T.BoxGeometry(w, h, d)), x, y, z),
    rod: (p, a, b, h, color, x, y, z, n) => add(p, new T.Mesh(new T.CylinderGeometry(a, b, h, n)), x, y, z),
  })
  for (const { ground } of WORLD_ARENAS) {
    for (const block of ground.blocks) {
      assert.ok(['island', 'reef', 'beacon'].includes(block.kind))
      draw({ blocks: [block] }, [])
      const bounds = new T.Box3().setFromObject(scene, true)
      const { w, h, d, x, z } = block
      assert.ok(bounds.min.distanceTo(new T.Vector3(x - w / 2, 0, z - d / 2)) < 1e-5)
      assert.ok(bounds.max.distanceTo(new T.Vector3(x + w / 2, h, z + d / 2)) < 1e-5)
    }
  }
})

test('whirlpools obstruct sailing but never become relay projectiles', () => {
  for (const { id, ground } of WORLD_ARENAS) {
    const seats = Array.from({ length: 2 }, () => ({ hull: 0, pilot: 0, ammo: 0 }))
    const g = createMatchFromSeats({ arena: id, seats })
    assert.ok(g.props.length > 0)
    for (const o of g.props) {
      assert.ok(o.fixed && o.kind === 'whirlpool')
      const b = { ...g.boats[0], x: o.x, z: o.z }
      assert.equal(legal(b, [], ground, g.props), t('move.whirlpool'))
    }
    const { world } = new Flight(g, .5)
    assert.equal(world.bodies.filter((o) => o.part === 'cover').length, ground.blocks.length)
    assert.ok(!world.bodies.some((o) => o.part === 'prop'))
  }
})
