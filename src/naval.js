import ships from '../data/naval.json' with { type: 'json' }
import { checkIds, indexById } from './catalog.js'
import { FLEET } from './fleet.js'
import { mapFor, NAVAL_CELL } from './grounds.js'
import { t } from './i18n.js'
import { AMMO } from './roster.js'

export { NAVAL_CELL }
const positive = (n) => Number.isFinite(n) && n > 0
const fraction = (n) => positive(n) && n < 1

function compileShip(ship) {
  const { id, role, hp, speed, turn, power, sight, shellSight, extension = 0.5 } = ship
  const hullSlot = indexById(FLEET, ship.hull)
  const ammoSlot = indexById(AMMO, ship.ammo)
  if (!['main', 'scout', 'support'].includes(role) || !Number.isInteger(hp) ||
      !Number.isInteger(ship.flareShots) || ship.flareShots < 1 ||
      ![hp, speed, turn, power, sight, shellSight].every(positive) ||
      !Number.isFinite(extension) || extension < 0 || extension > 1)
    throw new Error('Invalid ship stats for ' + id)
  // A scout's cap covers a whole volley. Naval ammo settles once, after
  // pellet aggregation, so a separate scored bounce is not a valid load.
  if ((role === 'scout' && (!fraction(ship.damageCap) || FLEET[hullSlot].guns.length !== 1)) ||
      (ship.armor != null && !fraction(ship.armor)) ||
      (ship.intercepts != null && (!Number.isInteger(ship.intercepts) || ship.intercepts < 1 || !positive(ship.interceptRadius))) ||
      (ship.concealment != null && (!fraction(ship.concealment) || !positive(ship.jamRadius))) ||
      AMMO[ammoSlot].bounce)
    throw new Error('Invalid naval loadout for ' + id)
  return {
    ...ship, hullSlot, ammoSlot, extension,
    name: t('naval.' + id + '.name'),
    desc: t('naval.' + id + '.desc', {
      ...ship,
      capPct: Math.round(100 * (ship.damageCap ?? 1)),
      armorPct: Math.round(100 * (ship.armor ?? 0)),
      jamPct: Math.round(100 * (1 - (ship.concealment ?? 1))),
      jamRadius: (ship.jamRadius ?? 0) / NAVAL_CELL,
      interceptRadius: (ship.interceptRadius ?? 0) / NAVAL_CELL,
    }),
  }
}

export const SHIPS = checkIds(ships, 'ship').map(compileShip)
export const shipById = (id) => SHIPS[indexById(SHIPS, id)]

// Called once after seating the correct hulls, before applying campaign upgrades.
// Hull geometry, skins and pilot skills still belong to the existing boat.
export function fitFleet(g, shipIds) {
  if (!Array.isArray(shipIds) || shipIds.length !== g.boats.length)
    throw new Error('Each seat needs a ship')
  const fleet = shipIds.map(shipById)
  if (g.boats.some((b, i) => b.id !== fleet[i].hull))
    throw new Error('Ship does not match its hull')
  g.naval = g.local = true
  g.ground = { ...mapFor(g), noSupplies: true }
  g.supply = null
  for (const [i, b] of g.boats.entries()) {
    const ship = fleet[i]
    b.controller ??= i > 0 && g.cpu ? 'cpu' : 'local'
    b.ship = ship
    b.hp = b.max = ship.hp
    b.speed = ship.speed
    b.turn = ship.turn
    b.loads.fill(ship.ammoSlot)
    b.extensions.fill(ship.extension)
    if (ship.intercepts) b.intercepts = ship.intercepts
  }
  g.cpu = g.boats.some((b) => b.controller === 'cpu')
  return g
}

const protects = (ally, boat, radius) => ally.hp > 0 && ally.team === boat.team &&
  Math.hypot(ally.x - boat.x, ally.z - boat.z) <= radius

// Apply to the observer's sight radius, once per target. Overlapping fields
// use the strongest living jammer and never compound.
export function concealment(g, boat) {
  let factor = 1
  for (const ally of g.boats) {
    if (ally.ship?.concealment && protects(ally, boat, ally.ship.jamRadius))
      factor = Math.min(factor, ally.ship.concealment)
  }
  return factor
}

export const canDislodge = (shooter, victim) =>
  (!shooter?.ship || shooter.ship.role === 'main') && !victim.ship?.stabilized

const damageLimit = (shooter, victim) => shooter?.ship?.damageCap
  ? Math.floor(victim.max * shooter.ship.damageCap)
  : victim.hp

// Scale before clipping to current HP so light hits can finish a wounded ship.
export function shipDamage(shooter, victim, damage) {
  const power = shooter?.ship?.power ?? 1
  const armor = victim.ship?.armor ?? 0
  return Math.min(victim.hp, damageLimit(shooter, victim), Math.round(damage * power * (1 - armor)))
}

// Called after merging pellets and detonating paint, before releasing a ruler.
// A probe reserves charges locally. Only applying a hit spends them in the match.
export function prepareNavalHit(g, victim, hit, reservations = new Map()) {
  if (hit.naval) return
  hit.naval = true
  const shooter = g.boats[g.turn]
  if (!canDislodge(shooter, victim)) {
    hit.slip = hit.fall = ''
    delete hit.lost
  }
  if (!hit.damage && !hit.lost && !hit.fall) return
  const damage = hit.damage - (hit.extra || 0)
  const direct = hit.scaled ? damage : shipDamage(shooter, victim, damage)
  const extra = Math.round((hit.extra || 0) * (1 - (victim.ship?.armor ?? 0)))
  hit.damage = Math.min(victim.hp, direct + extra, damageLimit(shooter, victim))
  if (hit.detonated) hit.extra = Math.max(0, hit.damage - direct)
  const escort = g.boats.find((b) =>
    b !== victim && b.intercepts > (reservations.get(b.side) ?? 0) && protects(b, victim, b.ship.interceptRadius))
  if (!escort) return
  reservations.set(escort.side, (reservations.get(escort.side) ?? 0) + 1)
  Object.assign(hit, {
    interceptor: escort.side, blocked: true, damage: 0, extra: 0, detonated: false,
    slip: '', fall: '', text: t('naval.intercept'),
  })
  delete hit.lost
}

export function spendInterception(g, hit) {
  if (hit.interceptor == null) return
  const guard = g.boats[hit.interceptor]
  guard.intercepts--
  hit.events ??= []
  hit.events.push({ side: guard.side, skill: 'intercept', text: hit.text })
}
