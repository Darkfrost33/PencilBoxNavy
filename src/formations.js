import formations from '../data/formations.json' with { type: 'json' }
import palettes from '../data/palettes.json' with { type: 'json' }
import { checkIds } from './catalog.js'
import { t } from './i18n.js'

export const seatNames = checkIds(palettes, 'palette').map(({ id }) => t('seat.' + id))
export const seatColors = palettes.map(({ hud }) => hud)
export function seatLabel(boat) {
  const team = seatNames[boat.teamSlot]
  return boat.member ? t('hud.member', { team, number: boat.member }) : team
}
export const deskScale = (count) => formations[count]?.scale ?? 1

// Entries are [x, z, heading in degrees]. Scale affects positions and the desk together.
export function checkSpawns(key, spawns, scale = 1) {
  if (
    !Object.hasOwn(formations, key) ||
    !Number.isFinite(scale) || scale <= 0 ||
    !Array.isArray(spawns) || spawns.length !== Number(key) || spawns.length > palettes.length ||
    !spawns.every((p) => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite))
  ) throw new Error('Invalid spawn layout for ' + key + ' seats')
}
for (const [key, { scale, spawns }] of Object.entries(formations)) checkSpawns(key, spawns, scale)

// The seat index fixes turn order, controller and shot ownership. Teams can
// use stable country IDs while teamSlot stays a compact palette index.
export function formation(count, teams, arena) {
  const layout = formations[count]
  if (!layout) throw new Error('Unsupported seat count: ' + count)
  // Arena spawns are in absolute desk units, independent of the size of the playing surface.
  const spawns = arena ? arena.starts[count] : layout.spawns
  if (!spawns) throw new Error('No spawn layout for ' + count + ' seats in ' + arena.arena)
  const scale = arena ? 1 : layout.scale
  const slots = teams || layout.teams || spawns.map((_, i) => i)
  const ids = [...new Set(slots)]
  const validId = (id) => (typeof id === 'string' && id.trim()) || Number.isSafeInteger(id)
  if (slots.length !== count || ids.length < 2 || !ids.every(validId)) throw new Error('Invalid teams')
  return spawns.map(([x, z, degrees], side) => {
    const team = slots[side]
    const teamSlot = ids.indexOf(team)
    if (layout.teams && layout.teams[side] !== teamSlot)
      throw new Error('Seat order must match the team formation')
    const member = ids.length === count ? null : slots.slice(0, side + 1).filter((id) => id === team).length
    return { x: x * scale, z: z * scale, angle: degrees * (Math.PI / 180), team, teamSlot, member }
  })
}
