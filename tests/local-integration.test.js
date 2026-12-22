import { test } from 'node:test'
import assert from 'node:assert/strict'
import { editions } from '../src/editions.js'
import { isCPU } from '../src/game.js'
import { ARENAS, MAPS, mapFor } from '../src/grounds.js'
import { TEAM_IDS, makeRoom, matchSpec, presets, removeSeat } from '../src/local-room.js'
import { startMatch } from '../src/matches.js'
import { AMMO, defaultSkin } from '../src/roster.js'

function checkMatch(room) {
  const spec = matchSpec(room)
  const game = startMatch({ kind: 'local', spec })
  assert.equal(mapFor(game).id, room.map)
  assert.equal(mapFor(game).arena, room.arena)
  assert.equal(game.boats.length, room.seats.length)
  for (const [index, seat] of spec.seats.entries()) {
    const boat = game.boats[index]
    assert.equal(boat.team, seat.team)
    assert.equal(boat.teamSlot, TEAM_IDS.indexOf(seat.team))
    assert.equal(boat.perk.id, seat.pilot)
    assert.equal(boat.id, seat.hull)
    assert.ok(boat.loads.every((slot) => AMMO[slot].id === seat.ammo))
    if (seat.skin === null) assert.equal(boat.skin, defaultSkin(boat.pilot))
    else if (seat.skin === -1) assert.equal(boat.skin, -1)
    else assert.equal(editions[boat.skin].id, seat.skin)
    assert.equal(isCPU({ ...game, turn: index }), seat.controller === 'cpu')
  }
}

test('local presets and custom counts launch on every school map and world arena', () => {
  const boards = [
    ...MAPS.map(({ id }) => ({ map: id })),
    ...ARENAS.filter(({ ground }) => ground.local).map(({ id, ground }) => ({ map: ground.id, arena: id })),
  ]
  for (const board of boards) {
    for (const { id } of presets) checkMatch({ ...makeRoom(id), ...board })
    for (const id of ['2v2', '3v3']) {
      const room = makeRoom(id)
      removeSeat(room, 1)
      checkMatch({ ...room, ...board })
    }
  }
})

test('reordered local and AI seats keep colors, duplicate pilots and individual skin choices', () => {
  const room = makeRoom()
  for (const [i, seat] of room.seats.entries()) {
    seat.team = i === 0 ? 'teal' : 'green'
    seat.controller = i === 2 || i === 4 ? 'local' : 'cpu'
    seat.pilot = 'lin'
    seat.skin = [null, -1, editions[2].id][i % 3]
  }
  checkMatch(room)
  for (const seat of room.seats) seat.controller = 'cpu'
  checkMatch({ ...room, arena: 'atlas' })
})
