import { AP } from './state.js'
import { legal } from './actions.js'
import { prepareTurn } from './turns.js'
import { MAPS, arenaById, mapFor, setupGround } from '../grounds.js'
import { AMMO, CLASS, HERO, captain, outfit } from '../roster.js'
import { indexById, savedSlot } from '../catalog.js'
import { editions } from '../editions.js'
import { FLEET } from '../fleet.js'
import { formation, localFormation } from '../formations.js'

// Content files use stable IDs. Keep numeric slots at the existing UI and wire boundaries.
export function resolveSeat({ pilot, hull, ammo, team }) {
  return {
    pilot: pilot === captain.id ? HERO : indexById(CLASS, pilot),
    hull: indexById(FLEET, hull),
    ammo: indexById(AMMO, ammo),
    ...(team === undefined ? {} : { team }),
  }
}

export function createMatchFromSpec({ seats, cpu = true, map = MAPS[0].id, arena }) {
  return createMatchFromSeats({ seats: seats.map(resolveSeat), cpu, map: indexById(MAPS, map), arena })
}

export function createMatch(types = [0, 1], cpu = true, pilots = [0, 1], ammo = [0, 0], map = 0) {
  const seats = types.map((hull, i) => ({ hull, pilot: pilots[i], ammo: ammo[i] }))
  return createMatchFromSeats({ seats, cpu, map })
}

export function createMatchFromSeats({ seats, cpu = true, map = 0, arena }) {
  const event = arena == null ? null : arenaById(arena)
  const teams = seats.some((s) => s.team !== undefined) ? seats.map((s) => s.team) : undefined
  const stations = formation(seats.length, teams, event?.ground)
  return initializeMatch({ seats, stations, cpu, map, event })
}

export function createLocalMatch({ seats, map = MAPS[0].id, arena }) {
  const event = arena == null ? null : arenaById(arena)
  const slot = indexById(MAPS, map)
  if (event && slot !== event.base) throw new Error('Local arena does not match its base map')
  const { stations, scale } = localFormation(seats, event?.ground)
  const resolved = seats.map((seat, i) => {
    if (!['local', 'cpu'].includes(seat.controller)) throw new Error('Invalid local controller')
    if (seat.pilot === captain.id) throw new Error('The captain is only playable in a campaign')
    stations[i].controller = seat.controller
    if (seat.skin != null) stations[i].skin = savedSlot(editions, seat.skin)
    return resolveSeat(seat)
  })
  const cpu = seats.some((s) => s.controller === 'cpu')
  return initializeMatch({ seats: resolved, stations, cpu, map: slot, event, local: true, scale })
}

function initializeMatch({ seats, stations, cpu, map, event, local, scale }) {
  const boats = seats.map(({ hull, pilot, ammo }, i) => ({
    ...outfit(FLEET[hull], i, pilot, ammo),
    ...stations[i],
  }))
  const state = { boats, map, shieldTime: 0, turn: 0, cpu, round: 1, ap: AP, gun: 0, phase: 'aim' }
  if (event) {
    state.map = event.base
    state.ground = { ...event.ground }
    for (const boat of boats) boat.speed *= state.ground.mobility
  }
  if (local) {
    state.local = true
    if (scale > (mapFor(state).scale ?? 1)) state.ground = { ...mapFor(state), scale }
  }
  setupGround(state)
  if (local) {
    for (const boat of boats) {
      const issue = legal(boat, boats.filter((b) => b !== boat), mapFor(state), state.props)
      if (issue) throw new Error('Invalid local spawn for seat ' + boat.side + ': ' + issue)
    }
  }
  return prepareTurn(state)
}
