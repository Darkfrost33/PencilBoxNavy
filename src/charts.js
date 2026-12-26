import { AP, AP_UNIT, mobility } from './game.js'
import { upgrades } from './season.js'
import { t } from './i18n.js'

const pct = (n) => Math.round(n * 100) + '%'
const move = {
  name: t('stat.move'),
  step: '+' + pct(upgrades.move),
  key: 'move',
  describe: (value) => t('stat.distance', { ap: AP_UNIT, value: parseFloat(value) }),
}
const turn = {
  name: t('stat.turn'),
  step: '+' + pct(upgrades.turn),
  key: 'turn',
  describe: (value) => t('stat.rotation', { ap: AP_UNIT, value }),
}
export const STATS = [
  { name: t('stat.hp'), step: '+' + upgrades.hp },
  { name: t('stat.hit'), step: '+' + pct(upgrades.hit) },
  move,
  turn,
]

export function statLabel(stat, value) {
  const name = stat.name ?? stat
  const help = stat.describe
    ? `<button type="button" class="statHelp" aria-label="${t('stat.help', { name })}" aria-describedby="${stat.key}Tip">!</button><span class="statTip" id="${stat.key}Tip" role="tooltip">${stat.describe(value)}</span>`
    : ''
  return `<span class="statName"><span class="statText">${name}</span>${help}</span>`
}
export function attributes(category, item) {
  let rows
  if (category === 'ammo') {
    const a = item
    const count = a.spread?.length || 1
    rows = [
      [t('stat.speed'), a.speed, 1.2, pct(a.speed)],
      [a.spread ? t('stat.pelletDamage') : t('stat.damage'), a.hit, 1.5, pct(a.hit)],
      [t('stat.rounds'), count, 3, t('stat.pellets', { count })],
      [a.spread ? t('stat.pelletMass') : t('stat.mass'), a.mass, 0.07, Math.round(1000 * a.mass) + 'g'],
    ]
  } else {
    const b = item
    rows = [
      [t('stat.hp'), b.hp, 145, b.hp],
      [turn, b.turn, 66, mobility(b).turn],
      [move, b.speed, 1.75, mobility(b).move],
      [t('stat.rate'), b.guns.length, 2, t('stat.shots', { count: b.guns.length })],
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
    (category === 'types' ? `<small class="apNote">${t('hud.apHint', { ap: AP })}</small>` : '')
  )
}
