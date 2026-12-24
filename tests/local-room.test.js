import { test } from 'node:test'
import assert from 'node:assert/strict'
import palettes from '../data/palettes.json' with { type: 'json' }
import { editions } from '../src/editions.js'
import { ARENAS, MAPS } from '../src/grounds.js'
import {
  TEAM_IDS, MAX_SEATS, presets, makeRoom, roomError, addSeat, removeSeat, seatOrder,
  matchSpec, readRoom, saveRoom,
} from '../src/local-room.js'

test('local presets use independent seats and only the first blue player starts on local controls', () => {
  assert.deepEqual(TEAM_IDS, palettes.map(({ id }) => id))
  assert.equal(MAX_SEATS, 6)
  assert.deepEqual(presets.map(({ id }) => id), ['3v3', '2v2', '2v2v2', 'ffa', '1v1'])
  assert.deepEqual(makeRoom(), makeRoom('3v3'))
  for (const { id, teams } of presets) {
    const room = makeRoom(id)
    assert.equal(roomError(room), '')
    assert.deepEqual(room.seats.map((s) => s.team), teams)
    const counts = TEAM_IDS.map((team) => teams.filter((id) => id === team).length).filter(Boolean)
    assert.deepEqual(counts, id === 'ffa' ? Array(6).fill(1) : id.split('v').map(Number))
    assert.equal(room.seats[0].team, 'blue')
    assert.equal(room.seats[0].controller, 'local')
    assert.ok(room.seats.slice(1).every((s) => s.controller === 'cpu'))
    room.seats[0].pilot = 'changed'
    assert.equal(roomError(makeRoom(id)), '')
  }
  assert.throws(() => makeRoom('unknown'))
})

test('a room can be emptied and rebuilt, with the player and team minimums enforced at launch', () => {
  const room = makeRoom('1v1')
  for (const index of [-1, 0.5, 2, '0']) assert.equal(removeSeat(room, index), false)
  assert.ok(removeSeat(room, 0))
  assert.equal(room.seats[0].team, 'red')
  assert.equal(roomError(room), 'local.minPlayers')
  assert.ok(removeSeat(room, 0))
  assert.deepEqual(seatOrder(room), [])
  assert.throws(() => matchSpec(room), /local.minPlayers/)
  assert.equal(addSeat(room, 'unknown'), false)
  for (let i = 0; i < MAX_SEATS; i++) assert.ok(addSeat(room, 'teal'))
  assert.equal(addSeat(room, 'blue'), false)
  assert.equal(new Set(room.seats.map((s) => s.pilot)).size, MAX_SEATS)
  assert.ok(room.seats.every((s) => s.controller === 'cpu'))
  assert.deepEqual(seatOrder(room), [0, 1, 2, 3, 4, 5])
  assert.equal(roomError(room), 'local.minTeams')
  assert.throws(() => matchSpec(room), /local.minTeams/)
  room.seats[5].team = 'orange'
  for (const seat of room.seats) seat.pilot = 'lin'
  assert.equal(roomError(room), '')
  assert.deepEqual(seatOrder(room), [5, 0, 1, 2, 3, 4])
})

test('the editor and launch share the same round robin order without mutating the saved lineup', () => {
  const room = makeRoom()
  const teams = ['teal', 'green', 'blue', 'teal', 'blue', 'blue']
  room.seats.forEach((seat, i) => { seat.team = teams[i] })
  const original = structuredClone(room)
  const order = [2, 1, 0, 4, 3, 5]
  assert.deepEqual(seatOrder(room), order)
  const spec = matchSpec(room)
  assert.deepEqual(spec.seats, order.map((i) => room.seats[i]))
  spec.seats[0].team = 'red'
  spec.seats.pop()
  assert.deepEqual(room, original)
})

test('invalid seats, obsolete slots and inconsistent map and arena references fail closed', () => {
  const room = makeRoom('1v1')
  const bad = [null, {}, { ...room, seats: {} }, { ...room, seats: Array(2) },
    { ...room, seats: Array(7).fill(room.seats[0]) }, { ...room, map: 0 },
    { ...room, arena: 'missing' }, { ...room, arena: 'atlas', map: 'strait' }]
  for (const patch of [
    { team: 'invalid' }, { controller: 'network' }, { pilot: 'captain' },
    { hull: 0 }, { ammo: 'missing' }, { skin: undefined }, { skin: 0 }, { skin: 'missing' },
  ]) bad.push({ ...room, seats: [{ ...room.seats[0], ...patch }, room.seats[1]] })
  for (const input of bad) {
    assert.equal(roomError(input), 'local.invalid')
    assert.throws(() => matchSpec(input), /local.invalid/)
  }
})

test('all seat counts work on school maps and on the large world arena with its base map', () => {
  const room = makeRoom()
  const world = ARENAS.find(({ id }) => id === 'atlas')
  for (; room.seats.length >= 2; room.seats.pop()) {
    for (const { id } of MAPS) assert.equal(roomError({ ...room, map: id }), '')
    const spec = matchSpec({ ...room, map: MAPS[world.base].id, arena: world.id })
    assert.equal(spec.map, world.ground.id)
    assert.equal(spec.arena, world.id)
  }
})

function mockStorage(t, storage) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage })
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous)
    else delete globalThis.localStorage
  })
}

test('room saves keep editing order, stable IDs and skin choices separate from legacy lineups', (t) => {
  const key = 'pencilbox.local-room.v1'
  const legacy = 'pencilbox.lineup.v1.solo'
  const data = new Map([[legacy, JSON.stringify(makeRoom('1v1'))]])
  mockStorage(t, { getItem: (k) => data.get(k), setItem: (k, v) => data.set(k, v) })
  assert.deepEqual(readRoom(), makeRoom())
  const room = { ...makeRoom('2v2'), arena: 'atlas' }
  room.seats.reverse()
  room.seats[0].skin = -1
  room.seats[1].skin = editions[2].id
  assert.ok(saveRoom(room))
  assert.deepEqual(JSON.parse(data.get(key)), { ...room, version: 1 })
  assert.deepEqual(JSON.parse(data.get(legacy)), makeRoom('1v1'))
  assert.equal(saveRoom({ ...room, seats: [] }), false)
  readRoom().seats[0].skin = null
  assert.deepEqual(readRoom(), room)
  for (const bad of ['{', 'null', '[]', JSON.stringify({ ...room, map: 'expired' })]) {
    data.set(key, bad)
    assert.deepEqual(readRoom(), makeRoom())
  }
})

test('unavailable storage returns a fresh preset and keeps unsaved edits for the session', (t) => {
  const blocked = () => { throw new Error('Storage disabled') }
  const storage = { getItem: blocked, setItem: blocked }
  mockStorage(t, storage)
  assert.deepEqual(readRoom(), makeRoom())
  const room = makeRoom('1v1')
  assert.equal(saveRoom(room), false)
  room.seats[0].pilot = 'changed'
  assert.deepEqual(readRoom(), makeRoom('1v1'))
  storage.setItem = () => {}
  assert.equal(saveRoom(room), false, 'never write until the existing record can be checked')
  storage.getItem = () => null
  assert.ok(saveRoom(makeRoom()))
  assert.deepEqual(readRoom(), makeRoom())
})
