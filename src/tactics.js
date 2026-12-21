import { active, target, propose, bearing, plan, distance } from './game.js'
import { mapFor } from './grounds.js'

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
  const steps = Math.min(Math.abs(draft.move) * 2.45, g.ap / Math.hypot(1, draft.side)) * b.speed
  const motion = {
    dx: steps * (Math.sign(draft.move) * c + draft.side * s),
    dz: steps * (-Math.sign(draft.move) * s + draft.side * c),
  }
  const choose = (pose) => propose(g, 'move', pose)
  let move = choose(motion)
  if (move.issue) move = choose({})
  const error = draft.angle - bearing(b, t, b.guns[g.gun])
  const rotation = (position) => bearing(position, t, b.guns[g.gun]) + error
  if (map.blocks.length && obstruction(map, move.pose, t) > 0) {
    const rank = (a) => obstruction(map, a.pose, t) + 0.22 * a.cost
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
