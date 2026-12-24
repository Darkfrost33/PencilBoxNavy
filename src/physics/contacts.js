import { t as tr } from '../i18n.js'
import { canDislodge, shipDamage } from '../naval.js'
import { loadAt, shotBonus } from '../roster.js'
import { RW, workingGuns } from '../fleet.js'
import { clamp, combat } from '../core/state.js'
import { deckLocal, lever, lidDepth, lidSide, local } from '../core/geometry.js'
import { multiplier, rangeClass } from '../core/aim.js'

// The lip acts as a detent. Only a sufficiently large off-centre impulse releases it.
// Assess one scored contact. Each projectile's collision handler controls repeat hits.
export function assess(
  boat,
  part,
  index,
  hit,
  velocity,
  range = 12,
  power = 0.5,
  shooter = null,
  j = 0,
  damageScale = 1,
) {
  const p = hit.y === undefined ? local(boat, hit) : deckLocal(boat, hit)
  const proximity = Math.min(
    ...workingGuns(boat).map((j) => Math.hypot(p.x - boat.guns[j], p.z + boat.d * 0.5 - 0.068)),
  )
  let missDistance = 0,
    damage = 0,
    slip = '',
    text = tr('hit.miss'),
    torque = 0
  if (part === 'cover' || part === 'gap') {
    text = part === 'gap' ? tr('hit.gap') : tr('hit.cover')
  } else if (part === 'ruler') {
    const along = p.z + boat.d * 0.5 - 0.068,
      across = p.x - boat.guns[index]
    // Keep the latch calibration in classroom speed units on every board.
    const scale = shooter?.launchSpeed ?? 1
    const speed = Math.max(0, -velocity.y) / scale
    const arm = lever(boat, index)
    const leverage = Math.min(1, Math.abs(along) / (along > 0 ? arm.inside : arm.outside))
    torque =
      (speed + (0.11 * Math.hypot(velocity.x, velocity.z)) / scale) *
      (leverage + 0.23 * Math.min(1, Math.abs(across) / RW))
    if (canDislodge(shooter, boat) && torque > (along > 0 ? 7.55 : 9.18) && Math.abs(along) > 0.42)
      slip = along > 0 ? 'in' : 'out'
    damage = 29 + Math.round(clamp(torque, 0, 9))
    text = tr('hit.ruler')
  } else if (part === 'hull') {
    damage = Math.round(14 + 14 * Math.max(0, 1 - proximity / 2.9))
    text = proximity < 0.78 ? tr('hit.launcher') : tr('hit.hull')
  } else {
    const extra = lidDepth(boat)
    missDistance = Math.hypot(
      Math.max(Math.abs(p.x - lidSide(boat) * extra * 0.5) - (boat.w + extra) * 0.5, 0),
      Math.max(Math.abs(p.z) - boat.d * 0.5, 0),
    )
    const reach = 1.35 * (shooter ? loadAt(shooter, j).splash || 1 : 1)
    if (missDistance < reach) {
      damage = Math.round(2 + 10 * (1 - missDistance / reach))
      text = tr('hit.graze')
    }
  }
  const boost = multiplier(range, power) * (shooter ? shotBonus(shooter, j, power) : 1)
  if (part !== 'desk') damage = Math.round(damage * boost)
  return {
    missDistance,
    damage: shipDamage(shooter, boat, damage * damageScale),
    ...(shooter?.ship ? { scaled: true } : {}),
    text,
    part,
    index,
    slip,
    fall: '',
    torque,
    hit,
    boost,
    range: tr('range.' + rangeClass(range)),
  }
}
export function detonate(hit, victim) {
  if (hit.damage && victim.painted) {
    hit.detonated = true
    hit.extra = Math.min(combat.paintDamage, victim.hp - hit.damage)
    hit.damage += hit.extra
    hit.text = tr('hit.detonate')
  }
}
