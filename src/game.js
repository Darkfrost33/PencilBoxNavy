import combat from '../data/combat.json' with { type: 'json' }
import { applyImpactSkills } from './impact-skills.js'
import { advanceRecon, observeFleet, recordSalvo } from './recon.js'
import { prepareNavalHit, spendInterception } from './naval.js'
import { MAPS, arenaById, inArena, mapFor, setupGround, seatBoat, surface, wind } from './grounds.js'
import { descendingArc, gravity } from './ballistics.js'
import { AMMO, CLASS, HERO, captain, outfit, loadAt, slideAt, shieldGain } from './roster.js'
import { indexById, savedSlot } from './catalog.js'
import { editions } from './editions.js'
import { FLEET, RW, rulerGeometry, workingGuns } from './fleet.js'
import { formation, localFormation, seatNames } from './formations.js'
import { t as tr } from './i18n.js'

export { seatNames, seatColors } from './formations.js'
export { combat, FLEET, RW, workingGuns }
export const MAX_INK = 12
export const RAD = Math.PI / 180,
  AP_UNIT = 10,
  AP = AP_UNIT * 6,
  FIRST_SUPPLY_ROUND = 3,
  LIFT = -0.41
export const clamp = (x, l, h) => Math.max(l, Math.min(h, x))
// Boat stats measure one 10-point segment in millimetres and degrees.
export const mobility = (b) => ({ move: Math.round(b.speed * 50) + ' mm', turn: Math.round(b.turn) + '°' })
export const active = (g) => g.boats[g.turn]
// The current online lobby offers at most four seats. Simulation formats live in formations.json.
export const sides = seatNames.slice(0, 4)
const otherBoats = (g) => g.boats.filter((b) => b.hp > 0 && b.side !== g.turn)
const enemy = (g, b) => b.team !== active(g).team
export const rivals = (g) => otherBoats(g).filter((b) => enemy(g, b))
export const target = (g) => (g.boats.length === 2 ? g.boats[1 - g.turn] : g.boats[g.foe])
export const isLocalPlayer = (g, boat = active(g)) =>
  g.local ? boat.controller === 'local' : !g.cpu || boat.side === 0
export const isCPU = (g) => !isLocalPlayer(g)
const liveTeams = (g) => new Set(g.boats.filter((b) => b.hp > 0).map((b) => b.team))
export function winningTeam(g) {
  const teams = liveTeams(g)
  if (teams.size === 1) return teams.values().next().value
}
// In solo free-for-all the match ends on player elimination even if multiple
// CPU rivals survive. A team in solo play keeps fighting for its fallen player.
export function ended(g) {
  const teams = liveTeams(g)
  return teams.size <= 1 || (!g.local && g.cpu && !teams.has(g.boats[0].team))
}
// This is the CPU's intended opponent, never a lock on the projectile.
function pickRival(g) {
  const b = active(g)
  const rank = (t) =>
    Math.hypot(t.x - b.x, t.z - b.z) +
    4.2 * Math.abs(bearing(b, t, b.guns[g.gun])) +
    (3 * t.hp) / t.max +
    (t.side === g.lastHit ? 5 : 0)
  g.foe = rivals(g).sort((a, c) => rank(a) - rank(c))[0]?.side
}
// Content files use stable IDs. Keep numeric slots at the existing UI and wire boundaries.
export function resolveSeat({ pilot, hull, ammo, team }) {
  return {
    pilot: pilot === captain.id ? HERO : indexById(CLASS, pilot),
    hull: indexById(FLEET, hull),
    ammo: indexById(AMMO, ammo),
    ...(team === undefined ? {} : { team }),
  }
}

export function createMatchFromSpec({ seats, cpu = true, map = MAPS[0].id, arena }) {
  return createMatchFromSeats({ seats: seats.map(resolveSeat), cpu, map: indexById(MAPS, map), arena })
}

export function createMatch(types = [0, 1], cpu = true, pilots = [0, 1], ammo = [0, 0], map = 0) {
  const seats = types.map((hull, i) => ({ hull, pilot: pilots[i], ammo: ammo[i] }))
  return createMatchFromSeats({ seats, cpu, map })
}

