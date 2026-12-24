import { active, combat } from './game.js'
import { mapFor } from './grounds.js'
import { t } from './i18n.js'

const pierce = Math.round(combat.piercePower * 100)
const canPierce = (g) => active(g).perk.skill === 'pierce' && mapFor(g).blocks.length > 0

// A displayed threshold must correspond to an actual piercing shot, even
// when the charge is just below it and rounding would show the same number.
function percent(power, hasPierce) {
  const value = Math.round(power * 100)
  return hasPierce && power < combat.piercePower ? Math.min(value, pierce - 1) : value
}

export function previousPower(g, hasPierce = canPierce(g)) {
  const { lastPower } = active(g)
  return Number.isFinite(lastPower) ? t('scope.previous', { power: percent(lastPower, hasPierce) }) : ''
}

// Markers belong to the firing boat. Rebuild them only when charging starts.
export function prepareMeter(g, ids) {
  ids.power?.removeAttribute('data-edge')
  const hasPierce = canPierce(g)
  ids.pierceMark.hidden = ids.piercePower.hidden = !hasPierce
  if (hasPierce) {
    ids.pierceMark.style.bottom = combat.piercePower * 100 + '%'
    ids.piercePower.textContent = t('coach.pierce', { power: pierce })
  }
  const previous = previousPower(g, hasPierce)
  ids.lastMark.hidden = ids.lastPower.hidden = !previous
  if (previous) {
    ids.lastMark.style.bottom = active(g).lastPower * 100 + '%'
    ids.lastPower.textContent = previous
  }
}

export function renderPower(ids, power) {
  const hasPierce = !ids.pierceMark.hidden
  const text = percent(power, hasPierce) + '%'
  if (ids.powerNote.textContent !== text) ids.powerNote.textContent = text
  if (hasPierce) ids.piercePower.classList.toggle('ready', power >= combat.piercePower)
}
