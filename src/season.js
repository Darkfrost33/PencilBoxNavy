import { setupGround, layout } from './grounds.js'
import { createMatch, prepareTurn, RAD, FLEET } from './game.js'
import { CLASS, AMMO, HERO, SHIELD_PAIR } from './roster.js'

const chapters = {
  0: {
    name: '粉笔码头',
    noSupplies: true,
    rivalHealth: 0.5,
    hint: '从码头的开口驶出，再试试蓄力',
    exit: 0.72,
    place: [
      ['dock', -3.35, 4.15, 1.2, 5.1],
      ['dock', -8.15, 6.85, 10.8, 1.07],
      ['dock', -12.95, 4.15, 1.2, 5.1],
    ],
  },
  1: {
    name: '弯道追逐',
    noSupplies: true,
    rivalHealth: 2 / 3,
    hint: '飞燕会绕行，绕自己的船拖动来转向',
    orbit: true,
    place: [
      ['tower', 0, -5.68],
      ['books', 0.3, 5.92, 1.76, 3, 2.82],
    ],
  },
  2: {
    name: '隔桌远射',
    hint: '隔着桌缝，试着把尺子推回去',
    long: true,
    place: [
      ['pencil', -4.5, 5.54],
      ['gum', 4.72, -5.1],
    ],
  },
  3: { hint: '第 3 回合起，进补给圈再开炮领取', supplyLesson: true },
  4: { hint: '把支点滑向高抛，越过正中的书堆', arcLesson: true },
  5: {
    name: '双峰书湾',
    hint: '两堆书一高一低，也能借纸坡越过',
    blocks: [],
    place: [
      ['books', -1.55, -3.9, 4.34, 3.34, 4.48],
      ['books', 1.82, 3.12, 2.08, 4.08, 3.34],
      ['pad', -5.44, 3.8, 6.1, 6.85, 1.03, 1],
      ['supply', -7.7, 2.35, 0],
      ['supply', 8.1, -2.6, 1],
      ['supply', 7.48, 3.6, 2],
      ['gum', -1.6, 0.43],
      ['pencil', 4.81, -1.97],
    ],
  },
  6: {
    place: [
      ['supply', -7.42, -2.3, 0],
      ['supply', 8.1, -2.6, 1],
      ['supply', 7.29, 4.15, 2],
      ['pad', -5.24, -4.43, 6.1, 5.8, 1.32, 2],
      ['books', 3.25, 6.08, 2.45, 3.45, 2.75],
    ],
  },
  8: {
    place: [
      ['pencil', 0.6, -4.94],
      ['pencil', -0.7, 4.96],
    ],
  },
}
// Extra classmates join the free-for-all. Only the stage's featured skill is awarded.
const challengers = {
  5: [[4, 2, 0]],
  6: [[9, 0, 4]],
  8: [
    [6, 0, 4],
    [2, 2, 3],
  ],
}
export const bosses = {
  9: {
    id: 'doubleCheck',
    name: '二次验算',
    bonus: 25,
    desc: '每回合第二炮更准，伤害提高 25%。打掉一门炮可打断。',
  },
  10: { id: 'spare', name: '备用零件', bonus: 35, desc: '首次降至半血且未沉没，回复 25 点并获得两面环绕盾' },
  11: { id: 'stay', name: '强制留堂', bonus: 50, desc: '开场带两面盾，直击让对手下回合体力减 20' },
}
export const contest = (g) =>
  g.boats[1].boss?.id === 'doubleCheck'
    ? '班长考核'
    : g.boats[1].boss
      ? '首领战'
      : g.boats.length === 4
        ? '四方混战'
        : g.boats.length === 3
          ? '三方混战'
          : ''

export const ROUTE = [
  // pilot, hull, eraser, battlefield, opening distance from centre, two lanes, two headings
  [9, 2, 0, 0, 8.65, 3.43, 0, 0, 180],
  [4, 0, 2, 0, 6.72, 0, -2.16, -21, 188],
  [5, 2, 2, 1, 10.25, 0, 0, 0, 180],
  [1, 1, 0, 1, 7.65, 0.22, -1.42, 14, 175],
  [6, 0, 4, 2, 8.38, 2.73, -2.37, 22, 204],
  [8, 0, 0, 2, 7.36, 2.11, -0.57, 15, 182],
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
    (s.skin == null || s.skin === -1 || unlocked(s).includes(s.skin)) &&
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
    g.boats.some((b, i) => i > 0 && b.hp > 0) ||
    !g.boats[0].hp ||
    g.stage !== s.cleared ||
    g.stage >= ROUTE.length
  )
    return false
  s.cleared++
  return true
}
export function schoolMatch(s, stage = s.cleared) {
  const rival = ROUTE[stage]
  const seats = [[HERO, s.hull, s.ammo], [rival.pilot, rival.hull, rival.ammo], ...(challengers[stage] || [])]
  const column = (i) => seats.map((c) => c[i])
  const g = createMatch(column(1), true, column(0), column(2), rival.map)
  g.stage = stage
  if (chapters[stage]) g.ground = layout(rival.map, chapters[stage])
  const [hero, foe] = g.boats
  if (g.boats.length === 2) {
    Object.assign(hero, { x: -rival.span, z: rival.left, angle: rival.bearing * RAD })
    Object.assign(foe, { x: rival.span, z: rival.right, angle: rival.enemy * RAD })
  }
  if (bosses[stage]) {
    foe.boss = bosses[stage]
    foe.hp += foe.boss.bonus
    if (foe.boss.id === 'stay') foe.shield = SHIELD_PAIR
  }
  if (g.ground?.long) hero.extensions.fill(0.94)
  const [life, hit, movement, turn] = s.levels
  const perk = (hero.perk = { ...CLASS[s.trait], name: '小船长', role: '挑战者' })
  hero.skin = s.skin ?? s.trait
  hero.shield = perk.skill === 'vip' ? SHIELD_PAIR : 0
  hero.hp = hero.max = hero.hp + life * 6
  hero.speed *= 1 + movement * 0.08
  hero.turn *= 1 + turn * 0.1
  perk.hit = 1 + hit * 0.05
  // Later opponents are a little tougher; accuracy improves separately.
  foe.hp = foe.max = Math.round(foe.hp * (chapters[stage]?.rivalHealth ?? 1)) + Math.floor(stage / 3) * 5
  return prepareTurn(setupGround(g))
}
