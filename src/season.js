import { setupGround, layout } from './grounds.js'
import { createMatch, prepareTurn, RAD, FLEET } from './game.js'
import { CLASS, AMMO, HERO } from './roster.js'

const chapters = [
  {
    name: '粉笔码头',
    hint: '从码头的开口驶出，再试试蓄力',
    exit: 0.72,
    place: [
      ['dock', -3.35, 4.15, 1.2, 5.1],
      ['dock', -8.15, 6.85, 10.8, 1.07],
      ['dock', -12.95, 4.15, 1.2, 5.1],
    ],
  },
  {
    name: '弯道追逐',
    hint: '飞燕会绕行，左右拖动桌面调整船头',
    orbit: true,
    place: [
      ['tower', 0, -5.68],
      ['books', 0.3, 5.92, 1.76, 3, 2.82],
    ],
  },
  {
    name: '隔桌远射',
    hint: '隔着桌缝，试着把尺子推回去',
    long: true,
    place: [
      ['pencil', -4.5, 5.54],
      ['gum', 4.72, -5.1],
    ],
  },
]
// Each classmate is faced once, followed by the two teachers.
export const ROUTE = [
  // pilot, hull, eraser, battlefield, opening distance from centre, two lanes, two headings
  [9, 2, 0, 0, 8.65, 3.43, 0, 0, 180],
  [4, 0, 2, 0, 6.72, 0, -2.16, -21, 188],
  [5, 2, 2, 1, 10.25, 0, 0, 0, 180],
  [1, 1, 0, 1, 7.65, 0.22, -1.42, 14, 175],
  [6, 0, 4, 2, 8.38, 2.73, -2.37, 22, 204],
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
  ['10点移动', '+8%'],
  ['10点转向', '+10%'],
]
const key = 'pencilbox.arcade.v1'
export function rookie() {
  return { cleared: 0, levels: [0, 0, 0, 0], trait: -1, hull: 0, ammo: 0 }
}
// Preserve the original indices in saves even when the shelves are filtered.
export function availableGear(cleared) {
  const ids = (list) => list.flatMap((item, i) => (item.unlockAfter <= cleared ? [i] : []))
  return { types: ids(FLEET), ammo: ids(AMMO) }
}
export const prizeAt = (cleared) =>
  [...FLEET, ...AMMO]
    .filter((o) => o.unlockAfter === cleared)
    .map((o) => o.name)
    .join('、')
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
    if (validSeason(s)) {
      const gear = availableGear(s.cleared)
      if (!gear.types.includes(s.hull)) s.hull = 0
      if (!gear.ammo.includes(s.ammo)) s.ammo = 0
      return s
    }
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
  if (chapters[stage]) g.ground = layout(rival.map, chapters[stage])
  const [hero, foe] = g.boats
  Object.assign(hero, { x: -rival.span, z: rival.left, angle: rival.bearing * RAD })
  Object.assign(foe, { x: rival.span, z: rival.right, angle: rival.enemy * RAD })
  if (g.ground?.long) hero.extensions.fill(0.94)
  const [life, hit, movement, turn] = s.levels
  const perk = (hero.perk = { ...CLASS[s.trait], name: '小船长', role: '挑战者' })
  hero.shield = perk.skill === 'vip'
  hero.hp = hero.max = hero.hp + life * 6
  hero.speed *= 1 + movement * 0.08
  hero.turn *= 1 + turn * 0.1
  perk.hit = 1 + hit * 0.05
  // Later opponents are a little tougher; accuracy improves separately.
  foe.hp = foe.max = foe.hp + Math.floor(stage / 3) * 5
  return prepareTurn(setupGround(g))
}
