import { active, AP, combat, ended, FIRST_SUPPLY_ROUND, rivals } from './state.js'
import { propose } from './actions.js'
import { clearDomain } from './domain.js'
import { bearing, local, lidSide } from './geometry.js'
import { workingGuns } from '../fleet.js'
import { mapFor, surface } from '../grounds.js'
import { advanceRecon, observeFleet } from '../recon.js'
import { shieldGain } from '../roster.js'
import { t as tr } from '../i18n.js'

export function ready(g) {
  return g.turn !== 0 || g.ground?.exit == null || g.round > 1 || !!g.ground.departed
}

function pickRival(g) {
  const b = active(g)
  const rank = (t) =>
    Math.hypot(t.x - b.x, t.z - b.z) +
    4.2 * Math.abs(bearing(b, t, b.guns[g.gun])) +
    (3 * t.hp) / t.max +
    (t.side === g.lastHit ? 5 : 0)
  g.foe = rivals(g).sort((a, c) => rank(a) - rank(c))[0]?.side
}

export function prepareTurn(g) {
  const b = active(g)
  pickRival(g)
  g.start = { x: b.x, z: b.z, angle: b.angle }
  g.supply = null
  b.sprinted = false
  if (g.ground?.noSupplies || g.round < FIRST_SUPPLY_ROUND || g.round < (b.resupply || 0)) return g
  const repair = b.hp < b.max && (b.shield || b.lastPickup === 'shield' || b.hp <= b.max * 0.48)
  if (!repair && !shieldGain(b)) return g
  // Boats may have moved before the first drop. Use the map's point only if still reachable.
  const drop = g.round === FIRST_SUPPLY_ROUND && mapFor(g).drops?.[g.turn]
  const fixed = drop && propose(g, 'move', { dx: drop.x - b.x, dz: drop.z - b.z })
  if (fixed && !fixed.issue) {
    const { x, z } = fixed.pose
    g.supply = {
      x,
      z,
      y: surface(mapFor(g), x, z),
      kind: repair ? 'repair' : 'shield',
      label: repair ? tr('supply.repair') : tr('supply.shield'),
    }
    return g
  }
  const sign = b.x > 0 ? -1 : 1
  const away = b.z > 2 ? -1 : 1
  // Prefer open water beside the case. Keep a reachable fallback in tight lanes.
  let best = -Infinity
  for (const [u, v] of [
    [1, 0.43 * sign * away],
    [0.85, 0.58 * sign * away],
    [0.65, 0.8],
    [0.35, 1],
    [-0.55, 0.86],
    [0.5, -0.93],
    [-0.65, -0.8],
    [1, 0],
    [-1, 0],
    [0, -1],
    [0, 1],
  ]) {
    const length = Math.min(3.85, b.speed * 4.65) / Math.hypot(u, v)
    const dx = u * sign * length,
      dz = v * away * length
    const a = propose(g, 'move', { dx, dz })
    if (a.issue) continue
    const { x, z } = a.pose
    const rel = local(b, a.pose)
    const lateral = -rel.x * lidSide(b)
    const clear = lateral > b.w * 0.5 + 0.64
    const score = (clear ? 4 : 0) + (Math.abs(z) < 5 ? 2 : 0) + (u > 0 ? 1 : 0) - Math.max(0, Math.abs(z) - 5)
    if (score <= best) continue
    best = score
    g.supply = {
      x,
      z,
      y: surface(mapFor(g), x, z),
      kind: repair ? 'repair' : 'shield',
      label: repair ? tr('supply.repair') : tr('supply.shield'),
    }
    if (best === 7) break
  }
  return g
}
export const SUPPLY_RADIUS = 1.18
export function inSupply(g, pose = active(g)) {
  if (!g.supply || (g.supply.kind === 'shield' && !shieldGain(pose))) return false
  return Math.hypot(g.supply.x - pose.x, g.supply.z - pose.z) <= SUPPLY_RADIUS
}
export function evades(g, pose = active(g)) {
  return Math.hypot(pose.x - g.start.x, pose.z - g.start.z) >= combat.evadeDistance
}
export const repairAmount = (b) => Math.min(b.max - b.hp, combat.tapeHeal)
export function commitPosition(g) {
  if (g.recon) observeFleet(g)
  if (g.followUp) return ''
  const b = active(g)
  b.evaded = evades(g, b)
  const picked = inSupply(g) ? g.supply : null
  g.supply = null
  if (!picked) return ''
  b.resupply = g.round + 3
  b.lastPickup = picked.kind
  if (picked.kind === 'shield') {
    b.shield += shieldGain(b)
    return tr('supply.shieldPickup', { count: b.shield })
  }
  const heal = repairAmount(b)
  b.hp += heal
  return tr('supply.repairPickup', { amount: heal })
}

// The presentation can anticipate a timeout at impact, but the clock
// actually expires only when the last usable barrel hands off.
export function handoffPlan(g) {
  const boat = active(g)
  const next = workingGuns(boat).find(j => j > g.gun)
  const expires = next === undefined && boat.domainUntil > 0 && boat.domainUntil <= g.round
  return { next, expires }
}

export function finishShot(g) {
  g.domain = null
  if (ended(g)) {
    g.phase = 'over'
    return
  }
  const { next, expires } = handoffPlan(g)
  g.followUp = next !== undefined
  if (g.followUp) {
    g.gun = next
    pickRival(g)
  } else {
    if (expires) clearDomain(active(g))
    active(g).detained = false
    active(g).stuck = false
    active(g).punished = false
    do {
      g.turn = (g.turn + 1) % g.boats.length
      if (!g.turn) g.round++
    } while (!active(g).hp)
    g.gun = workingGuns(active(g))[0]
    g.ap = AP - (active(g).stuck || active(g).punished ? combat.clayPenalty : 0)
  }
  g.phase = 'aim'
  if (!g.followUp) prepareTurn(g)
  if (g.recon) advanceRecon(g)
}
