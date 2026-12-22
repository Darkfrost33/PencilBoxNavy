import {
  AP_UNIT, RAD, orbitMove, inSupply, active, target, fireOrder, propose, bearing, plan, distance, arenaAim, clamp,
} from './game.js'
import { fireContact, observeFleet } from './recon.js'
import { mapFor, wind } from './grounds.js'

// Look down a lane at desk height, without predicting a hit or a charge.
// Taller obstacles matter most. Leave space for the eraser on both sides.
function obstruction(map, a, b) {
  let score = 0
  for (const obstacle of map.blocks) {
    const steps = 60
    for (let i = 0; i < steps; i++) {
      const t = i / steps
      if (
        Math.abs(a.x + (b.x - a.x) * t - obstacle.x) < obstacle.w / 2 + 0.42 &&
        Math.abs(a.z + (b.z - a.z) * t - obstacle.z) < obstacle.d / 2 + 0.42
      ) {
        score += obstacle.h
        break
      }
    }
  }
  return score
}
function rulerSetting(boat, range, random) {
  if (boat.perk.skill === 'spring') return boat.springEnd === -1 ? 0.72 : 0.28
  const variation = boat.launchSpeed ? 0.11 : random() * 0.22
  return clamp(0.98 - range * 0.032 + variation, 0.08, 0.94)
}
export function cpuRuler(g, random = Math.random) {
  const b = active(g), pin = fireOrder(g)
  return rulerSetting(b, Math.hypot(pin.x - b.x, pin.z - b.z), random)
}
function arcSetting(map, boat, enemy, range) {
  if (obstruction(map, boat, enemy) > 0) return 1
  return range < 9 ? -0.66 : Math.min(0.8, Math.max(-0.7, -boat.grade * 2.7)) || 0
}
// Plot a single firing solution from the team's chart, even for the second
// barrel. Never refine a blind shot using the collision engine's real victim.
function navalPlan(g, random) {
  observeFleet(g)
  const b = active(g), map = mapFor(g)
  const angleTo = (point, pose = b) => {
    const d = Math.hypot(point.x - pose.x, point.z - pose.z)
    const extensions = [...b.extensions], shims = [...b.shims]
    if (!b.detained) extensions[g.gun] = rulerSetting(b, d, random)
    shims[g.gun] = arcSetting(map, pose, point, d)
    return arenaAim({ ...pose, extensions, shims }, point, g.gun, wind(g)).angle
  }
  // With no reports, sweep the opposing half in lanes. The search uses
  // board size and turn order only, independent of hidden spawn jitter.
  const pin = fireContact(g, random, angleTo) ?? {
    x: (b.teamSlot ? -1 : 1) * map.scale * (7 + random() * 2),
    z: map.scale * (4 * ((g.round + Math.floor(b.side / 2)) % 3 - 1) + 2 * random() - 1),
    h: 1.2, y: 0,
  }
  g.recon.order = { x: pin.x, y: pin.y, z: pin.z, h: pin.h, evaded: pin.evaded }
  const error = (random() - .5) * .075 * (b.teamSlot ? g.aimError : 1)
  let move = propose(g, 'move', {})
  if (b.ship.role !== 'main' && !g.followUp) {
    const leader = g.boats.find((o) => o.hp && o.team === b.team && o.ship.role === 'main')
    // Escorts shadow the flagship. Scouts close aggressively until their
    // own sensors cover the contact, then leave room to fire and maneuver.
    const guarding = leader && (b.ship.intercepts || b.ship.concealment)
    const destination = guarding ? leader : pin
    const dx = destination.x - b.x, dz = destination.z - b.z
    const stop = guarding ? 11 : b.ship.sight * .66
    const d = Math.hypot(dx, dz)
    const step = Math.min(Math.max(0, d - stop), b.speed * 3.4)
    for (const a of [0, .65, -.65, 1.2, -1.2]) {
      const yaw = Math.atan2(dz, dx) + a
      const trial = propose(g, 'move', { dx: step * Math.cos(yaw), dz: step * Math.sin(yaw) })
      if (trial.issue || Math.abs(angleTo(pin, trial.pose) + error) > b.turn * RAD * (g.ap - trial.cost - AP_UNIT) / AP_UNIT)
        continue
      move = trial
      break
    }
  }
  return { move, angle: angleTo(pin, move.pose) + error }
}

