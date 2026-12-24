import { MAPS, ARENAS } from './grounds.js'
import presets from '../data/matches.json' with { type: 'json' }
import { FLEET, resolveSeat } from './game.js'
import { CLASS, AMMO } from './roster.js'
import { editions } from './editions.js'
import { savedId, savedSlot } from './catalog.js'
import { createSaveStore } from './save-store.js'

// Only confirmed lineups are saved. Equipment and the battlefield are locked at launch.
const picks = { pilots: CLASS, types: FLEET, ammo: AMMO, skins: editions }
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
function lineupStore(cpu) {
  const encode = (data) => ({ cpu: data.cpu, arena: data.arena, ids: references(data, savedId) })
  const valid = (slots) => Number.isInteger(slots.map) && MAPS[slots.map] &&
    Object.keys(picks).every((field) => Array.isArray(slots[field]) &&
      slots[field].length === 2 && slots[field].every((slot) =>
        field === 'skins' ? validSkin(slot) : Number.isInteger(slot) && picks[field][slot]))
  return createSaveStore('pencilbox.lineup.v1.' + (cpu ? 'solo' : 'duo'), {
    encode,
    migrations: [(data) => {
      if (data.ids) return data
      return valid(data) ? encode(data) : null
    }],
    decode(data) {
      if (data?.cpu !== cpu) return null
      const slots = references(data.ids, savedSlot)
      if (!valid(slots)) return null
      const roster = copyRoster({ cpu, ...slots, arena: data.arena })
      return roster.arena === data.arena ? roster : null
    },
  })
}
const lineups = { true: lineupStore(true), false: lineupStore(false) }
export const lastRoster = (cpu) => lineups[cpu].read()
export const saveRoster = (choice) => lineups[choice.cpu].write(copyRoster(choice))
