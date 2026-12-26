import { AP } from './state.js'
import { prepareTurn } from './turns.js'
import { MAPS, setupGround } from '../grounds.js'
import { AMMO, CLASS, HERO, captain, outfit } from '../roster.js'
import { indexById } from '../catalog.js'
import { FLEET } from '../fleet.js'
import { formation } from '../formations.js'

// Content files use stable IDs. Keep numeric slots inside the simulation.
export function resolveSeat({ pilot, hull, ammo, team }) {
  return {
    pilot: pilot === captain.id ? HERO : indexById(CLASS, pilot),
    hull: indexById(FLEET, hull),
    ammo: indexById(AMMO, ammo),
    ...(team === undefined ? {} : { team }),
  }
}

export function createMatchFromSpec({ seats, cpu = true, map = MAPS[0].id }) {
  return createMatchFromSeats({ seats: seats.map(resolveSeat), cpu, map: indexById(MAPS, map) })
}

export function createMatch(types = [0, 1], cpu = true, pilots = [0, 1], ammo = [0, 0], map = 0) {
  const seats = types.map((hull, i) => ({ hull, pilot: pilots[i], ammo: ammo[i] }))
  return createMatchFromSeats({ seats, cpu, map })
}

export function createMatchFromSeats({ seats, cpu = true, map = 0 }) {
  const teams = seats.some((s) => s.team !== undefined) ? seats.map((s) => s.team) : undefined
  const stations = formation(seats.length, teams)
  const boats = seats.map(({ hull, pilot, ammo }, i) => ({
    ...outfit(FLEET[hull], i, pilot, ammo),
    ...stations[i],
  }))
  const state = { boats, map, shieldTime: 0, turn: 0, cpu, round: 1, ap: AP, gun: 0, phase: 'aim' }
  setupGround(state)
  return prepareTurn(state)
}
