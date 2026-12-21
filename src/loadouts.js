import { MAPS } from './grounds.js'
import { FLEET } from './game.js'
import { CLASS, AMMO } from './roster.js'

// Only confirmed lineups are saved. Equipment and the battlefield are locked at launch.
const sizes = { pilots: CLASS.length, types: FLEET.length, ammo: AMMO.length }
const key = (cpu) => 'pencilbox.lineup.v1.' + (cpu ? 'solo' : 'duo')
const memory = new Map()
export const validSkin = (n) => n == null || (Number.isInteger(n) && n >= -1 && n < CLASS.length)
export function roster(cpu) {
  return { cpu, map: 0, skins: [null, null], pilots: [0, 1], types: [0, 1], ammo: [0, 0] }
}
export function copyRoster({ cpu, pilots, types, ammo, skins, map = 0 }) {
  return {
    cpu,
    map: Number.isInteger(map) && MAPS[map] ? map : 0,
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
    const valid =
      data?.cpu === cpu &&
      Object.entries(sizes).every(
        ([field, n]) =>
          Array.isArray(data[field]) &&
          data[field].length === 2 &&
          data[field].every((x) => Number.isInteger(x) && x >= 0 && x < n),
      )
    if (valid) return copyRoster(data)
  } catch {}
  return null
}
export function saveRoster(choice) {
  const value = copyRoster(choice)
  try {
    localStorage.setItem(key(choice.cpu), JSON.stringify(value))
    memory.delete(choice.cpu)
    return true
  } catch {
    memory.set(choice.cpu, value)
    return false
  }
}
