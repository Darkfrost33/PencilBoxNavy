import { MAPS, ARENAS } from './grounds.js'
import presets from '../data/matches.json' with { type: 'json' }
import { FLEET, resolveSeat } from './game.js'
import { CLASS, AMMO } from './roster.js'
import { editions } from './editions.js'
import { savedId, savedSlot } from './catalog.js'

// Only confirmed lineups are saved. Equipment and the battlefield are locked at launch.
const picks = { pilots: CLASS, types: FLEET, ammo: AMMO, skins: editions }
const key = (cpu) => 'pencilbox.lineup.v1.' + (cpu ? 'solo' : 'duo')
const memory = new Map()
export const validSkin = (n) => n == null || (Number.isInteger(n) && n >= -1 && n < editions.length)

function references(data, convert) {
  const fields = { map: convert(MAPS, data.map) }
  for (const [field, catalog] of Object.entries(picks)) {
    fields[field] = data[field].map((choice) => convert(catalog, choice))
  }
  return fields
}
export function roster(cpu) {
  const seats = presets.duel.seats.map(resolveSeat)
  return {
    cpu,
    map: savedSlot(MAPS, presets.duel.map),
    pilots: seats.map((s) => s.pilot),
    types: seats.map((s) => s.hull),
    ammo: seats.map((s) => s.ammo),
    skins: seats.map(() => null),
  }
}
export function copyRoster({ cpu, pilots, types, ammo, skins, map = 0, arena }) {
  return {
    cpu,
    map: Number.isInteger(map) && MAPS[map] ? map : 0,
    ...(ARENAS.some((a) => a.id === arena && a.ground.starts[types.length]) ? { arena } : {}),
    pilots: [...pilots],
    skins: pilots.map((_, i) => (validSkin(skins?.[i]) ? (skins?.[i] ?? null) : null)),
    types: [...types],
    ammo: [...ammo],
  }
}
export function lastRoster(cpu) {
  if (memory.has(cpu)) return copyRoster(memory.get(cpu))
  try {
    const data = JSON.parse(localStorage.getItem(key(cpu)))
    // Keep the numeric snapshot for old builds and prefer IDs on new builds.
    if (data?.ids) Object.assign(data, references(data.ids, savedSlot))
    const valid =
      data?.cpu === cpu &&
      ['pilots', 'types', 'ammo'].every(
        (field) =>
          Array.isArray(data[field]) &&
          data[field].length === 2 &&
          data[field].every((x) => Number.isInteger(x) && x >= 0 && x < picks[field].length),
      )
    if (valid) return copyRoster(data)
  } catch {}
  return null
}
export function saveRoster(choice) {
  const value = copyRoster(choice)
  try {
    localStorage.setItem(key(choice.cpu), JSON.stringify({ ...value, ids: references(value, savedId) }))
    memory.delete(choice.cpu)
    return true
  } catch {
    memory.set(choice.cpu, value)
    return false
  }
}
