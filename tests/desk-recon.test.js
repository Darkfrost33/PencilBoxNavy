import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { active, createMatch, createMatchFromSeats, estimate, finishShot, inSupply, target } from '../src/game.js'
import { playerFrame, shipFrame } from '../src/battle-camera.js'
import { cpuArc, cpuPlan, cpuRuler } from '../src/tactics.js'
import {
  advanceRecon, chartFor, detected, fireContact, homeChart, impactVisible, inView, isHomeTeam,
  observeFleet, recordSalvo, startRecon, validateRecon,
} from '../src/recon.js'
import { clipEcho, inField } from '../src/recon-field.js'
import { seaMist } from '../src/sea-mist.js'

const settings = { sight: 3, shellSight: 1.5, flareShots: 2 }
const middle = () => .5
const point = ({ x, z }) => ({ x, z })
function desk(teams, homeTeam) {
  const seats = teams.map(team => ({ team, hull: 0, pilot: 0, ammo: 0 }))
  return startRecon(createMatchFromSeats({ seats }), 0, { ...settings, homeTeam })
}

test('ordinary fog is explicit, validates all three sensor settings and resets previous observations', () => {
  const g = createMatch()
  for (const invalid of [null, {}, { ...settings, sight: 0 }, { ...settings, shellSight: Infinity },
    { ...settings, flareShots: 1.5 }, { ...settings, homeTeam: '' }])
    assert.throws(() => validateRecon(invalid), /recon/)
  assert.throws(() => startRecon(g, 0, { ...settings, homeTeam: 'absent' }), /home team/)
  assert.equal(g.recon, undefined)
  startRecon(g, 0, settings)
  assert.ok(!g.naval && g.boats.every(b => !b.ship))
  recordSalvo(g, { hit: target(g) })
  assert.ok(detected(g, target(g)))
  startRecon(g, 0, settings)
  assert.ok(!detected(g, target(g)))
  assert.deepEqual(homeChart(g).memory, [])
})

test('charts use team IDs even with adjacent allies, sparse IDs and a non-first home seat', () => {
  for (const teams of [['a', 'b'], ['a', 'b', 'c'], ['a', 'b', 'c', 'd'], ['a', 'a', 18, 0]]) {
    const g = desk(teams, teams.at(-1))
    assert.equal(g.recon.charts.length, new Set(teams).size)
    assert.equal(homeChart(g).team, teams.at(-1))
    for (const b of g.boats) {
      const friends = g.boats.filter(other => other.team === b.team)
      assert.deepEqual(chartFor(g, b.team).visible, new Set(friends.map(o => o.side)))
      assert.equal(isHomeTeam(g, b), b.team === teams.at(-1))
    }
    const home = g.boats.at(-1)
    recordSalvo(g, { hit: home })
    assert.equal(fireContact(g), home)
    assert.deepEqual(homeChart(g).flares, [])
    assert.ok(!detected(g, active(g)))
    if (teams[0] === teams[1]) {
      g.turn = 1
      assert.equal(fireContact(g), home)
      assert.ok(!impactVisible(g, { victim: 2, damage: 10, hit: g.boats[2] }))
    }
    g.phase = 'charge'
    assert.deepEqual(playerFrame(g, { height: 100 }, 1.6, 0), shipFrame(home, 1.6))
    g.turn = home.side
    assert.equal(fireContact(g), null)
    assert.ok(impactVisible(g, { hit: g.boats[0] }))
    observeFleet(g, { balls: [{ position: g.boats[0] }] })
    assert.ok(detected(g, g.boats[0]))
    assert.equal(homeChart(g).circles.at(-1).r, settings.shellSight)
  }
})

test('rectangular corners admit flares, outside samples are ignored and a bounce lights both landings', () => {
  const g = desk(['left', 'right'])
  const view = homeChart(g)
  const corner = { x: 14.5, z: 9.55 }, outside = { x: 0, z: 9.56 }
  assert.ok(inField(view.field, corner) && !inField(view.field, outside))
  assert.deepEqual(clipEcho(view.field, 16, 10), corner)
  const before = structuredClone(view)
  observeFleet(g, { balls: [{ position: outside }] })
  recordSalvo(g, { hit: outside })
  assert.deepEqual(view, before)
  const first = { x: 0, z: 2 }
  recordSalvo(g, { opening: { hit: first }, hit: corner })
  assert.deepEqual(view.flares.map(point), [first, corner])
  assert.ok(inView(g, corner))
  advanceRecon(g)
  assert.ok(inView(g, first))
  advanceRecon(g)
  assert.equal(view.flares.length, 0)
})

test('the same mist layer fits a rectangular desk, a round arena and a return to the desk', (t) => {
  const previous = globalThis.document
  t.after(() => {
    if (previous === undefined) delete globalThis.document
    else globalThis.document = previous
  })
  const paths = []
  const context = {
    save() {}, restore() {}, clearRect() {}, fillRect() {}, translate() {}, scale() {}, beginPath() {},
    arc() {}, fill() {}, moveTo() {}, lineTo(...edge) { paths.push(edge) }, stroke() {},
  }
  globalThis.document = { createElement: () => ({ getContext: () => context }) }
  const scene = new Scene(), draw = seaMist(scene)
  const deskView = homeChart(desk(['left', 'right']))
  const seats = [0, 1].map(pilot => ({ pilot, hull: 0, ammo: 0 }))
  const arena = startRecon(createMatchFromSeats({ seats, arena: 'atlas' }), 0, settings)
  for (const view of [deskView, homeChart(arena), deskView]) {
    paths.length = 0
    draw(view)
    const mask = scene.children[0].children[0]
    assert.equal(mask.geometry.type, view.field.round ? 'CircleGeometry' : 'PlaneGeometry')
    assert.equal(mask.scale.x, 2 * view.field.halfWidth)
    assert.equal(mask.scale.y, 2 * view.field.halfDepth)
    assert.equal(paths.length > 0, view.field.round)
  }
  draw(undefined)
  assert.equal(scene.children[0].visible, false)
})

test('the desktop CPU still uses supplies, wind and both barrels without tracking a hidden hull', () => {
  const g = createMatch([3, 0], true, [0, 1], [0, 0], 7)
  Object.assign(active(g), { x: -8, z: 0, angle: 0 })
  Object.assign(target(g), { x: 8, z: 0, angle: Math.PI })
  g.supply = { x: -7, z: 2, kind: 'shield' }
  startRecon(g, 0, settings)
  recordSalvo(g, { hit: { x: 5, z: 0 } })
  const echo = homeChart(g).waves[0]
  assert.ok(echo)
  const solution = () => {
    const { angle, move } = cpuPlan(g, middle)
    assert.deepEqual(point(g.recon.order), point(echo))
    if (!g.followUp) assert.ok(inSupply(g, move.pose))
    return { angle, pose: point(move.pose), arc: cpuArc(g), ruler: cpuRuler(g, middle), power: estimate(g, middle) }
  }
  for (const gun of [0, 1]) {
    assert.equal(g.gun, gun)
    const first = solution()
    const enemy = target(g), before = { ...point(enemy), h: enemy.h, evaded: enemy.evaded }
    Object.assign(enemy, { x: 11, z: 4, h: 2.5, evaded: true })
    assert.deepEqual(solution(), first)
    Object.assign(enemy, before)
    finishShot(g)
    assert.equal(g.recon.order, null)
  }
})
