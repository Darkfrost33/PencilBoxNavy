// Portrait order follows the four columns of the illustrated class photo.
export const CLASS = [
  {
    name: '林晓晴',
    role: '班长',
    trait: '错题本',
    desc: '首次落空且没有盾牌时，获得两面环绕盾',
    skill: 'review',
    when: '每局一次',
  },
  {
    name: '王小满',
    role: '小胖墩',
    trait: '课间加餐',
    desc: '首次降到半血且未沉没，回复 25 点',
    skill: 'snack',
    when: '每局一次',
  },
  {
    name: '皮小川',
    role: '捣蛋鬼',
    trait: '恶作剧',
    desc: '直接命中，把对手尺子推回盒内',
    skill: 'prank',
    when: '直击触发',
  },
  {
    name: '顾子豪',
    role: '小少爷',
    trait: '限量护套',
    desc: '开局自带两面环绕盾，拦截撞上盾面的橡皮',
    skill: 'vip',
    when: '开场生效',
  },
  {
    name: '赵飞燕',
    role: '体育委员',
    trait: '接力冲刺',
    desc: '每回合首次移动满 10 厘米退还消耗',
    skill: 'sprint',
    when: '每回合一次',
  },
  {
    name: '邱小博',
    role: '数学课代表',
    trait: '记住刻度',
    desc: '蓄力经过上次力度时停一拍',
    skill: 'memory',
    when: '第二炮起',
  },
  {
    name: '沈彩虹',
    role: '美术委员',
    trait: '颜料炸弹',
    desc: '命中涂色，下次命中引爆 18 点',
    skill: 'paint',
    when: '交替触发',
  },
  {
    name: '石磊',
    role: '棒球小子',
    trait: '全垒打',
    desc: '七成力起，橡皮能穿过掩体',
    skill: 'pierce',
    when: '强力发射',
  },
  {
    name: '许安安',
    role: '图书管理员',
    trait: '救命书签',
    desc: '最后一把尺首次掉落时救回',
    skill: 'bookmark',
    when: '每局一次',
  },
  {
    name: '陈豆豆',
    role: '弹珠大王',
    trait: '水漂高手',
    desc: '打短了会在桌上再跳一下',
    skill: 'skip',
    when: '落桌触发',
  },
  {
    name: '周老师',
    role: '班主任',
    trait: '弹簧实验',
    desc: '长短尺交替开炮，每次增伤 15%，最多三层',
    skill: 'spring',
    when: '收至 ⅓ 或伸至 ⅔',
  },
  {
    name: '严主任',
    role: '教导主任',
    trait: '没收直尺',
    desc: '直击后，封住对手下回合调尺',
    skill: 'detention',
    when: '直击触发',
  },
]
export const AMMO = [
  {
    name: '方块橡皮',
    unlockAfter: 0,
    desc: '标准射程，威力均衡',
    speed: 1,
    hit: 1,
    size: [0.73, 0.42, 0.73],
    inkArea: 0.22,
    mass: 0.035,
  },
  {
    name: '大力砖',
    unlockAfter: 3,
    desc: '近距离重击，射程短',
    speed: 0.8,
    hit: 1.16,
    size: [0.99, 0.63, 1.12],
    inkArea: 0.34,
    mass: 0.066,
  },
  {
    name: '可塑球',
    unlockAfter: 2,
    desc: '黏住船身，下回合少 20 点体力',
    sticky: true,
    speed: 1.09,
    hit: 0.82,
    size: [0.76, 0.76, 0.76],
    inkArea: 0.2,
    mass: 0.028,
  },
  {
    name: '小白兔',
    unlockAfter: 6,
    desc: '弹跳一次，两次落点各自结算伤害',
    speed: 0.97,
    hit: 0.76,
    size: [0.78, 0.46, 0.98],
    inkArea: 0.24,
    mass: 0.032,
    bounce: true,
  },
  {
    name: '三色散射',
    unlockAfter: 5,
    desc: '一炮三颗，扇形散开，单颗较轻',
    spread: [0, -0.103, 0.103],
    colors: [0xf04b55, 0x11a49f, 0xffb82c],
    inkArea: 0.075,
    speed: 0.97,
    hit: 0.35,
    size: [0.46, 0.32, 0.47],
    mass: 0.014,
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
export const SHIELD_PAIR = 2
export const MAX_SHIELDS = 4
export const shieldGain = (boat) => Math.max(0, Math.min(SHIELD_PAIR, MAX_SHIELDS - boat.shield))
export function outfit(spec, side, pilot = 0, ammo = 0) {
  const perk = pilot === HERO ? { name: '小船长', role: '挑战者' } : CLASS[pilot]
  const hp = spec.hp
  return {
    ...spec,
    pilot,
    skin: pilot,
    disabled: [],
    perk,
    side,
    hp,
    max: hp,
    shield: perk.skill === 'vip' ? SHIELD_PAIR : 0,
    offset: 0,
    extensions: spec.guns.map(() => 0.5),
    shims: spec.guns.map(() => 0),
    loads: spec.guns.map(() => ammo),
  }
}
export const loadAt = (b, j = 0) => AMMO[b.loads?.[j] ?? 0]
export const slideAt = (b, j = 0) => b.extensions?.[j] ?? 0.5
export function springStep(b, j) {
  const v = slideAt(b, j)
  const end = v <= 1 / 3 ? -1 : v >= 2 / 3 ? 1 : 0
  const count = end && end === -b.springEnd ? Math.min(3, (b.springCount || 0) + 1) : 0
  return { springEnd: end, springCount: count }
}
export function shotBonus(b, j) {
  return (
    loadAt(b, j).hit *
    (0.77 + 0.52 * slideAt(b, j)) *
    (b.perk?.hit || 1) *
    (b.boss?.id === 'doubleCheck' && j === 1 && !b.disabled.length ? 1.25 : 1) *
    (b.perk?.skill === 'spring' ? 1 + 0.15 * springStep(b, j).springCount : 1)
  )
}
