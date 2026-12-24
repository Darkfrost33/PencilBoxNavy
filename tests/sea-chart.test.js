import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { atlasTable } from '../src/arena-art.js'
import { oceanPalette } from '../src/arena-palette.js'
import { coastalLandmarks } from '../src/coastal-landmarks.js'
import { FLEET, createLocalMatch, createMatch, createMatchFromSeats, legal, propose } from '../src/game.js'
import { ARENAS, WORLD_ARENAS, NAVAL_CELL, arenaById, arenaRadius, deskGrid, inArena, mapSketch } from '../src/grounds.js'
import { t } from '../src/i18n.js'
import { Flight } from '../src/physics.js'
import { homeChart, inView, observeFleet, recordSalvo } from '../src/recon.js'
import { scenery } from '../src/scenery.js'
import { ROUTE, previewSeason, schoolMatch } from '../src/season.js'

test('the sea and its preview share one unlabelled grid that stops at the circular rim', () => {
  assert.equal(NAVAL_CELL, 10)
  const surface = new T.Texture()
  for (const { base, ground } of WORLD_ARENAS) {
    const radius = arenaRadius(ground.scale)
    const table = atlasTable(ground.scale, surface)
    assert.equal(table.children.length, 2)
    const [top, grid] = table.children
    assert.equal(top.material.map, surface)
    assert.equal(top.geometry.parameters.radius, radius)
    assert.ok(top.receiveShadow && grid.isLineSegments)
    assert.ok(grid.material.transparent && grid.material.opacity > 0 && grid.material.opacity < .5)
    const lines = deskGrid(ground.scale)
    const preview = mapSketch(base, [], ground)
    assert.match(preview, /roundSea/)
    assert.doesNotMatch(preview, /<text/)
    assert.equal(lines.length, 26)
    for (const [x, z, u, v] of lines) {
      assert.ok(Math.abs(Math.hypot(x, z) - radius) < 1e-6)
      assert.ok(Math.abs(Math.hypot(u, v) - radius) < 1e-6)
      assert.ok(x === u ? !(x % NAVAL_CELL) && z < v : z === v && !(z % NAVAL_CELL) && x < u)
    }
    const positions = lines.flatMap(([x, z, u, v]) => [x, 0, z, u, 0, v])
    assert.deepEqual([...grid.geometry.attributes.position.array], positions.map(Math.fround))
    for (const [x, z, u, v] of lines) assert.ok(preview.includes(`M${x} ${z}L${u} ${v}`))
  }
})

