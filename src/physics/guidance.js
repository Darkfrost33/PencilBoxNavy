import { clamp } from '../core/state.js'
import { deckLocal, deckPoint } from '../core/geometry.js'

// Inspect the individual contacts: a second hop or a side pellet can be the
// only direct hit. Desk splash and shield interception alone are still misses.
export function correction(probe, target, seed, approach) {
  const direct = hit => hit?.part === 'ruler' || hit?.part === 'hull' || (hit?.part === 'relay' && hit.damage > 0)
  if (direct(probe.rabbit?.first) || probe.contacts.some(direct)) return

  // Use the original centre pellet, before a rabbit hop or a loose prop's flight.
  const boat = probe.opponents.find(b => b.side === target) ?? probe.target
  const centre = probe.contacts.find(hit => (hit.pellet ?? 0) === 0)
  const miss = probe.relay?.ball === probe.ball
    ? probe.relay.hit
    : probe.rabbit?.first.hit ?? centre?.hit ?? probe.ball.position
  const p = deckLocal(boat, miss)

  // Favour the nearest long wall (including the divider between twin rulers).
  // A small lateral nudge breaks ties. Project before adding lengthwise scatter
  // so even a very short or long shot can land at several points along the rim.
  const rails = probe.world.bodies.filter(body => body.boat === boat && body.railX !== undefined)
  const across = p.x + ((seed * 17.17 + 0.25) % 1 - 0.5) * boat.w * 0.35
  const { railX } = rails.reduce((a, b) => Math.abs(a.railX - across) < Math.abs(b.railX - across) ? a : b)
  const span = Math.min(boat.d * 0.32, boat.d / 2 - boat.radius - 0.26)
  const z = 0.62 * clamp(p.z, -span, span) + 0.38 * span * (2 * seed - 1)
  const end = deckPoint(boat, railX, boat.h - 0.05, z)

  // Leave about a tenth of a second before first contact. Over a gap the
  // trace ends at desk height, not at the bottom of the chasm.
  const { step } = probe
  const last = approach.length - 1
  const turn = last - Math.min(Math.round(.1 / step), Math.floor(last * .24))
  const origin = approach[turn]
  const range = Math.hypot(end.x - origin.x, end.z - origin.z)
  const duration = .42 + range / 30
  const lift = clamp(1.7 + range * .11, 1.9, 4.5)
  const incoming = approach.slice(Math.max(0, turn - Math.ceil(.18 / step)), turn + 1)
  return { side: boat.side, railX, start: turn * step, duration, lift, origin, end, incoming, step }
}

// The trail and the steering impulse follow the same curve. Negative ages
// sample the actual approach, including wind, right up to the turn.
export function guidancePoint(plan, age) {
  const { origin, end, duration, lift, incoming, step } = plan
  if (age < 0) {
    const i = Math.max(0, incoming.length - 1 + age / step)
    const j = Math.floor(i), p = {}
    incoming[j].lerp(incoming[Math.ceil(i)], i - j, p)
    return p
  }
  const u = Math.min(1, age / duration)
  const pull = u * u * (3 - 2 * u)
  // A moment of forward inertia makes the change of bearing legible even
  // when the original shot has already passed the boat.
  const prev = incoming.at(-2) ?? origin
  const carry = age * Math.max(0, 1 - age / .14) ** 2 / step
  return {
    x: origin.x + (end.x - origin.x) * pull + (origin.x - prev.x) * carry,
    y: origin.y + (end.y - origin.y) * pull + 4 * lift * u * (1 - u),
    z: origin.z + (end.z - origin.z) * pull + (origin.z - prev.z) * carry,
  }
}

export function guideShot(flight, plan) {
  const { ball, world, step } = flight
  const { side, railX, start, duration } = plan
  const guidance = flight.guidance = { ...plan }
  flight.timeout = Math.max(flight.timeout, start + duration + 1.5)
  if (flight.track) flight.track.time = start + duration

  // Only the centre pellet is guided. The chosen rail has a separate collision
  // bit so the arc clears the lid, scenery and shields without breaking them.
  const tray = 8, normalMask = ball.collisionFilterMask
  for (const body of world.bodies)
    if (body.boat?.side === side && body.railX === railX) body.collisionFilterGroup |= tray
  ball.collisionFilterMask = tray
  world.addEventListener('preStep', function steer() {
    if (ball.done || flight.rabbit) {
      guidance.stop = flight.elapsed + step
      world.removeEventListener('preStep', steer)
      if (ball.collisionFilterMask === tray) ball.collisionFilterMask = normalMask
      return
    }
    // Leave Cannon in charge of velocity, gravity and wind until the turn.
    if (flight.elapsed + step * .5 < start) return
    const next = guidancePoint(guidance, flight.elapsed + step - start)
    const p = ball.position
    ball.force.setZero()
    ball.velocity.set(
      (next.x - p.x) / step,
      (next.y - p.y) / step,
      (next.z - p.z) / step,
    )
  })
}