export function cpuPlan(g, random = Math.random) {
  if (g.recon) return navalPlan(g, random)
  const draft = plan(g, random),
    b = active(g),
    t = target(g),
    map = mapFor(g)
  const s = Math.sin(b.angle),
    c = Math.cos(b.angle)
  const steps = Math.min(Math.abs(draft.move) * 2.45, g.ap / AP_UNIT / Math.hypot(1, draft.side)) * b.speed
  const motion = {
    dx: steps * (Math.sign(draft.move) * c + draft.side * s),
    dz: steps * (-Math.sign(draft.move) * s + draft.side * c),
  }
  const choose = (pose) => propose(g, 'move', pose)
  let move = choose(motion)
  if (move.issue) move = choose({})
  // Apply the same angular error to every candidate position.
  const rotation = (position) => {
    if (position.launchSpeed) {
      // The CPU turns before changing the shim and sliding the ruler. Account
      // for both settings when estimating the duration of an exposed crossing.
      const range = Math.hypot(position.x - t.x, position.z - t.z)
      const extensions = [...position.extensions], shims = [...position.shims]
      if (!position.detained) extensions[g.gun] = rulerSetting(position, range, random)
      shims[g.gun] = arcSetting(map, position, t, range)
      return arenaAim({ ...position, extensions, shims }, t, g.gun, wind(g)).angle + draft.offset
    }
    const dz = wind(g) * 0.5 * (Math.hypot(position.x - t.x, position.z - t.z) / 15) ** 2
    return bearing(position, { x: t.x, z: t.z - dz }, b.guns[g.gun]) + draft.offset
  }
  if (map.orbit) {
    const arc = orbitMove(g)
    if (arc) return { move: arc, angle: rotation(arc.pose) }
  }
  // Across a full arena, close the distance instead of repeatedly stacking
  // shields. A damaged boat still diverts to a repair pickup.
  if (g.supply && !(b.launchSpeed && distance(g) > 45 && b.shield && g.supply.kind === 'shield')) {
    // Consider the centre and the near edge of the real pickup circle.
    // A shorter path can leave enough stamina to finish turning.
    const s = g.supply,
      dx = s.x - b.x,
      dz = s.z - b.z,
      length = Math.hypot(dx, dz)
    const urgent = s.kind === 'repair' && b.hp <= b.max * 0.48
    const budget = obstruction(map, b, t) + (urgent ? 5 : 1.8)
    for (const back of [0, 0.56, 1.07]) {
      const scale = Math.max(0, 1 - back / Math.max(0.001, length))
      const pick = choose({ dx: dx * scale, dz: dz * scale })
      if (pick.issue || !inSupply(g, pick.pose) || obstruction(map, pick.pose, t) > budget) continue
      const trial = {
        ...g,
        ap: g.ap - (pick.sprint ? 0 : pick.cost),
        boats: g.boats.map((o) => (o === b ? pick.pose : o)),
      }
      const angle = rotation(pick.pose)
      if (!propose(trial, 'aim', { angle }).issue) return { move: pick, angle }
    }
  }
  if (map.blocks.length && obstruction(map, move.pose, t) > 0) {
    const rank = (a) => obstruction(map, a.pose, t) + 0.22 * a.effort
    for (const dz of [-1, 1, -2, 2, -3, 3, -4, 4]) {
      const option = choose({ dz: dz * b.speed })
      if (option.issue || rank(option) >= rank(move)) continue
      const angle = rotation(option.pose),
        trial = { ...g, ap: g.ap - option.cost, boats: g.boats.map((o) => (o === b ? option.pose : o)) }
      if (!propose(trial, 'aim', { angle }).issue) move = option
    }
  }
  return { move, angle: rotation(move.pose) }
}
export function cpuArc(g) {
  const b = active(g), pin = fireOrder(g)
  return arcSetting(mapFor(g), b, pin, Math.hypot(pin.x - b.x, pin.z - b.z))
}
