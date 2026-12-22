import layouts from '../data/formations.json' with { type: 'json' }
import palettes from '../data/palettes.json' with { type: 'json' }
import { checkIds, indexById } from './catalog.js'
import { t } from './i18n.js'

const { local, ...formations } = layouts
export const TEAM_IDS = checkIds(palettes, 'palette').map(({ id }) => id)
export const MAX_SEATS = Object.keys(local).length + 1
export const seatNames = TEAM_IDS.map((id) => t('seat.' + id))
export const seatColors = palettes.map(({ hud }) => hud)
export function seatLabel(boat) {
  const team = seatNames[boat.teamSlot]
  return boat.member ? t('hud.member', { team, number: boat.member }) : team
}
export const deskScale = (count) => formations[count]?.scale ?? 1

// Entries are [x, z, heading in degrees]. Scale affects positions and the desk together.
export function checkSpawns(key, spawns, scale = 1) {
  if (!Object.hasOwn(formations, key)) throw new Error('Invalid spawn layout for ' + key + ' seats')
  checkPositions(key, spawns, scale)
}
function checkPositions(key, spawns, scale = 1) {
  if (
    !Number.isFinite(scale) || scale <= 0 ||
    !Array.isArray(spawns) || spawns.length !== Number(key) || spawns.length > palettes.length ||
    !spawns.every((p) => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite))
  ) throw new Error('Invalid spawn layout for ' + key + ' seats')
}
for (const [key, { scale, spawns }] of Object.entries(formations)) checkSpawns(key, spawns, scale)

// Local matches keep whole teams together. Assign large teams first, then
// fill the shorter flank. The first seat always starts on the left.
export function localFormation(seats, arena) {
  if (!Array.isArray(seats) || seats.length < 2 || seats.length > MAX_SEATS)
    throw new Error('Invalid local seat count')
  const teams = new Map()
  const stations = seats.map(({ team }, side) => {
    const teamSlot = indexById(palettes, team)
    if (!teams.has(team)) teams.set(team, [])
    const member = teams.get(team).push(side)
    return { team, teamSlot, member }
  })
  if (teams.size < 2) throw new Error('Local matches require at least two teams')
  const flanks = [[], []]
  for (const group of [...teams.values()].sort((a, b) => b.length - a.length)) {
    if (group.length === 1) stations[group[0]].member = null
    const shorter = flanks[0].length <= flanks[1].length ? 0 : 1
    flanks[shorter].push(...group)
  }
  if (flanks[1].includes(0)) flanks.reverse()

  // Left flank positions are absolute desk units. Rotate the opposite
  // formation through 180 degrees without changing seat or turn order.
  const rows = arena ? arena.local : local
  let scale = arena?.scale ?? 1
  for (const [index, flank] of flanks.entries()) {
    const row = rows?.[flank.length]
    checkPositions(flank.length, row?.spawns, row?.scale)
    scale = Math.max(scale, row.scale ?? 1)
    const sign = index ? -1 : 1
    const shared = new Set(flank.map((side) => stations[side].team)).size > 1
    const poses = shared ? [...row.spawns].sort((a, b) => a[1] - b[1]) : row.spawns
    flank.forEach((side, i) => {
      const [x, z, degrees] = poses[i]
      Object.assign(stations[side], { x: x * sign, z: z * sign, angle: (degrees + index * 180) * (Math.PI / 180) })
    })
  }
  return { stations, scale }
}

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