test('arena previews share the Atlas ocean palette and keep each landmark at its world coordinates', () => {
  assert.deepEqual(oceanPalette, ['#123571', '#1767b5', '#38b6dc', '#62efdb'])
  for (const { base, ground } of WORLD_ARENAS) {
    const chart = mapSketch(base, [], ground)
    assert.doesNotMatch(chart, /\sid=|url\(#/)
    for (const color of oceanPalette) assert.ok(chart.includes(color))
    for (const { kind, x, z } of [...ground.blocks, ...ground.props])
      assert.ok(chart.includes(`class="${kind}" transform="translate(${x} ${z})"`))
  }
})

test('the circular rim checks the hull, lid and moving ruler while ordinary desks stay rectangular', () => {
  const sea = arenaById('atlas').ground
  const desk = { scale: sea.scale, blocks: [] }
  const b = { ...createMatch().boats[0], angle: 0, x: 0, z: 60 }
  const corner = { ...b, x: 55, z: 38 }
  assert.ok(Math.hypot(corner.x, corner.z) < 13.5 * sea.scale)
  assert.equal(legal(corner, [], sea), t('move.seaEdge'))
  assert.equal(legal(corner, [], desk), '')
  assert.equal(legal(b, [], sea), '')
  assert.equal(legal(b, [], desk), t('move.edge'))
  const lid = { ...b, z: -64.6 }
  assert.equal(legal(lid, [], sea), t('move.seaEdge'))
  assert.equal(legal({ ...lid, lid: null }, [], sea), '')
  const seats = Array.from({ length: 2 }, () => ({ hull: 0, pilot: 0, ammo: 0 }))
  const g = createMatchFromSeats({ seats, arena: sea.arena })
  Object.assign(g.boats[0], { x: 64, z: 0, angle: 0, extensions: [0] })
  assert.equal(propose(g, 'move').issue, '')
  assert.equal(propose(g, 'ruler', { value: 1 }).issue, t('move.seaEdge'))
  assert.equal(propose(g, 'move', { dx: 1 }).issue, t('move.seaEdge'))
})

test('both orientations of a five-against-one formation fit the sea with every hull', () => {
  for (const solo of [0, 5]) {
    for (const { id: hull } of FLEET) {
      const seats = Array.from({ length: 6 }, (_, i) => ({
        team: i === solo ? 'blue' : 'red', controller: 'local', pilot: 'lin', hull, ammo: 'cube',
      }))
      const g = createLocalMatch({ arena: 'atlas', seats })
      for (const boat of g.boats) {
        const others = g.boats.filter((b) => b !== boat)
        assert.equal(legal(boat, others, g.ground, g.props), '')
        if (boat.side !== solo) assert.ok(boat.x * g.boats[solo].x < 0)
      }
      const chart = mapSketch(g.map, g.boats, g.ground)
      assert.equal(chart.match(/class="fleet[A-F]"/g)?.length, 6)
    }
  }
})

test('Cup previews hide opposing deployments and classroom previews retain their wood', () => {
  const g = schoolMatch(previewSeason(ROUTE.length))
  const allies = g.boats.filter((b) => b.team === g.boats[0].team)
  const chart = mapSketch(g.map, g.boats, g.ground)
  assert.equal(chart, mapSketch(g.map, allies, g.ground))
  assert.match(chart, /class="miniMap roundSea"/)
  assert.equal(chart.match(/class="fleet[A-F]"/g)?.length, 3)
  assert.doesNotMatch(chart, /#a76834|#553c2b|<text/)
  const desk = createMatch()
  const original = mapSketch(desk.map, desk.boats)
  assert.match(original, /#a76834/)
  assert.doesNotMatch(original, /roundSea/)
})

test('the chart excludes tangent segments when a grid line lands exactly on the rim', () => {
  const radius = 2 * NAVAL_CELL
  const lines = deskGrid(radius / 13.5)
  assert.equal(lines.length, 6)
  for (const [x, z, u, v] of lines) {
    assert.ok(Math.hypot(x - u, z - v) > 0)
    assert.ok(Math.abs(Math.hypot(x, z) - radius) < 1e-9)
    assert.ok(Math.abs(Math.hypot(u, v) - radius) < 1e-9)
  }
  for (const scale of [3, 5, 6])
    for (const [x, z, u, v] of deskGrid(scale)) {
      assert.ok(inArena(scale, { x, z }))
      assert.ok(inArena(scale, { x: u, z: v }))
    }
})

test('off-chart splashes and flights reveal nothing, and noisy returns stop at the circular rim', () => {
  const g = schoolMatch(previewSeason(ROUTE.length))
  const chart = homeChart(g), radius = 13.5 * g.ground.scale
  const off = { x: 55, z: 40 }
  assert.ok(Math.hypot(off.x, off.z) > radius)
  const before = structuredClone(chart)
  observeFleet(g, { balls: [{ position: off }] })
  assert.deepEqual(chart, before)
  recordSalvo(g, { hit: off })
  assert.deepEqual(chart, before)
  recordSalvo(g, { hit: { x: 0, z: radius } })
  assert.equal(chart.flares.length, 1)
  assert.ok(inView(g, { x: 0, z: radius }))
  assert.ok(!inView(g, { x: 0, z: radius + 0.01 }))

  const enemy = g.boats[1]
  Object.assign(enemy, { x: 62.25, z: 0 })
  g.boats[3].hp = g.boats[5].hp = 0
  // This bearing pushes the quantized return past the rim before projection.
  recordSalvo(g, { hit: { x: enemy.x, z: -20 } })
  assert.equal(chart.waves.length, 1)
  const [wave] = chart.waves
  const range = Math.hypot(wave.x, wave.z)
  assert.ok(range <= radius && range > radius - 1e-9)
  assert.ok(!chart.visible.has(enemy.side))
  assert.deepEqual(g.recon.charts[1].waves, [])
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
      const themed = coastalLandmarks({ ...ground, blocks: [block] })
      for (const model of [scene, themed]) {
        const bounds = new T.Box3().setFromObject(model, true)
        const { w, h, d, x, z } = block
        assert.ok(bounds.min.distanceTo(new T.Vector3(x - w / 2, 0, z - d / 2)) < 1e-5)
        assert.ok(bounds.max.distanceTo(new T.Vector3(x + w / 2, h, z + d / 2)) < 1e-5)
      }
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
