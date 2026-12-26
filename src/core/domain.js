import { active, combat, ended, isCPU, rivals, target } from './state.js'
import { bearing, muzzle } from './geometry.js'
import { velocity } from './aim.js'
import { descendingArc } from '../ballistics.js'
import { wind } from '../grounds.js'
import { chartFor } from '../recon.js'

export const ENERGY_CAP = 100

// Charge once per trigger, even when a bounce or a spread hits several boats.
// The primary result already includes its pellets and any detonated paint.
export function energyGain(result) {
  const hits = [result, ...(result.others || [])]
  if (result.opening) hits.push(result.opening)
  const damage = hits.reduce((sum, hit) => sum + hit.damage, 0)
  const ruler = hits.some(hit => hit.part === 'ruler' || hit.pellets?.some(p => p.part === 'ruler'))
  const points = combat.energyPerShot + Math.round(damage * combat.energyPerDamage * 2) / 2
  // Losing just one of a twin's rulers deals zero HP damage but is still a direct hit.
  const gain = ruler ? Math.max(Math.ceil(ENERGY_CAP / 3), points + combat.rulerEnergy) : points
  return Math.min(combat.energyLimit, gain)
}

// Target selection and trajectory previews never spend a shot.
function intendedRival(g, power) {
  const shooter = active(g)
  const sight = chartFor(g, shooter.team)
  const options = rivals(g).filter(boat => !sight || sight.visible.has(boat.side))
  if (options.length <= 1) return options[0]
  if (isCPU(g) && options.includes(target(g))) return target(g)
  const origin = muzzle(shooter, g.gun)
  const arc = descendingArc(velocity(power, shooter, g.gun), -origin.y)
  const x = origin.x + Math.cos(shooter.angle) * arc.range
  const z = origin.z - Math.sin(shooter.angle) * arc.range + wind(g) * arc.drift
  // The barrel selects the lane. Landing distance separates boats in the same lane.
  const score = boat => Math.abs(bearing(shooter, boat, shooter.guns[g.gun])) +
    0.025 * Math.hypot(x - boat.x, z - boat.z)
  return options.sort((a, b) => score(a) - score(b))[0]
}

export function domainShot(g, power) {
  if (!active(g).domainShots) return null
  const opponent = intendedRival(g, power)
  if (!opponent) return null
  return { target: opponent.side, guaranteed: true }
}

export function commitDomainShot(g, power) {
  g.domain = domainShot(g, power)
  if (g.domain) active(g).domainShots--
}

export function clearDomain(boat) {
  boat.domainUntil = 0
  boat.domainShots = 0
}

export function chargeDomain(g, result) {
  const boat = active(g)
  // Keep the last shot's field through flight, then retire it before recharging.
  if (boat.domainUntil && !boat.domainShots) clearDomain(boat)
  // Credit the final hit, but leave the knockout uninterrupted. A sinking
  // in a free-for-all can still leave a playable opponent on the table.
  boat.energy = Math.min(ENERGY_CAP, boat.energy + energyGain(result))
  if (boat.energy < ENERGY_CAP || ended(g)) return
  boat.energy = 0
  const opponents = rivals(g).filter(other => other.domainUntil)
  if (opponents.length) {
    const clash = [...opponents, boat]
    clash.forEach(clearDomain)
    return clash.map(b => b.side)
  }
  boat.domainUntil = g.round + 2
  boat.domainShots = 2
  return [boat.side]
}