export function createMatchFromSeats({ seats, cpu = true, map = 0, arena }) {
  const event = arena == null ? null : arenaById(arena)
  const teams = seats.some((s) => s.team !== undefined) ? seats.map((s) => s.team) : undefined
  const stations = formation(seats.length, teams, event?.ground)
  return initializeMatch({ seats, stations, cpu, map, event })
}

export function createLocalMatch({ seats, map = MAPS[0].id, arena }) {
  const event = arena == null ? null : arenaById(arena)
  const slot = indexById(MAPS, map)
  if (event && slot !== event.base) throw new Error('Local arena does not match its base map')
  const { stations, scale } = localFormation(seats, event?.ground)
  const resolved = seats.map((seat, i) => {
    if (!['local', 'cpu'].includes(seat.controller)) throw new Error('Invalid local controller')
    if (seat.pilot === captain.id) throw new Error('The captain is only playable in a campaign')
    stations[i].controller = seat.controller
    if (seat.skin != null) stations[i].skin = savedSlot(editions, seat.skin)
    return resolveSeat(seat)
  })
  const cpu = seats.some((s) => s.controller === 'cpu')
  return initializeMatch({ seats: resolved, stations, cpu, map: slot, event, local: true, scale })
}

function initializeMatch({ seats, stations, cpu, map, event, local, scale }) {
  const boats = seats.map(({ hull, pilot, ammo }, i) => ({
    ...outfit(FLEET[hull], i, pilot, ammo),
    ...stations[i],
  }))
  const state = { boats, map, shieldTime: 0, turn: 0, cpu, round: 1, ap: AP, gun: 0, phase: 'aim' }
  if (event) {
    state.map = event.base
    state.ground = { ...event.ground }
    for (const boat of boats) boat.speed *= state.ground.mobility
  }
  if (local) {
    state.local = true
    if (scale > (mapFor(state).scale ?? 1)) state.ground = { ...mapFor(state), scale }
  }
  setupGround(state)
  if (local) {
    for (const boat of boats) {
      const issue = legal(boat, boats.filter((b) => b !== boat), mapFor(state), state.props)
      if (issue) throw new Error('Invalid local spawn for seat ' + boat.side + ': ' + issue)
    }
  }
  return prepareTurn(state)
}
export function orbitMove(g) {
  const b = active(g),
    t = target(g),
    a = Math.atan2(b.z - t.z, b.x - t.x),
    r = distance(g)
  for (const dir of b.z < t.z ? [1, -1] : [-1, 1]) {
    const delta = dir * Math.min(0.56, (b.speed * 4.85) / r)
    const arc = (k) =>
      propose(g, 'move', {
        dx: t.x + r * Math.cos(a + delta * k) - b.x,
        dz: t.z + r * Math.sin(a + delta * k) - b.z,
      })
    if ([0.25, 0.5, 0.75, 1].some((k) => arc(k).issue)) continue
    return { ...arc(1), orbit: { x: t.x, z: t.z, r, a, delta } }
  }
}
export function prepareTurn(g) {
  const b = active(g)
  pickRival(g)
  g.start = { x: b.x, z: b.z, angle: b.angle }
  g.supply = null
  b.sprinted = false
  if (b.ship?.role === 'main') b.maneuver = null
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
export function inSupply(g, pose = active(g)) {
  if (!g.supply || (g.supply.kind === 'shield' && !shieldGain(pose))) return false
  return Math.hypot(g.supply.x - pose.x, g.supply.z - pose.z) <= 1.18
}
export const repairAmount = (b) => Math.min(b.max - b.hp, combat.tapeHeal)
export function commitPosition(g) {
  if (g.recon) observeFleet(g)
  if (g.followUp) return ''
  const b = active(g)
  b.evaded = Math.hypot(b.x - g.start.x, b.z - g.start.z) >= 2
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
// The first bounce is its own scored event. Offline simulations can settle
// both contacts at the end. A live match settles the first at its own frame.
export function applyBounce(g, hit) {
  if (!hit?.damage || hit.applied || (hit.victim != null && !enemy(g, g.boats[hit.victim]))) return
  hit.applied = true
  g.lastHit = hit.victim
  applyContact(g, hit, false)
}
export function applyImpact(g, result) {
  if (g.recon) recordSalvo(g, result)
  applyBounce(g, result.opening)
  // A spread can shatter a plate and hit a hull in the same volley.
  for (const side of new Set(result.breaks?.map((o) => o.victim))) {
    const boat = g.boats[side]
    if (!enemy(g, boat)) continue
    const broken = result.breaks.filter((o) => o.victim === side)
    let lead = 0
    while (broken.some((o) => o.index === lead)) lead++
    boat.offset = ((boat.offset || 0) + lead / boat.shield) % 1
    boat.shield -= broken.length
  }
  applyContact(g, result, true)
  for (const extra of result.others || []) applyContact(g, extra, false)
}
// Keep paint in the struck part's coordinates so turning and sliding never move the hit.
function inkSpot(t, contact, ammo) {
  const p = deckLocal(t, contact.hit)
  const gun = contact.part === 'ruler' ? contact.index : null
  if (gun != null) {
    const arm = lever(t, gun)
    const y = p.y - arm.pivotY
    const z = p.z - arm.lip
    p.x -= t.guns[gun]
    p.y = y * Math.cos(arm.tilt) + z * Math.sin(arm.tilt)
    p.z = z * Math.cos(arm.tilt) - y * Math.sin(arm.tilt) - arm.center
  } else if (contact.part === 'desk') {
    // Splash damage has a desk contact only. Anchor the spray to the nearest edge.
    const side = lidSide(t)
    const x = clamp(p.x * side, -t.w / 2, t.w / 2 + lidDepth(t))
    p.x = x * side
    p.z = clamp(p.z, -t.d / 2, t.d / 2)
    p.y = x > t.w / 2 ? t.h + (x - t.w / 2) * Math.tan(t.lid * RAD) : t.h * 0.4
  }
  return {
    ...p,
    gun,
    radius: Math.sqrt((t.w * t.d * ammo.inkArea) / Math.PI),
    color: ammo.colors?.[contact.pellet] ?? 0xf52583,
  }
}
function applyContact(g, result, primary) {
  const t = g.boats[result.victim] || target(g)
  if (!enemy(g, t)) return
  if (g.naval) {
    prepareNavalHit(g, t, result)
    spendInterception(g, result)
  }
  if (primary) {
    g.foe = t.side
    if (result.damage || result.lost) g.lastHit = t.side
  }
  if (result.lost) t.disabled.push(result.index)
  t.hp = Math.max(0, t.hp - result.damage)
  const b = active(g)
  const ammo = loadAt(b, g.gun)
  applyImpactSkills({ shooter: b, victim: t, hit: result, primary, gun: g.gun, ammo })
  if (!t.hp) {
    t.painted = false
    t.ink = []
    t.stuck = false
    return
  }
  if (result.detonated) t.ink = []
  // A detonating volley consumes the old charge but still leaves its own cosmetic dots.
  const charging = result.inked
  if (result.damage && (ammo.spread || charging)) {
    const spots = (result.pellets || [result])
      .filter((c) => c.hit && (charging || ['hull', 'ruler'].includes(c.part)))
      .map((c) => inkSpot(t, c, ammo))
    if (spots.length) t.ink = [...(t.ink || []), ...spots].slice(-MAX_INK)
  }
}
export function finishShot(g) {
  if (ended(g)) {
    g.phase = 'over'
    return
  }
  const next = workingGuns(active(g)).find((j) => j > g.gun)
  g.followUp = next !== undefined
  if (g.followUp) {
    g.gun = next
    pickRival(g)
  } else {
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
export function point(b, x, z) {
  const s = Math.sin(b.angle),
    c = Math.cos(b.angle)
  return { x: b.x + s * x - c * z, z: b.z + c * x + s * z }
}
export function local(b, p) {
  const s = Math.sin(b.angle),
    c = Math.cos(b.angle)
  return { x: (p.x - b.x) * s + (p.z - b.z) * c, z: -(p.x - b.x) * c + (p.z - b.z) * s }
}
// Forward/inverse transforms match Three and Cannon's YXZ orientation.
export function deckPoint(b, x, y, z) {
  const r = b.bank || 0,
    a = b.grade || 0
  const u = x * Math.sin(r) + y * Math.cos(r)
  return {
    ...point(b, x * Math.cos(r) - y * Math.sin(r), z * Math.cos(a) + u * Math.sin(a)),
    y: (b.y || 0) + u * Math.cos(a) - z * Math.sin(a),
  }
}
export function deckLocal(b, p) {
  const { x, z } = local(b, p),
    y = p.y - (b.y || 0),
    r = b.bank || 0,
    a = b.grade || 0
  const u = y * Math.cos(a) + z * Math.sin(a)
  return {
    x: x * Math.cos(r) + u * Math.sin(r),
    y: u * Math.cos(r) - x * Math.sin(r),
    z: z * Math.cos(a) - y * Math.sin(a),
  }
}
// Local -Z follows the long axis. Each fixed-length ruler slides across the short edge.
export function lever(b, j = 0) {
  // Positive travel raises the short-edge pivot, negative travel
  // inserts a wedge below the loaded end. One slider for each ruler.
  const shim = b.shims?.[j] || 0
  const { length, outside, inside, pad, rise } = rulerGeometry(b, slideAt(b, j), shim)
  const wedge = Math.max(-shim, 0) * Math.min(0.48, b.h - 0.28)
  const tilt = Math.asin((rise + pad - wedge) / inside)
  const change = tilt - Math.asin(rise / inside)
  const elevation = clamp(1.52 * change, -0.29, 0.44)
  return {
    length,
    pad,
    wedge,
    elevation,
    pivotY: b.h + 0.099 + pad,
    outside,
    inside,
    tilt,
    lip: -b.d / 2 + 0.066,
    center: (inside - outside) / 2,
    seat: inside - 0.59,
    lift: -Math.min(-LIFT + elevation * 0.58, Math.asin(Math.min(1, (b.h + pad - 0.035) / outside))),
  }
}
function maneuverIssue(boat, mode, cost) {
  if (!cost || boat.ship?.role !== 'main' || mode === 'ruler' || !boat.maneuver || boat.maneuver === mode)
    return ''
  return mode === 'move' ? tr('naval.moveLock') : tr('naval.turnLock')
}
// An entire sweep of the ruler costs ten action points. No gesture changes
// the real boat until the player releases a legal preview.
export function propose(g, mode, { dx = 0, dz = 0, angle = 0, gun = g.gun, value = 0 } = {}) {
  const b = active(g),
    from = snapshot(g)
  const pose = { ...b, extensions: [...b.extensions] }
  let cost = 0,
    issue = ''
  if (g.phase !== 'aim') issue = tr('move.wait')
  if (mode === 'ruler') {
    if (b.detained) issue = tr('move.detained')
    else if (b.disabled.includes(gun)) issue = tr('move.disabled')
    else if (!Number.isInteger(gun) || gun < g.gun || gun >= b.guns.length) issue = tr('move.fired')
    else {
      pose.extensions[gun] = clamp(value, 0, 1)
      cost = Math.abs(pose.extensions[gun] - b.extensions[gun])
    }
  } else {
    if (g.followUp) issue = tr('move.follow')
    if (mode === 'aim') {
      pose.angle += angle
      cost = Math.abs(angle) / (b.turn * RAD)
    } else {
      pose.x += dx
      pose.z += dz
      cost = Math.hypot(dx, dz) / b.speed
    }
  }
  // Price each gesture once. Round up so tiny drags cannot be chained for free.
  const effort = cost
  cost = Math.max(0, Math.ceil(effort * AP_UNIT - 1e-7))
  if (!issue) issue = maneuverIssue(b, mode, cost)
  if (!issue && cost > g.ap) issue = tr('move.stamina')
  if (!issue) {
    // Friendly fire is off, but allies still occupy space on the desk.
    const others = otherBoats(g)
    if (mode === 'ruler') issue = legal(pose, others, mapFor(g), g.props)
    else {
      // Sample the path too, so a quick drag cannot jump through the other boat.
      const steps = Math.max(1, Math.ceil(effort * 20))
      const probe = { ...b }
      for (let i = 1; i <= steps && !issue; i++) {
        for (const key of ['x', 'z', 'angle']) probe[key] = b[key] + ((pose[key] - b[key]) * i) / steps
        issue = legal(seatBoat(probe, mapFor(g)), others, mapFor(g), g.props)
      }
    }
  }
  seatBoat(pose, mapFor(g))
  if (!issue && cost && mode !== 'ruler' && b.ship?.role === 'main') pose.maneuver = mode
  const sprint = mode === 'move' && b.perk.skill === 'sprint' && !b.sprinted && Math.hypot(dx, dz) >= combat.sprintDistance
  return { mode, sprint, gun, side: g.turn, pose, cost, effort, issue, from }
}
export function accept(g, action) {
  if (action.issue || g.phase !== 'aim' || action.side !== g.turn || action.cost > g.ap) return false
  const b = active(g)
  if (maneuverIssue(b, action.mode, action.cost)) return false
  if (action.cost && action.mode !== 'ruler' && b.ship?.role === 'main') b.maneuver = action.mode
  const { x, z, angle, extensions } = action.pose
  Object.assign(active(g), { x, z, angle, extensions: [...extensions] })
  // Only committing the first exit clears the pier for movement, shots and supplies.
  const map = g.ground
  if (action.mode === 'move' && g.turn === 0 && map?.exit != null && !map.departed && z <= map.exit) {
    g.ground = { ...map, departed: true, blocks: map.blocks.filter((o) => o.kind !== 'dock') }
  }
  seatBoat(active(g), mapFor(g))
  if (action.sprint) active(g).sprinted = true
  else g.ap = Math.max(0, g.ap - action.cost)
  return true
}
export function setSlide(g, value) {
  return accept(g, propose(g, 'ruler', { value }))
}
export function pivot(b, j) {
  return deckPoint(b, b.guns[j], lever(b, j).pivotY, lever(b).lip)
}
// Both rendering and physics rotate about the rolled lip, not the ruler's centre.
export function leverPoint(b, j, offset, height, pitch) {
  const z = lever(b).lip + offset * Math.cos(pitch) + height * Math.sin(pitch)
  return deckPoint(b, b.guns[j], lever(b, j).pivotY - offset * Math.sin(pitch) + height * Math.cos(pitch), z)
}
export const loadHeight = (b, j) => 0.05 + loadAt(b, j).size[1] * 0.5
export function muzzle(b, j) {
  const arm = lever(b, j)
  return leverPoint(b, j, arm.seat, loadHeight(b, j), arm.lift)
}
export function lidDepth(b) {
  return b.lid === null ? 0 : b.w * Math.cos(b.lid * RAD)
}
export const lidSide = (b) => ((b.teamSlot ?? b.side) ? 1 : -1)
export function silhouette(b) {
  const l = lidDepth(b)
  return { ...point(b, l * lidSide(b) * 0.5, 0), angle: b.angle, w: b.w + l, d: b.d }
}
function rectangles(b) {
  return [
    silhouette(b),
    ...workingGuns(b).map((j) => {
      const r = lever(b, j)
      return {
        ...leverPoint(b, j, r.center, 0, r.tilt),
        angle: b.angle,
        w: RW,
        d: r.length * Math.cos(r.tilt),
      }
    }),
  ]
}
function intersect(a, b) {
  for (const r of [a, b]) {
    const other = r === a ? b : a,
      rel = local(r, other)
    const s = Math.abs(Math.sin(other.angle - r.angle)),
      c = Math.abs(Math.cos(other.angle - r.angle))
    if (
      Math.abs(rel.x) > (r.w + other.w * c + other.d * s) * 0.5 + 0.06 ||
      Math.abs(rel.z) > (r.d + other.d * c + other.w * s) * 0.5 + 0.06
    )
      return false
  }
  return true
}
export function legal(b, other, ground = { blocks: [] }, props = ground.props || []) {
  const scale = ground.scale || 1
  const rects = rectangles(b)
  for (const r of rects)
    for (const x of [-0.5, 0.5])
      for (const z of [-0.5, 0.5]) {
        const p = point(r, r.w * x, r.d * z)
        if (ground.arena) {
          if (!inArena(scale, p)) return tr('move.seaEdge')
        } else if (Math.abs(p.x) > 14.5 * scale || Math.abs(p.z) > 9.55 * scale) return tr('move.edge')
      }
  if (ground.gap) {
    for (const r of rects) {
      const near = Math.abs(r.x) - (Math.abs(Math.cos(r.angle)) * r.d + Math.abs(Math.sin(r.angle)) * r.w) / 2
      if (near >= ground.gap / 2) continue
      if (!ground.bridge) return tr('move.gap')
      const edge = Math.abs(r.z) + (Math.abs(Math.sin(r.angle)) * r.d + Math.abs(Math.cos(r.angle)) * r.w) / 2
      if (edge > ground.bridge.half) return tr('move.bridge')
    }
  }
  for (const block of ground.blocks) {
    if (block.kind === 'beam' && (b.y || 0) + b.h + 1.65 < block.base) continue
    if (rects.some((r) => intersect(r, { ...block, angle: Math.PI / 2 }))) {
      if (ground.arena) return tr('move.reef')
      return ['board', 'fan', 'tower', 'books', 'dock'].includes(block.kind)
        ? tr('move.' + block.kind)
        : tr('move.goal')
    }
  }
  // Only the tray occupies the table. Lids and extended rulers can pass
  // above loose pieces. A fired obstacle stops blocking the next move.
  for (const prop of props)
    if (!prop.spent && intersect(b, { ...prop, angle: Math.PI / 2 }))
      return prop.fixed ? tr('move.whirlpool') : tr('move.prop')
  for (const boat of Array.isArray(other) ? other : [other]) {
    const occupied = rectangles(boat)
    if (rects.some((r) => occupied.some((o) => intersect(r, o)))) return tr('move.boat')
  }
  return ''
}
export function snapshot(g) {
  const { x, z, angle, extensions } = active(g)
  const state = {
    x,
    z,
    y: active(g).y,
    angle,
    extensions: [...extensions],
    sprinted: active(g).sprinted,
    ap: g.ap,
  }
  if (g.ground?.exit != null) state.ground = g.ground
  if (active(g).ship?.role === 'main') state.maneuver = active(g).maneuver ?? null
  return state
}
export function restore(g, s) {
  if (s.ground) g.ground = s.ground
  Object.assign(active(g), { x: s.x, z: s.z, angle: s.angle, extensions: [...s.extensions] })
  seatBoat(active(g), mapFor(g))
  active(g).sprinted = s.sprinted
  if (active(g).ship?.role === 'main') active(g).maneuver = s.maneuver ?? null
  g.ap = s.ap
}
export function bearing(from, dest, offset) {
  const dx = dest.x - from.x,
    dz = dest.z - from.z
  const heading = Math.atan2(-dz, dx) + Math.asin(clamp(offset / Math.max(0.001, Math.hypot(dx, dz)), -1, 1))
  return Math.atan2(Math.sin(heading - from.angle), Math.cos(heading - from.angle))
}
export function gauge(time, b) {
  const rise = 1.52
  const memory = b?.perk?.skill === 'memory' && Number.isFinite(b.lastPower)
  const pause = memory ? combat.memoryPause : 0
  const phase = rise + pause - Math.abs((time % (2 * (rise + pause))) - (rise + pause))
  if (!memory) return phase / rise
  const stop = b.lastPower * rise
  return (phase < stop ? phase : Math.max(stop, phase - pause)) / rise
}
export function velocity(power, b, j = 0) {
  const factor = b ? (1.2 - 0.4 * slideAt(b, j)) * loadAt(b, j).speed * (b.launchSpeed ?? 1) : 1
  // Rotate the launch vector by the actual change of slope, preserving
  // kinetic energy. Raising the support also changes the release position.
  const flat = (2.6 + 18.7 * power) * factor,
    up = (1.05 + 10.75 * power) * factor
  const a = b ? lever(b, j).elevation + (b.grade || 0) : 0
  return { flat: flat * Math.cos(a) - up * Math.sin(a), up: up * Math.cos(a) + flat * Math.sin(a) }
}
export function distance(g) {
  const a = active(g),
    b = target(g)
  return Math.hypot(a.x - b.x, a.z - b.z)
}
export function rangeClass(d) {
  return d < 10 ? 'near' : d < 15 ? 'mid' : 'far'
}
// Charge rewards timing, but cannot give a point-blank shot a long-range bonus.
export function multiplier(d, p) {
  const range = clamp((d - 6) / 13, 0, 1)
  return 0.74 + 0.4 * range + (0.12 + 0.26 * range) * clamp(p, 0, 1)
}
export function aimError(g) {
  const skill = g.naval && active(g).teamSlot === 0 ? 1 : g.aimError ?? 1
  if (g.recon) return skill * (g.recon.order?.evaded ? 1.4 : 1)
  const correction = g.followUp ? active(g).boss?.aimError ?? 1 : 1
  return skill * correction * (target(g).evaded ? 1.4 : 1)
}
// Hold the current ruler and elevation fixed. Solve for charge and bearing
// together, including lateral muzzle offset on the two independent launchers.
export function arenaAim(b, t, gun, crosswind, bias = 0) {
  const m = muzzle(b, gun)
  const forward = (m.x - b.x) * Math.cos(b.angle) - (m.z - b.z) * Math.sin(b.angle)
  const side = (m.x - b.x) * Math.sin(b.angle) + (m.z - b.z) * Math.cos(b.angle)
  const height = t.y + t.h + loadAt(b, gun).size[1] / 2 - m.y
  let low = 0, high = 1
  let z = t.z
  for (let i = 0; i < 13; i++) {
    const power = (low + high) / 2
    const { range, drift } = descendingArc(velocity(power, b, gun), height)
    z = t.z - crosswind * drift
    const reach = Math.sqrt(Math.max(0, (t.x - b.x) ** 2 + (z - b.z) ** 2 - side ** 2))
    if (range + forward < reach + bias) low = power
    else high = power
  }
  return { power: high, angle: bearing(b, { x: t.x, z }, side) }
}
export function plan(g, random = Math.random) {
  const b = active(g),
    t = target(g),
    range = distance(g)
  const error = aimError(g)
  const aim = b.launchSpeed ? arenaAim(b, t, g.gun, wind(g)).angle : bearing(b, t, b.guns[g.gun])
  // Limit CPU error in desk units as ranges grow. The projectile itself never
  // receives an aim correction or random offset.
  const offset = (random() - 0.5) * 0.245 * error * (b.launchSpeed ? Math.min(1, 30 / range) : 1)
  return {
    angle: aim + offset,
    offset,
    move: range > 21 ? 0.85 : range < 9 ? -0.72 : (random() - 0.43) * 0.83,
    side: (random() - 0.5) * 0.96,
  }
}
// A caller that has not issued a reconnaissance order may only range the
// opposite starting zone, never the engine's collision target.
export function fireOrder(g) {
  if (!g.recon) return target(g)
  return g.recon.order ?? { x: -active(g).x, z: 0, y: 0, h: 1.2 }
}
export function estimate(g, random = Math.random) {
  const b = active(g),
    t = fireOrder(g),
    d = Math.hypot(t.x - b.x, t.z - b.z)
  if (b.launchSpeed) {
    const bias = (random() - 0.5) * Math.min(7, 0.095 * d + 3.65) * aimError(g)
    return arenaAim(b, t, g.gun, wind(g), bias).power
  }
  const m = muzzle(b, g.gun)
  const range = Math.hypot(t.x - m.x, t.z - m.z) + (random() - 0.5) * (0.095 * d + 3.65) * aimError(g)
  for (let i = 0; i < 100; i++) {
    const v = velocity(i / 100, b, g.gun)
    const time = (v.up + Math.sqrt(Math.max(0, v.up * v.up + 2 * gravity * (m.y - t.h - t.y)))) / gravity
    if (v.flat * time * 0.934 >= range) return i / 100
  }
  return 1
}
