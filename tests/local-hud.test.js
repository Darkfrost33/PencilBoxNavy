import test from 'node:test'
import assert from 'node:assert/strict'
import { Group } from 'three'
import palettes from '../data/palettes.json' with { type: 'json' }
import { editions } from '../src/editions.js'
import { imagination } from '../src/fantasy.js'
import { applyImpact, commitPosition, createLocalMatch, createMatch } from '../src/game.js'
import { seatLabel, seatNames } from '../src/formations.js'
import { t } from '../src/i18n.js'
import { makeRoom } from '../src/local-room.js'
import { localLayout, seatCaption, spectating, statusPlate } from '../src/hud.js'

test('the shield badge counts live plates, excluding both previews and broken plates mid-volley', () => {
  const g = createMatch(), boat = g.boats[0]
  const count = {}, buff = { querySelector: () => count }
  const label = {
    dataset: {}, classList: { toggle() {} },
    querySelector: (name) => name === '.shieldBuff' ? buff : { style: {} },
    setAttribute(name, value) { this[name] = value },
  }
  function check(n, preview = null, breaks = null) {
    statusPlate(g, 0, label, preview, breaks)
    assert.equal(buff.hidden, !n)
    assert.equal(count.textContent, n ? '×' + n : '')
    if (n) assert.ok(label['aria-label'].includes(t('hud.shields', { count: n })))
  }
  function collect() {
    g.supply = { kind: 'shield', x: boat.x, z: boat.z }
    commitPosition(g)
  }
  check(0, 'shield')
  collect()
  check(2, 'shield')
  collect()
  check(4)
  g.turn = 1
  function shatter(n) {
    const breaks = Array.from({ length: n }, (_, index) => ({ victim: 0, index }))
    const left = boat.shield - n
    check(left, null, [...breaks, { victim: 1, index: 0 }])
    applyImpact(g, { victim: 0, part: 'shield', damage: 0, blocked: true, breaks })
    check(left)
  }
  shatter(1)
  g.turn = 0
  check(3, 'shield')
  assert.ok(label['aria-label'].includes(t('hud.shieldPreview', { count: 1 })))
  collect()
  check(4)
  g.turn = 1
  shatter(3)
  shatter(1)
})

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
  const [portrait] = localLayout([active], [], 390, 844, 0, { preferRim: true })
  assert.ok(portrait.top > active.bottom)
  const [blocked] = localLayout([active], [{ left: 0, right: 390, top: 490, bottom: 640 }], 390, 640, 0, { preferRim: true })
  assert.ok(blocked.bottom < 490)
})

test('on the narrow chart the centre boats keep their own pointers between the two wings', () => {
  const panels = [
    { left: 13, right: 174, top: 14, bottom: 116 },
    { left: 181, right: 307, top: 14, bottom: 49 },
    { left: 118, right: 202, top: 392, bottom: 432 },
    { left: 10, right: 266, top: 446, bottom: 554 },
  ]
  const plates = [[168, 332], [146, 151], [109, 325], [206, 158], [210, 337], [110, 148]]
    .map(([x, centerY], i) => ({
      i, x, centerY, leftEdge: x - 7, rightEdge: x + 7,
      y: centerY - 8, bottom: centerY + 8, width: 68, height: 60,
    }))
  const boxes = localLayout(plates, panels, 320, 568, 0, { overview: true })
  for (const a of plates) {
    const r = boxes[a.i]
    if (a.i < 2) {
      assert.equal((r.left + r.right) / 2, a.x)
      assert.ok(a.i === 0 ? r.bottom < a.y : r.top > a.bottom)
    } else {
      assert.ok(a.x < 160 ? r.right < a.leftEdge : r.left > a.rightEdge)
      assert.ok(r.top < a.centerY && a.centerY < r.bottom)
    }
  }
})

test('compact portraits stay on the same flank as their ship in a 568 × 320 opening', () => {
  const panels = [
    [427, 8, 556, 44], [12, 8, 192, 67], [63, 251, 505, 314],
    [515, 257, 555, 309], [169, 206, 399, 238],
  ].map(([left, top, right, bottom]) => ({ left, top, right, bottom }))
  // Projected hull and ruler bounds, including the lead boat's aim arrows.
  const plates = [
    [168, 130, 173, 136, 215], [400, 119, 175, 362, 438],
    [182, 86, 115, 158, 209], [419, 195, 249, 380, 457],
    [146, 210, 261, 106, 192], [386, 86, 115, 359, 410],
  ].map(([x, y, bottom, leftEdge, rightEdge], i) =>
    ({ i, x, y, bottom, leftEdge, rightEdge, width: 82, height: 57 }))
  const boxes = localLayout(plates, panels, 568, 320, 0, { preferRim: true })
  for (const boat of plates) {
    const r = boxes[boat.i]
    assert.equal((r.left + r.right) / 2 < 284, boat.x < 284)
    const dx = Math.max(0, r.left - boat.rightEdge, boat.leftEdge - r.right)
    const dy = Math.max(0, r.top - boat.bottom, boat.y - r.bottom)
    assert.ok(Math.hypot(dx, dy) <= 20, 'portrait detached from ship ' + boat.i)
  }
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
