import {
  AP_UNIT, RAD, orbitMove, inSupply, active, rivals, fireOrder, propose, bearing, plan, arenaAim, clamp,
} from './game.js'
import { fireContact, isHomeTeam, observeFleet } from './recon.js'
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
// Lock the team's estimate before planning a move, including follow-up shots.
// A desktop match keeps its own ballistics and supply strategy under fog.
function chartOrder(g, random, angleTo) {
  observeFleet(g)
  const b = active(g), { scale } = g.recon.field
  // With no reports, sweep the opposing half in lanes. The search uses
  // public board and seat information, independent of hidden spawn jitter.
  const forward = g.naval ? isHomeTeam(g, b) : b.x <= 0
  const lane = g.naval ? Math.floor(b.side / g.recon.charts.length) : b.side
  const pin = fireContact(g, random, angleTo) ?? {
    x: (forward ? 1 : -1) * scale * (7 + random() * 2),
    z: scale * (4 * ((g.round + lane) % 3 - 1) + 2 * random() - 1),
    h: 1.2, y: 0,
  }
  g.recon.order = { x: pin.x, y: pin.y, z: pin.z, h: pin.h, evaded: pin.evaded }
}

function navalPlan(g, random, heading) {
  const b = active(g), pin = fireOrder(g)
  const error = (random() - .5) * .075 * (isHomeTeam(g, b) ? 1 : g.aimError ?? 1)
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
      if (trial.issue || Math.abs(heading(trial.pose, pin) + error) > b.turn * RAD * (g.ap - trial.cost - AP_UNIT) / AP_UNIT)
        continue
      move = trial
      break
    }
  }
  return { move, angle: heading(move.pose, pin) + error }
}

export function cpuPlan(g, random = Math.random) {
  const b = active(g), map = mapFor(g)
  const choose = (pose) => propose(g, 'move', pose)
  const heading = (position, foe) => {
    const range = Math.hypot(position.x - foe.x, position.z - foe.z)
    if (position.launchSpeed) {
      // The CPU turns before changing the shim and sliding the ruler. Account
      // for both settings when estimating the duration of an exposed crossing.
      const extensions = [...position.extensions], shims = [...position.shims]
      const old = extensions[g.gun], span = g.ap / AP_UNIT
      if (!position.detained) {
        const setting = rulerSetting(position, range, random)
        extensions[g.gun] = g.naval ? setting : clamp(setting, old - span, old + span)
      }
      shims[g.gun] = arcSetting(map, position, foe, range)
      return arenaAim({ ...position, extensions, shims }, foe, g.gun, wind(g)).angle
    }
    const dz = wind(g) * 0.5 * (range / 15) ** 2
    return bearing(position, { x: foe.x, z: foe.z - dz }, b.guns[g.gun])
  }
  if (g.recon) {
    chartOrder(g, random, point => heading(b, point))
    if (g.naval) return navalPlan(g, random, heading)
    if (g.followUp) return { move: choose({}), angle: 0 }
  }
  const draft = plan(g, random), t = fireOrder(g)
  if (g.followUp) {
    // The hull is locked. Keep the chosen rival if its tray is near the
    // firing line. Otherwise range a plausible target along this barrel.
    let best = Infinity
    for (const foe of rivals(g)) {
      const miss = Math.abs(heading(b, foe)) * Math.hypot(foe.x - b.x, foe.z - b.z)
      if (miss > Math.hypot(foe.w, foe.d) / 2 + 0.42) continue
      const score = miss + obstruction(map, b, foe)
      if (foe === t || score < best) {
        g.foe = foe.side
        best = score
        if (foe === t) break
      }
    }
    return { move: choose({}), angle: 0 }
  }
  // Keep a single aim error for every candidate. Check both AP and the
  // actual turning sweep, including any allied hulls beside the new pose.
  const rotation = (pose) => heading(pose, t) + draft.offset
  const solution = (move) => {
    if (move.issue) return
    const angle = rotation(move.pose)
    const trial = {
      ...g,
      ap: g.ap - (move.sprint ? 0 : move.cost),
      boats: g.boats.map((o) => o === b ? move.pose : o),
    }
    if (!propose(trial, 'aim', { angle }).issue) return { move, angle }
  }
  if (map.orbit) {
    const arc = orbitMove(g)
    if (arc) return { move: arc, angle: rotation(arc.pose) }
  }
  // Across a full arena, close the distance instead of repeatedly stacking
  // shields. A damaged boat still diverts to a repair pickup.
  if (g.supply && !(b.launchSpeed && Math.hypot(t.x - b.x, t.z - b.z) > 45 && b.shield && g.supply.kind === 'shield')) {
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
      const pickup = solution(pick)
      if (pickup) return pickup
    }
  }
  const s = Math.sin(b.angle), c = Math.cos(b.angle)
  const steps = Math.min(Math.abs(draft.move) * 2.45, g.ap / AP_UNIT / Math.hypot(1, draft.side)) * b.speed
  const dx = steps * (Math.sign(draft.move) * c + draft.side * s)
  const dz = steps * (-Math.sign(draft.move) * s + draft.side * c)
  let best = solution(choose({ dx, dz })) ?? solution(choose({ dx: dx / 2, dz: dz / 2 })) ?? solution(choose({}))
  if (!best) {
    // In a tight formation, a one-segment sidestep can free the bow.
    for (const offset of [{ dz: b.speed }, { dz: -b.speed }, { dx: b.speed }, { dx: -b.speed }]) {
      best = solution(choose(offset))
      if (best) break
    }
    if (!best) {
      const limit = b.turn * RAD * g.ap / AP_UNIT
      let angle = clamp(rotation(b), -limit, limit)
      while (Math.abs(angle) > RAD && propose(g, 'aim', { angle }).issue) angle /= 2
      return { move: choose({}), angle: Math.abs(angle) > RAD ? angle : 0 }
    }
  }
  if (map.blocks.length && obstruction(map, best.move.pose, t) > 0) {
    const rank = (a) => obstruction(map, a.pose, t) + 0.22 * a.effort
    for (const dz of [-1, 1, -2, 2, -3, 3, -4, 4]) {
      const option = choose({ dz: dz * b.speed })
      if (!option.issue && rank(option) < rank(best.move)) best = solution(option) ?? best
    }
  }
  return best
}
export function cpuArc(g) {
  const b = active(g), pin = fireOrder(g)
  return arcSetting(mapFor(g), b, pin, Math.hypot(pin.x - b.x, pin.z - b.z))
}
