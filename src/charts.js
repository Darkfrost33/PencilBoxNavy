import { AP_UNIT, FLEET, mobility } from './game.js'
import { AMMO, CLASS, outfit } from './roster.js'
const pct = (n) => Math.round(n * 100) + '%'
const move = {
  name: '移动性能',
  step: '+8%',
  key: 'move',
  describe: (value) => `每消耗 ${AP_UNIT} 点体力，能移动约 ${value.replace('mm', '毫米')}。`,
}
const turn = {
  name: '转向性能',
  step: '+10%',
  key: 'turn',
  describe: (value) => `每消耗 ${AP_UNIT} 点体力，能转动约 ${value}。`,
}
export const STATS = [{ name: '耐久', step: '+6' }, { name: '直击', step: '+5%' }, move, turn]

export function statLabel(stat, value) {
  const name = stat.name ?? stat
  const help = stat.describe
    ? `<button type="button" class="statHelp" aria-label="${name}说明" aria-describedby="${stat.key}Tip">!</button><span class="statTip" id="${stat.key}Tip" role="tooltip">${stat.describe(value)}</span>`
    : ''
  return `<span class="statName"><span class="statText">${name}</span>${help}</span>`
}
export function attributes(step, pending, side, index) {
  if (!step) {
    const p = CLASS[index]
    return (
      '<div class="skillCard"><small>' +
      p.when +
      '</small><strong>' +
      p.trait +
      '</strong><p>' +
      p.desc +
      '</p></div>'
    )
  }
  let rows
  if (step === 2) {
    const a = AMMO[index]
    rows = [
      ['发射初速', a.speed, 1.2, pct(a.speed)],
      [a.spread ? '单颗威力' : '直击威力', a.hit, 1.5, pct(a.hit)],
      ['每炮弹数', a.spread?.length || 1, 3, (a.spread?.length || 1) + ' 颗'],
      [a.spread ? '单颗重量' : '重量', a.mass, 0.07, Math.round(1000 * a.mass) + 'g'],
    ]
  } else {
    const pilot = pending.pilots[side]
    const b = pending.ship?.(index) || outfit(FLEET[index], side, pilot)
    rows = [
      ['耐久', b.hp, 145, b.hp],
      [turn, b.turn, 66, mobility(b).turn],
      [move, b.speed, 1.75, mobility(b).move],
      ['每回合', b.guns.length, 2, b.guns.length + ' 炮'],
    ]
  }
  return (
    '<div class="skills" title="">' +
    rows
      .map(
        ([stat, value, max, label]) =>
          `<div>${statLabel(stat, label)}<i><em style="width:${Math.min(100, (100 * value) / max)}%"></em></i><b>${label}</b></div>`,
      )
      .join('') +
    '</div>' +
    (step === 1 ? '<small class="apNote">移动、转向、调尺共用 60 点体力</small>' : '')
  )
}
