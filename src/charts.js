import { FLEET } from './game.js'
import { AMMO, CLASS, outfit } from './roster.js'
const pct = (n) => Math.round(n * 100) + '%'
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
      ['每点转向', b.turn, 58, +b.turn.toFixed(1) + '°'],
      ['每点移动', b.speed, 1.55, +(b.speed * 5).toFixed(1) + 'cm'],
      ['每回合', b.guns.length, 2, b.guns.length + ' 炮'],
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
    '</div>' +
    (step === 1 ? '<small class="apNote">移动、转向、调尺共用 6 点体力</small>' : '')
  )
}
