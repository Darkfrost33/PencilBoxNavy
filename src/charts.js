import { FLEET } from './game.js'
import { AMMO, CLASS, outfit } from './roster.js'
const pct = (n) => Math.round(n * 100) + '%'
function trait(p) {
  const key = Object.keys(p).find((k) => typeof p[k] === 'number')
  const [label, value, max, unit] = {
    pace: ['蓄力时长', 1.32 * p.pace, 1.8, 's'],
    hit: ['直击威力', p.hit, 1.5],
    steering: ['转向效率', p.steering, 1.5],
    hp: ['额外耐久', p.hp, 20, ''],
    stride: ['移动效率', p.stride, 1.5],
    launch: ['发射初速', p.launch, 1.25],
    clay: ['可塑球威力', p.clay, 1.5],
    smash: ['强击威力', p.smash, 1.5],
    steady: ['尺子抗震', p.steady, 1.5],
    splash: ['擦边范围', p.splash, 1.6],
    leverage: ['伸尺威力', p.leverage, 1.5],
    guard: ['承受直击', p.guard, 1.25],
  }[key]
  return [label, value, max, unit === undefined ? pct(value) : +value.toFixed(2) + unit]
}
export function attributes(step, pending, side, index) {
  let rows
  if (step === 2) {
    const a = AMMO[index]
    rows = [
      ['发射初速', a.speed, 1.2, pct(a.speed)],
      ['直击威力', a.hit, 1.5, pct(a.hit)],
      ['擦边范围', a.splash || 1, 1.6, pct(a.splash || 1)],
      ['重量', a.mass, 0.07, Math.round(1000 * a.mass) + 'g'],
    ]
  } else {
    const pilot = step ? pending.pilots[side] : index
    const b = pending.ship?.(index) || outfit(FLEET[step ? index : pending.types[side]], side, pilot)
    rows = [
      ['耐久', b.hp, 145, b.hp],
      ['转向', b.turn, 58, +b.turn.toFixed(1) + '°'],
      ['移动', b.speed, 1.55, +(b.speed * 5).toFixed(1) + 'cm'],
      step ? ['每回合', b.guns.length, 2, b.guns.length + ' 炮'] : trait(CLASS[pilot]),
    ]
  }
  return (
    '<div class="skills">' +
    rows
      .map(
        ([name, value, max, label]) =>
          `<div><span>${name}</span><i><em style="width:${Math.min(100, (100 * value) / max)}%"></em></i><b>${label}</b></div>`,
      )
      .join('') +
    '</div>'
  )
}
