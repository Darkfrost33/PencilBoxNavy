import { AP_UNIT, active, target, propose, bearing, plan, distance } from './game.js'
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
export function cpuPlan(g, random = Math.random) {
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
  const error = draft.angle - bearing(b, t, b.guns[g.gun])
  // Estimate drift using distance alone. The CPU has no access to flight probes.
  const level = g.stage ?? 6
  const rotation = (position) => {
    const dz = wind(g) * 0.5 * (Math.hypot(position.x - t.x, position.z - t.z) / 15) ** 2
    return bearing(position, { x: t.x, z: t.z - dz }, b.guns[g.gun]) + error
  }
  if (map.orbit) {
    const a = Math.atan2(b.z - t.z, b.x - t.x),
      r = distance(g)
    // Walk an arc in small legal chords, keeping enough AP to face the player.
    for (const dir of [b.z < t.z ? 1 : -1, b.z < t.z ? -1 : 1]) {
      const delta = dir * Math.min(0.56, (b.speed * 4.85) / r)
      const orbit = { x: t.x, z: t.z, r, a, delta }
      const step = (i) =>
        choose({ dx: t.x + r * Math.cos(a + delta * i) - b.x, dz: t.z + r * Math.sin(a + delta * i) - b.z })
      const end = step(1)
      if ([0.25, 0.5, 0.75, 1].some((i) => step(i).issue)) continue
      end.orbit = orbit
      return { move: end, angle: rotation(end.pose) }
    }
  }
  if (level >= 2 && g.supply && random() < Math.min(0.9, 0.18 + level * 0.068)) {
    const pick = choose({ dx: g.supply.x - b.x, dz: g.supply.z - b.z })
    const trial = { ...g, ap: g.ap - pick.cost, boats: g.boats.map((o) => (o === b ? pick.pose : o)) }
    if (
      !pick.issue &&
      !propose(trial, 'aim', { angle: rotation(pick.pose) }).issue &&
      obstruction(map, pick.pose, t) <= obstruction(map, b, t)
    )
      move = pick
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
  const obstacle = obstruction(mapFor(g), active(g), target(g))
  if (obstacle > 0) return 1
  const slope = active(g).grade
  return distance(g) < 9 ? -0.66 : Math.min(0.8, Math.max(-0.7, -slope * 2.7)) || 0
}
