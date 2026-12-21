import { FLEET } from './game.js'
import { CLASS, AMMO } from './roster.js'

// Only confirmed lineups are saved. In-match ammunition changes are temporary.
const sizes = { pilots: CLASS.length, types: FLEET.length, ammo: AMMO.length }
const key = (cpu) => 'pencilbox.lineup.v1.' + (cpu ? 'solo' : 'duo')
const memory = new Map()
export function roster(cpu) {
  return { cpu, pilots: [0, 1], types: [0, 1], ammo: [0, 0] }
}
export function copyRoster({ cpu, pilots, types, ammo }) {
  return { cpu, pilots: [...pilots], types: [...types], ammo: [...ammo] }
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
