const mix = (from, to, amount) => from + (to - from) * amount
function smooth(value) {
  const t = Math.max(0, Math.min(1, value))
  return t * t * (3 - 2 * t)
}

// Follow the primary pellet, or the central one when firing into mist.
// Lock each contact in place while other pellets finish their flights.
function subject(f, pellet) {
  const landed = f.contacts.find((r) => (r.pellet ?? 0) === pellet)
  if (landed) return landed.hit
  const ball = f.balls[pellet]
  const relay = f.relay
  if (relay?.ball !== ball) return ball.position
  // A pencil's centre can be some distance from the point it was struck.
  const u = smooth((f.elapsed - relay.start) / .18)
  const p = relay.body.position
  return { x: mix(relay.hit.x, p.x, u), y: mix(relay.hit.y, p.y, u), z: mix(relay.hit.z, p.z, u) }
}

// 'start' is the fixed framing at release. Use only the simulation clock so
// pauses, hit stops, slow motion and fast-forward all trace the same path.
export function shotFrame(flight, start, aspect) {
  const { elapsed, impactTime, result, track } = flight
  if (!elapsed) return { ...start }
  const t = impactTime ?? elapsed
  const settle = smooth((elapsed - t) / .34)
  const progress = t / track.time
  const follow = Math.max(settle, smooth(t / Math.min(.44, track.time * .54)))
  // A duel can start with both ships in view. Let the shell reach the
  // centre before panning, instead of first panning back to the shooter.
  // Use the release direction once so a ricochet can't restart the delay.
  const origin = flight.ball.initPosition
  const ahead = (start.x - origin.x) * Math.cos(flight.heading) - (start.z - origin.z) * Math.sin(flight.heading)
  const crossing = ahead / track.speed
  const delay = Math.min(crossing, track.time * .58)
  const join = smooth((t - delay) / Math.min(.24, track.time * .35))
  const pan = Math.max(settle, mix(follow, join, smooth((crossing - .18) / .2)))

  // Leave enough water under the arc to show its height. Cap the widest
  // view so even a full-power ocean shot stays readable on a phone.
  const limit = aspect < 1.18 ? 60 : 52
  const wide = Math.min(limit, start.height * 1.12 + Math.max(0, track.range - 22) * .39)
  const near = Math.max(12.5, 9.5 / aspect, start.height * .77)
  const apex = mix(start.height, wide, smooth(progress / .46))
  const framed = mix(apex, near, smooth((progress - .46) / .54))
  const height = mix(framed, result?.damage || flight.fallen ? near * .86 : near, settle)

  const p = subject(flight, track.pellet ?? 0)
  const hit = result?.hit ?? track.hit
  // Anticipate only the last fraction of a second. In fog there's no
  // forecast, so wait for the real contact before centring its splash.
  const lead = track.hit ? smooth(1 - (track.time - t) / Math.min(.27, track.time * .27)) : settle
  const y = p.y - Math.min(Math.max(0, p.y) * .38, height * .21)
  return {
    x: mix(start.x, mix(p.x, hit?.x ?? p.x, lead), pan),
    y: mix(start.y, mix(y, hit?.y ?? y, lead), follow),
    z: mix(start.z, mix(p.z, hit?.z ?? p.z, lead), pan),
    height,
  }
}
