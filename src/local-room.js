import defaults from '../data/local-room.json' with { type: 'json' }
import { editions } from './editions.js'
import { FLEET } from './fleet.js'
import { TEAM_IDS, MAX_SEATS } from './formations.js'
import { ARENAS, MAPS } from './grounds.js'
import { AMMO, CLASS } from './roster.js'

export { TEAM_IDS, MAX_SEATS }
export const presets = defaults.presets

export function makeRoom(presetId = '3v3') {
  const preset = presets.find(({ id }) => id === presetId)
  if (!preset) throw new Error('Unknown room preset: ' + presetId)
  return {
    map: defaults.map,
    seats: preset.teams.map((team, i) => ({ team, skin: null, ...defaults.seats[i] })),
  }
}

// Edits may temporarily leave an empty room or a single team.
export function addSeat(room, team) {
  if (!TEAM_IDS.includes(team) || room.seats.length >= MAX_SEATS) return false
  const used = new Set(room.seats.map((seat) => seat.pilot))
  const seat = defaults.seats.find(({ pilot }) => !used.has(pilot)) ?? defaults.seats[0]
  room.seats.push({ ...seat, team, controller: 'cpu', skin: null })
  return true
}

export function removeSeat(room, index) {
  if (!Number.isInteger(index) || index < 0 || index >= room.seats.length) return false
  room.seats.splice(index, 1)
  return true
}

const has = (items, id) => items.some((item) => item.id === id)
export function roomError(room) {
  if (!Array.isArray(room?.seats) || room.seats.length > MAX_SEATS || !has(MAPS, room.map))
    return 'local.invalid'
  if (room.seats.length < 2) return 'local.minPlayers'
  if (room.arena !== undefined) {
    const arena = ARENAS.find(({ id }) => id === room.arena)
    if (!arena?.ground.local || MAPS[arena.base].id !== room.map)
      return 'local.invalid'
  }
  const teams = new Set()
  for (const seat of room.seats) {
    if (
      !TEAM_IDS.includes(seat?.team) ||
      !['local', 'cpu'].includes(seat.controller) ||
      !has(CLASS, seat.pilot) ||
      !has(FLEET, seat.hull) ||
      !has(AMMO, seat.ammo) ||
      !(seat.skin === null || seat.skin === -1 || has(editions, seat.skin))
    ) return 'local.invalid'
    teams.add(seat.team)
  }
  return teams.size < 2 ? 'local.minTeams' : ''
}

// Copy only the stable room fields. UI state and simulation slots never enter a save.
function copyRoom({ map, arena, seats }) {
  return {
    map,
    ...(arena === undefined ? {} : { arena }),
    seats: seats.map(({ team, controller, pilot, hull, ammo, skin }) =>
      ({ team, controller, pilot, hull, ammo, skin })),
  }
}

// The editor needs the same turn numbers as the match, even before it can start.
export function seatOrder({ seats }) {
  const teams = TEAM_IDS.map((team) => seats.flatMap((seat, i) => seat.team === team ? [i] : []))
  const order = []
  for (let i = 0; i < seats.length; i++)
    for (const team of teams) if (i < team.length) order.push(team[i])
  return order
}

export function matchSpec(room) {
  const error = roomError(room)
  if (error) throw new Error(error)
  const seats = seatOrder(room).map((i) => room.seats[i])
  return copyRoom({ ...room, seats })
}

const key = 'pencilbox.local-room.v1'
let memory
export function readRoom() {
  if (memory) return copyRoom(memory)
  try {
    const value = JSON.parse(localStorage.getItem(key))
    if (!roomError(value)) return copyRoom(value)
  } catch {}
  return makeRoom()
}

export function saveRoom(room) {
  if (roomError(room)) return false
  const value = copyRoom(room)
  try {
    localStorage.setItem(key, JSON.stringify(value))
    memory = undefined
    return true
  } catch {
    memory = value
    return false
  }
}
