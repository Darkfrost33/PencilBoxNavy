import { detected } from './recon.js'

// The flight clock drives the camera, the portrait strip and the shader.
// A hidden clash must not move the camera or hold the next turn.
export const DOMAIN_WAVE = .46
export const DOMAIN_BREAK = 1.42
export const DOMAIN_SOLO_END = 1.46
export const DOMAIN_CLASH_END = 2.20
export const DOMAIN_REDUCED_END = .85
export const DOMAIN_FADE = .86
export const DOMAIN_RELEASE = .25

// Fit the entire exit into the usual impact recovery. A sinking has its
// own longer recovery, so let the silhouette and recoil finish first.
export function domainEndCue(g, flight, reduced = false) {
  const event = flight?.domainEnd
  if (!event) return null
  const boat = g.boats[event.side]
  if (!boat.hp || !detected(g, boat)) return null
  const elapsed = flight.elapsed - event.time - (flight.sinking && !reduced ? .65 : 0)
  return elapsed < DOMAIN_FADE ? { boat, elapsed } : null
}

export function expansionDuration(clash, reduced) {
  return reduced ? DOMAIN_REDUCED_END : clash ? DOMAIN_CLASH_END : DOMAIN_SOLO_END
}

// Participants are captured at impact. Both fields have already broken by
// the time a clash is shown, so live ownership cannot identify the two sides.
export function domainCue(g, flight, reduced = false) {
  const event = flight?.expansion
  if (!event) return null
  const participants = event.participants.map(i => g.boats[i]).filter(b => b.hp && detected(g, b))
  const clash = event.participants.length > 1
  if (participants[participants.length - 1]?.side !== g.turn || (clash && participants.length < 2)) return null
  // A ruler knockout and the domain portrait share one strip. Let the
  // knockout read first, still inside the existing sinking recovery.
  const delay = flight.result?.fall ? .88 : flight.blackFlash ? .25 : 0
  const expansion = flight.elapsed - event.time - delay
  const duration = expansionDuration(clash, reduced)
  return expansion < duration ? { participants, clash, expansion } : null
}
