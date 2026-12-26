// Three.js only skips objects whose visible flag is strictly false.
export const boatVisible = (boat, flight) =>
  boat.hp > 0 || flight?.sunk?.includes(boat.side) === true

// Keep the physics state settled while the ruler slides back over its pivot.
export function rulerPose(boat, hit, age) {
  if (!hit?.retracted || age >= 0.32) return boat
  const t = Math.max(0, age / 0.32)
  const u = t * t * (3 - 2 * t)
  const extensions = hit.retracted.map((start, j) => start + (boat.extensions[j] - start) * u)
  return { ...boat, extensions }
}

export const SINK_DURATION = 1.84
export const WAVE_CREST = .115
// Show contact in colour first. The silhouette occupies the rest of the stop.
export const IMPACT_DELAY = .06
export const IMPACT_RELEASE = IMPACT_DELAY + .10

// The ruler's colour burst starts on the first frame out of hit stop.
// Run it on the flash clock so slow motion cannot obscure the flying ruler.
export function impactBurst(f) {
  if (!f?.result) return null
  const strength = f.result.damage || 0
  if (!f.blackFlash) return { age: f.elapsed - f.impactTime, strength }
  const age = f.blackFlash.age - IMPACT_RELEASE
  if (!f.flashOnRelease || age < 0) return null
  return { age: age * 1.65, strength: Math.min(30, strength) }
}

// Recoil follows the impact clock through hit stop. The dive follows the
// water clock so the models always trade places beneath the crest, even
// when the shot is in slow motion. Neither pose moves the collision bodies.
export function flashRecoil(b, flash, sinkAge = 0) {
  if (!flash || flash.victim !== b.side) return null
  const phase = sinkAge / SINK_DURATION - WAVE_CREST
  if (phase >= .10) return null
  const submerge = Math.max(0, 1 - Math.abs(phase) / (phase < 0 ? .075 : .10))
  const dip = submerge * submerge * (3 - 2 * submerge)
  const t = Math.max(0, flash.age - IMPACT_RELEASE)
  const v = flash.incoming
  const length = Math.hypot(v.x, v.z) || 1
  const c = Math.cos(b.angle), s = Math.sin(b.angle)
  const x = (s * v.x + c * v.z) / length, z = (s * v.z - c * v.x) / length
  const decay = Math.exp(-5.8 * t) * Math.min(1, (.10 - phase) / .035)
  const drive = 1.28 * Math.sin(12 * t) * decay
  const lift = Math.sin(Math.PI * Math.min(1, t / .26))
  const tilt = .23 * drive
  return { x: x * drive, y: .46 * lift - 1.55 * dip, z: z * drive, pitch: -z * tilt, roll: x * tilt }
}

export const HEAVY = 42
// This clock advances in real time while Cannon advances in simulation time.
const freeze = 0.1,
  slow = 0.41,
  rate = 0.26

export function startFlash(f, { victim, hit, pellet = 0 }, reduced) {
  f.blackFlash = { victim, hit, age: 0, incoming: f.balls[pellet].incoming }
  if (reduced) return
  f.stop = IMPACT_RELEASE
  // Replace the close-up's default freeze, keeping the slow-motion release.
  if (f.fxAge !== undefined) f.fxAge = Math.max(f.fxAge, freeze)
}

function simulationTime(t) {
  const afterStop = Math.max(0, t - freeze)
  return Math.min(afterStop, slow) * rate + Math.max(0, afterStop - slow)
}
export function advance(f, dt, reduced, observe) {
  if (f.stop > 0) {
    const held = Math.min(f.stop, dt)
    f.stop -= held
    dt -= held
    if (!dt) return f.outcome
  }
  let seconds = dt
  if (f.fxAge !== undefined) {
    seconds = simulationTime(f.fxAge + dt) - simulationTime(f.fxAge)
    f.fxAge += dt
  }
  const plan = f.cinema
  if (!reduced && plan && !f.result && f.elapsed >= plan.start) {
    const progress = Math.min(1, (f.elapsed - plan.start) / plan.lead)
    seconds *= 1 - (plan.heavy ? 0.61 : 0.46) * Math.sin(progress * Math.PI * 0.5)
  }
  const result = f.tick(seconds, !reduced || f.flashOnRelease, observe)
  // A suspected slip that fails to dislodge the ruler is not a critical hit.
  if (!reduced && !f.played && (f.result?.damage >= HEAVY || result?.fall || (plan?.heavy && f.result))) {
    f.played = true
    f.fxAge = 0
    f.pullBack = f.fallen && !f.resolved ? 1.56 : 0.57
  }
  return result
}
export function closeup(f) {
  if (!f) return 0
  const smooth = (x) => {
    x = Math.min(1, Math.max(0, x))
    return x * x * (3 - 2 * x)
  }
  const plan = f.cinema
  if (plan) {
    const zoom = smooth((f.elapsed - plan.start) / (plan.lead * 0.78)) * plan.strength
    if (!f.result) return zoom
    if (f.sinking) return zoom * (1 - smooth((f.sinkAge - 1.25) / 0.55))
    if (!plan.heavy) return zoom * (1 - smooth((f.elapsed - f.impactTime - 0.065) / 0.53))
    return zoom * (1 - smooth((f.fxAge - f.pullBack) / 0.46))
  }
  if (f.fxAge === undefined) return 0
  return smooth(f.fxAge / 0.24) * (1 - smooth((f.fxAge - f.pullBack) / 0.46))
}
