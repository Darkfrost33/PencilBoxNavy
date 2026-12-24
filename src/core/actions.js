import { active, otherBoats, clamp, combat, AP_UNIT, RAD } from './state.js'
import { local, point, lever, leverPoint, silhouette } from './geometry.js'
import { RW, workingGuns } from '../fleet.js'
import { deskBounds, inArena, mapFor, seatBoat } from '../grounds.js'
import { t as tr } from '../i18n.js'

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
  const { halfWidth, halfDepth } = deskBounds(scale)
  const rects = rectangles(b)
  for (const r of rects)
    for (const x of [-0.5, 0.5])
      for (const z of [-0.5, 0.5]) {
        const p = point(r, r.w * x, r.d * z)
        if (ground.arena) {
          if (!inArena(scale, p)) return tr('move.seaEdge')
        } else if (Math.abs(p.x) > halfWidth || Math.abs(p.z) > halfDepth) return tr('move.edge')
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
