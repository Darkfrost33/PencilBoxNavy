import { setupGround } from './grounds.js'
import { createMatch, prepareTurn, RAD, FLEET } from './game.js'
import { CLASS, AMMO, HERO } from './roster.js'

// Each classmate is faced once, followed by the two teachers.
export const ROUTE = [
  // pilot, hull, eraser, battlefield, opening distance from centre, two lanes, two headings
  [9, 2, 0, 0, 7.92, 2.87, -3.28, 25, 205],
  [4, 0, 2, 0, 6.62, 1, -1.95, 5, 180],
  [5, 2, 2, 1, 9.42, 2.26, -2.26, 18, 204],
  [1, 1, 0, 1, 7.65, 0.22, -1.42, 14, 175],
  [6, 0, 2, 2, 8.38, 2.73, -2.37, 22, 204],
  [8, 3, 0, 2, 7.36, 2.11, -0.57, 15, 182],
  [2, 2, 3, 3, 8.45, 0.89, -3.66, 2, 198],
  [7, 1, 1, 7, 7.24, 3.42, -1.75, 26, 210],
  [3, 1, 1, 4, 9.29, 1.36, -1.67, 21, 186],
  [0, 3, 3, 4, 8.26, 3.43, -3.82, 24, 212],
  [10, 0, 2, 5, 9.51, 3.21, -1.63, 5, 204],
  [11, 3, 0, 6, 8.46, 2.31, -3.53, 12, 202],
].map(([pilot, hull, ammo, map, span, left, right, bearing, enemy]) => ({
  pilot,
  hull,
  ammo,
  map,
  span,
  left,
  right,
  bearing,
  enemy,
}))
export const STATS = [
  ['耐久', '+6'],
  ['直击', '+5%'],
  ['移动', '+8%'],
  ['转向', '+10%'],
]
const key = 'pencilbox.arcade.v1'
export function rookie() {
  return { cleared: 0, levels: [0, 0, 0, 0], trait: -1, hull: 0, ammo: 0 }
}
export const unlocked = (s) => ROUTE.slice(0, s.cleared).map((x) => x.pilot)
export const balance = (s) => s.cleared - s.levels.reduce((a, b) => a + b, 0)
export function validSeason(s) {
  const range = (n, max) => Number.isInteger(n) && n >= 0 && n <= max
  return (
    !!s &&
    range(s.cleared, ROUTE.length) &&
    range(s.hull, FLEET.length - 1) &&
    range(s.ammo, AMMO.length - 1) &&
    Array.isArray(s.levels) &&
    s.levels.length === 4 &&
    s.levels.every((n) => range(n, 5)) &&
    balance(s) >= 0 &&
    (s.trait === -1 || unlocked(s).includes(s.trait))
  )
}
export function saveSeason(s) {
  if (!validSeason(s)) throw new Error('无效进度')
  try {
    localStorage.setItem(key, JSON.stringify(s))
    return true
  } catch {
    return false
  }
}
export function readSeason() {
  try {
    const s = JSON.parse(localStorage.getItem(key))
    if (validSeason(s)) return s
  } catch {}
  return rookie()
}
export function graduate(s, g) {
  // No reward for a loss, duplicate result or rematch of a cleared stage.
  if (
    !validSeason(s) ||
    g.phase !== 'over' ||
    g.turn !== 0 ||
    g.boats[1].hp > 0 ||
    g.stage !== s.cleared ||
    g.stage >= ROUTE.length
  )
    return false
  s.cleared++
  return true
}
export function schoolMatch(s, stage = s.cleared) {
  const rival = ROUTE[stage]
  const g = createMatch([s.hull, rival.hull], true, [HERO, rival.pilot], [s.ammo, rival.ammo], rival.map)
  g.stage = stage
  const [hero, foe] = g.boats
  Object.assign(hero, { x: -rival.span, z: rival.left, angle: rival.bearing * RAD })
  Object.assign(foe, { x: rival.span, z: rival.right, angle: rival.enemy * RAD })
  const [life, hit, movement, turn] = s.levels
  const perk = (hero.perk = { ...CLASS[s.trait], name: '小船长', role: '挑战者' })
  hero.hp = hero.max = hero.hp + (perk.hp || 0) + life * 6
  hero.speed *= (1 + movement * 0.08) * (perk.stride || 1)
  hero.turn *= (1 + turn * 0.1) * (perk.steering || 1)
  perk.hit = (perk.hit || 1) * (1 + hit * 0.05)
  // Later opponents are a little tougher; accuracy improves separately.
  foe.hp = foe.max = foe.hp + Math.floor(stage / 3) * 5
  return prepareTurn(setupGround(g))
}
