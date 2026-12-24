import { active, clamp, combat, target } from './state.js'
import { bearing, lever, muzzle } from './geometry.js'
import { propose } from './actions.js'
import { descendingArc, gravity } from '../ballistics.js'
import { wind } from '../grounds.js'
import { isHomeTeam } from '../recon.js'
import { loadAt, slideAt } from '../roster.js'

export function gauge(time, b) {
  const rise = 1.52
  const memory = b?.perk?.skill === 'memory' && Number.isFinite(b.lastPower)
  const pause = memory ? combat.memoryPause : 0
  const phase = rise + pause - Math.abs((time % (2 * (rise + pause))) - (rise + pause))
  if (!memory) return phase / rise
  const stop = b.lastPower * rise
  return (phase < stop ? phase : Math.max(stop, phase - pause)) / rise
}
export function velocity(power, b, j = 0) {
  const factor = b ? (1.2 - 0.4 * slideAt(b, j)) * loadAt(b, j).speed * (b.launchSpeed ?? 1) : 1
  // Rotate the launch vector by the actual change of slope, preserving
  // kinetic energy. Raising the support also changes the release position.
  const flat = (2.6 + 18.7 * power) * factor,
    up = (1.05 + 10.75 * power) * factor
  const a = b ? lever(b, j).elevation + (b.grade || 0) : 0
  return { flat: flat * Math.cos(a) - up * Math.sin(a), up: up * Math.cos(a) + flat * Math.sin(a) }
}
export function rangeClass(d) {
  return d < 10 ? 'near' : d < 15 ? 'mid' : 'far'
}
// Charge rewards timing, but cannot give a point-blank shot a long-range bonus.
export function multiplier(d, p) {
  const range = clamp((d - 6) / 13, 0, 1)
  return 0.74 + 0.4 * range + (0.12 + 0.26 * range) * clamp(p, 0, 1)
}
export function aimError(g) {
  const skill = g.naval && isHomeTeam(g, active(g)) ? 1 : g.aimError ?? 1
  const correction = g.followUp ? active(g).boss?.aimError ?? 1 : 1
  const evaded = g.recon ? g.recon.order?.evaded : target(g).evaded
  return skill * correction * (evaded ? combat.evadeAimMultiplier : 1)
}
// Hold the current ruler and elevation fixed. Solve for charge and bearing
// together, including lateral muzzle offset on the two independent launchers.
export function arenaAim(b, t, gun, crosswind, bias = 0) {
  const m = muzzle(b, gun)
  const forward = (m.x - b.x) * Math.cos(b.angle) - (m.z - b.z) * Math.sin(b.angle)
  const side = (m.x - b.x) * Math.sin(b.angle) + (m.z - b.z) * Math.cos(b.angle)
  const height = t.y + t.h + loadAt(b, gun).size[1] / 2 - m.y
  let low = 0, high = 1
  let z = t.z
  for (let i = 0; i < 13; i++) {
    const power = (low + high) / 2
    const { range, drift } = descendingArc(velocity(power, b, gun), height)
    z = t.z - crosswind * drift
    const reach = Math.sqrt(Math.max(0, (t.x - b.x) ** 2 + (z - b.z) ** 2 - side ** 2))
    if (range + forward < reach + bias) low = power
    else high = power
  }
  return { power: high, angle: bearing(b, { x: t.x, z }, side) }
}
export function plan(g, random = Math.random) {
  const b = active(g),
    t = fireOrder(g),
    range = Math.hypot(t.x - b.x, t.z - b.z)
  const error = aimError(g)
  const aim = b.launchSpeed ? arenaAim(b, t, g.gun, wind(g)).angle : bearing(b, t, b.guns[g.gun])
  // Limit CPU error in desk units as ranges grow. The projectile itself never
  // receives an aim correction or random offset.
  const offset = (random() - 0.5) * 0.245 * error * (b.launchSpeed ? Math.min(1, 30 / range) : 1)
  return {
    angle: aim + offset,
    offset,
    move: range > 21 ? 0.85 : range < 9 ? -0.72 : (random() - 0.43) * 0.83,
    side: (random() - 0.5) * 0.96,
  }
}
// A caller that has not issued a reconnaissance order may only range the
// opposite starting zone, never the engine's collision target.
export function fireOrder(g) {
  if (!g.recon) return target(g)
  return g.recon.order ?? { x: -active(g).x, z: 0, y: 0, h: 1.2 }
}
export function estimate(g, random = Math.random) {
  const b = active(g),
    t = fireOrder(g),
    d = Math.hypot(t.x - b.x, t.z - b.z)
  if (b.launchSpeed) {
    const bias = (random() - 0.5) * Math.min(7, 0.095 * d + 3.65) * aimError(g)
    return arenaAim(b, t, g.gun, wind(g), bias).power
  }
  const m = muzzle(b, g.gun)
  const range = Math.hypot(t.x - m.x, t.z - m.z) + (random() - 0.5) * (0.095 * d + 3.65) * aimError(g)
  for (let i = 0; i < 100; i++) {
    const v = velocity(i / 100, b, g.gun)
    const time = (v.up + Math.sqrt(Math.max(0, v.up * v.up + 2 * gravity * (m.y - t.h - t.y)))) / gravity
    if (v.flat * time * 0.934 >= range) return i / 100
  }
  return 1
}

export function orbitMove(g) {
  const b = active(g),
    t = fireOrder(g),
    a = Math.atan2(b.z - t.z, b.x - t.x),
    r = Math.hypot(t.x - b.x, t.z - b.z)
  for (const dir of b.z < t.z ? [1, -1] : [-1, 1]) {
    const delta = dir * Math.min(0.56, (b.speed * 4.85) / r)
    const arc = (k) =>
      propose(g, 'move', {
        dx: t.x + r * Math.cos(a + delta * k) - b.x,
        dz: t.z + r * Math.sin(a + delta * k) - b.z,
      })
    if ([0.25, 0.5, 0.75, 1].some((k) => arc(k).issue)) continue
    return { ...arc(1), orbit: { x: t.x, z: t.z, r, a, delta } }
  }
}
