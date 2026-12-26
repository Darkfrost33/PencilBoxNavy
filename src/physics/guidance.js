import { clamp } from '../core/state.js'
import { deckPoint } from '../core/geometry.js'

// Inspect the individual contacts: a second hop or a side pellet can be the
// only direct hit. Desk splash and shield interception alone are still misses.
export function onTarget(probe) {
  const direct = hit => hit?.part === 'ruler' || hit?.part === 'hull' || (hit?.part === 'relay' && hit.damage > 0)
  return direct(probe.rabbit?.first) || probe.contacts.some(direct)
}

export function guideShot(flight, side) {
  const { ball, world, step } = flight
  const boat = flight.opponents.find(b => b.side === side) ?? flight.target
  const start = ball.initPosition
  const velocity = ball.velocity.clone()
  // Approach the back rim rather than turning misses into high-torque ruler hits.
  const end = deckPoint(boat, 0, boat.h / 2, boat.d / 2)
  const range = Math.hypot(end.x - start.x, end.z - start.z)
  const time = clamp(0.46 + range / 23, 0.7, 2)
  const lift = 2 + 2 * time
  flight.track = { time, range, speed: range / time }

  // Only the centre pellet is guided. Give its target's tray a separate
  // collision bit so the arc clears scenery and shields without breaking them.
  const tray = 8, normalMask = ball.collisionFilterMask
  for (const body of world.bodies)
    if (body.boat === boat && body.part === 'hull') body.collisionFilterGroup |= tray
  ball.collisionFilterMask = tray
  world.addEventListener('preStep', function steer() {
    if (ball.done || flight.rabbit) {
      world.removeEventListener('preStep', steer)
      if (ball.collisionFilterMask === tray) ball.collisionFilterMask = normalMask
      return
    }
    // Cannon calls preStep after contact resolution and before integration.
    // Preserve the launch heading, then bend continuously toward the hull.
    // The real contact still determines damage, paint, and the rabbit's hop.
    const u = Math.min(1, (flight.elapsed + step) / time)
    const pull = u * u * (3 - 2 * u)
    const carry = time * u * (1 - u) ** 2
    const p = ball.position
    ball.force.setZero()
    ball.velocity.set(
      (start.x + (end.x - start.x) * pull + velocity.x * carry - p.x) / step,
      (start.y + (end.y - start.y) * pull + 4 * lift * u * (1 - u) - p.y) / step,
      (start.z + (end.z - start.z) * pull + velocity.z * carry - p.z) / step,
    )
  })
}
