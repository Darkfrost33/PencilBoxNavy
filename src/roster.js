// Portrait order follows the four columns of the illustrated class photo.
export const CLASS = [
  { name: '林晓晴', role: '班长', trait: '稳扎稳打', desc: '蓄力条慢 15%', pace: 1 / 0.85 },
  { name: '王小满', role: '小胖墩', trait: '大力出奇迹', desc: '直击伤害 +12%', hit: 1.12 },
  { name: '皮小川', role: '捣蛋鬼', trait: '转弯高手', desc: '每点转角 +30%', steering: 1.3 },
  { name: '顾子豪', role: '小少爷', trait: '文具豪装', desc: '初始耐久 +15', hp: 15 },
  { name: '赵飞燕', role: '体育委员', trait: '短跑健将', desc: '每点移动 +25%', stride: 1.25 },
  { name: '邱小博', role: '数学课代表', trait: '算准距离', desc: '初速度 +7%', launch: 1.07 },
  { name: '沈彩虹', role: '美术委员', trait: '巧手捏泥', desc: '可塑球直击 +25%', clay: 1.25 },
  { name: '石磊', role: '棒球小子', trait: '全力一击', desc: '蓄力过八成，直击 +22%', smash: 1.22 },
  { name: '许安安', role: '图书管理员', trait: '细心收纳', desc: '尺子抗震 +20%', steady: 1.2 },
  { name: '陈豆豆', role: '弹珠大王', trait: '擦边好手', desc: '擦边范围 +45%', splash: 1.45 },
  { name: '周老师', role: '科学老师', trait: '杠杆原理', desc: '伸尺过半，直击 +17%', leverage: 1.17 },
  { name: '严主任', role: '教导主任', trait: '铁面无私', desc: '受到直击伤害 −10%', guard: 0.9 },
]
export const AMMO = [
  { name: '方块橡皮', desc: '标准射程，威力均衡', speed: 1, hit: 1, size: [0.73, 0.42, 0.73], mass: 0.035 },
  {
    name: '大力砖',
    desc: '初速 −16%，直击 +36%',
    speed: 0.84,
    hit: 1.36,
    size: [0.99, 0.63, 1.12],
    mass: 0.066,
  },
  {
    name: '可塑球',
    desc: '初速 +12%，直击 −12%',
    speed: 1.12,
    hit: 0.88,
    size: [0.76, 0.76, 0.76],
    mass: 0.028,
  },
  {
    name: '小白兔',
    desc: '擦边范围 +60%，直击 −6%',
    speed: 0.97,
    hit: 0.94,
    size: [0.78, 0.46, 0.98],
    mass: 0.032,
    splash: 1.6,
  },
]
export const HERO = 12
export function expression(i) {
  return (
    '<i aria-hidden="true" class="face reaction" style="--col:' +
    (i % 4) +
    ';--row:' +
    Math.floor(i / 4) +
    '"></i>'
  )
}
export const portrait = (i) =>
  i === HERO
    ? expression(HERO)
    : '<i aria-hidden="true" class="face" style="--col:' + (i % 4) + ';--row:' + Math.floor(i / 4) + '"></i>'
export function outfit(spec, side, pilot = 0, ammo = 0) {
  const perk = pilot === HERO ? { name: '小船长', role: '挑战者' } : CLASS[pilot]
  const hp = spec.hp + (perk.hp || 0)
  return {
    ...spec,
    pilot,
    disabled: [],
    perk,
    side,
    hp,
    max: hp,
    speed: spec.speed * (perk.stride || 1),
    turn: spec.turn * (perk.steering || 1),
    extensions: spec.guns.map(() => 0.5),
    shims: spec.guns.map(() => 0),
    loads: spec.guns.map(() => ammo),
  }
}
export const loadAt = (b, j = 0) => AMMO[b.loads?.[j] ?? 0]
export const slideAt = (b, j = 0) => b.extensions?.[j] ?? 0.5
export function shotBonus(b, j, p) {
  const perk = b.perk || {},
    ext = slideAt(b, j)
  return (
    loadAt(b, j).hit *
    (0.77 + 0.52 * ext) *
    (perk.hit || 1) *
    (b.loads?.[j] === 2 ? perk.clay || 1 : 1) *
    (p >= 0.8 ? perk.smash || 1 : 1) *
    (ext > 0.5 ? perk.leverage || 1 : 1)
  )
}
