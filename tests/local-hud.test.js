import test from 'node:test'
import assert from 'node:assert/strict'
import { Group } from 'three'
import palettes from '../data/palettes.json' with { type: 'json' }
import { editions } from '../src/editions.js'
import { imagination } from '../src/fantasy.js'
import { createLocalMatch, createMatch } from '../src/game.js'
import { seatLabel, seatNames } from '../src/formations.js'
import { t } from '../src/i18n.js'
import { makeRoom } from '../src/local-room.js'
import { localLayout, seatCaption, spectating } from '../src/hud.js'

test('cached ships repaint their hull, keel and pennant on team and mode changes', () => {
  const materials = new Set()
  const part = (_, geometry, material) => {
    if (material.isMaterial) materials.add(material)
    return new Group()
  }
  const draw = imagination(new Group(), { box: () => new Group(), rod: () => new Group(), mesh: part })
  const boat = createLocalMatch(makeRoom('1v1')).boats[0]
  const trip = { mode: 'move', side: boat.side, from: boat, pose: boat, age: 0.5, duration: 1 }
  function colors(local) {
    draw(boat, trip, null, 1, false, local)
    return [...materials].map((m) => '#' + m.color.getHexString())
  }
  for (const [slot, palette] of palettes.entries()) {
    boat.teamSlot = slot
    assert.deepEqual(colors(true).sort(), [palette.ship, palette.keel, palette.trim].sort())
  }
  assert.ok(colors(false).includes(editions[boat.skin].base))
})

test('a local caption identifies the team, member, seat and controller independently', () => {
  const room = makeRoom('ffa')
  room.seats.reverse()
  room.seats[3].team = 'teal'
  room.seats[3].controller = 'local'
  const g = createLocalMatch(room)
  for (const b of g.boats) {
    const text = seatCaption(g, b)
    assert.ok(text.includes(seatNames[b.teamSlot]))
    assert.ok(text.includes(t('local.player', { number: b.side + 1 })))
    assert.ok(text.includes(t(b.controller === 'cpu' ? 'local.cpu' : 'local.human')))
  }
  assert.ok(seatCaption(g, g.boats[3]).includes(t('hud.member', { team: t('seat.teal'), number: 2 })))
  const solo = createMatch()
  assert.equal(seatCaption(solo, solo.boats[0]), seatLabel(solo.boats[0]))
})

test('local spectating follows the last live human, including rooms with no humans', () => {
  const room = makeRoom('3v3')
  room.seats[2].controller = 'local'
  const g = createLocalMatch(room)
  g.boats[0].hp = 0
  assert.equal(spectating(g), false)
  g.boats[2].hp = 0
  assert.equal(spectating(g), true)
  for (const b of room.seats) b.controller = 'cpu'
  assert.equal(spectating(createLocalMatch(room)), true)
  const online = createMatch([0, 1], false)
  online.boats[0].hp = 0
  assert.equal(spectating(online, { side: 1 }), false)
  assert.equal(spectating(online, { side: 0 }), true)
})

test('mobile Cup plates leave the approach open and still respect the control strip', () => {
  const active = { i: 0, x: 195, y: 461, leftEdge: 180, rightEdge: 210, bottom: 485, width: 126, height: 50 }
  const [portrait] = localLayout([active], [], 390, 844, 0, true)
  assert.ok(portrait.top > active.bottom)
  const [blocked] = localLayout([active], [{ left: 0, right: 390, top: 490, bottom: 640 }], 390, 640, 0, true)
  assert.ok(blocked.bottom < 490)
})

test('six short-screen plates avoid each other, the trays, and both control strips', () => {
  const panels = [
    { left: 0, top: 0, right: 360, bottom: 78 },
    { left: 0, top: 512, right: 360, bottom: 640 },
  ]
  const anchors = [[124, 354], [207, 215], [67, 307], [260, 245], [210, 375], [160, 188]]
  const plates = anchors.map(([x, y], i) => ({
    i, x, y, leftEdge: x - 20, rightEdge: x + 20, bottom: y + 36, width: 126, height: i === 4 ? 68 : 50,
  }))
  for (const { i } of plates) {
    const points = localLayout(plates, panels, 360, 640, i)
    const obstacles = [...panels, ...plates.map((a) => ({
      left: a.leftEdge, right: a.rightEdge, top: a.y, bottom: a.bottom,
    }))]
    for (const r of points) {
      assert.ok(r.left >= 0 && r.right <= 360 && r.top >= 0 && r.bottom <= 640)
      for (const b of obstacles)
        assert.ok(r.left >= b.right || r.right <= b.left || r.top >= b.bottom || r.bottom <= b.top)
      obstacles.push(r)
    }
  }
})
