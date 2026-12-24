import combat from '../../data/combat.json' with { type: 'json' }
export { combat }
export const RAD = Math.PI / 180,
  AP_UNIT = 10,
  AP = AP_UNIT * 6,
  FIRST_SUPPLY_ROUND = 3,
  LIFT = -0.41
export const clamp = (x, l, h) => Math.max(l, Math.min(h, x))
// Boat stats measure one 10-point segment in millimetres and degrees.
export const mobility = (b) => ({ move: Math.round(b.speed * 50) + ' mm', turn: Math.round(b.turn) + '°' })
export const active = (g) => g.boats[g.turn]
export const otherBoats = (g) => g.boats.filter((b) => b.hp > 0 && b.side !== g.turn)
export const enemy = (g, b) => b.team !== active(g).team
export const rivals = (g) => otherBoats(g).filter((b) => enemy(g, b))
export const target = (g) => (g.boats.length === 2 ? g.boats[1 - g.turn] : g.boats[g.foe])
export const isLocalPlayer = (g, boat = active(g)) =>
  g.local ? boat.controller === 'local' : !g.cpu || boat.side === 0
export const isCPU = (g) => !isLocalPlayer(g)
const liveTeams = (g) => new Set(g.boats.filter((b) => b.hp > 0).map((b) => b.team))
export function winningTeam(g) {
  const teams = liveTeams(g)
  if (teams.size === 1) return teams.values().next().value
}
// In solo free-for-all the match ends on player elimination even if multiple
// CPU rivals survive. A team in solo play keeps fighting for its fallen player.
export function ended(g) {
  const teams = liveTeams(g)
  return teams.size <= 1 || (!g.local && g.cpu && !teams.has(g.boats[0].team))
}

export function distance(g) {
  const a = active(g),
    b = target(g)
  return Math.hypot(a.x - b.x, a.z - b.z)
}
