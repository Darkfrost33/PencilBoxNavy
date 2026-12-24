import { clamp, LIFT, RAD } from './state.js'
import { rulerGeometry } from '../fleet.js'
import { loadAt, slideAt } from '../roster.js'

export function point(b, x, z) {
  const s = Math.sin(b.angle),
    c = Math.cos(b.angle)
  return { x: b.x + s * x - c * z, z: b.z + c * x + s * z }
}
export function local(b, p) {
  const s = Math.sin(b.angle),
    c = Math.cos(b.angle)
  return { x: (p.x - b.x) * s + (p.z - b.z) * c, z: -(p.x - b.x) * c + (p.z - b.z) * s }
}
// Forward/inverse transforms match Three and Cannon's YXZ orientation.
export function deckPoint(b, x, y, z) {
  const r = b.bank || 0,
    a = b.grade || 0
  const u = x * Math.sin(r) + y * Math.cos(r)
  return {
    ...point(b, x * Math.cos(r) - y * Math.sin(r), z * Math.cos(a) + u * Math.sin(a)),
    y: (b.y || 0) + u * Math.cos(a) - z * Math.sin(a),
  }
}
export function deckLocal(b, p) {
  const { x, z } = local(b, p),
    y = p.y - (b.y || 0),
    r = b.bank || 0,
    a = b.grade || 0
  const u = y * Math.cos(a) + z * Math.sin(a)
  return {
    x: x * Math.cos(r) + u * Math.sin(r),
    y: u * Math.cos(r) - x * Math.sin(r),
    z: z * Math.cos(a) - y * Math.sin(a),
  }
}
// Local -Z follows the long axis. Each fixed-length ruler slides across the short edge.
export function lever(b, j = 0) {
  // Positive travel raises the short-edge pivot, negative travel
  // inserts a wedge below the loaded end. One slider for each ruler.
  const shim = b.shims?.[j] || 0
  const { length, outside, inside, pad, rise } = rulerGeometry(b, slideAt(b, j), shim)
  const wedge = Math.max(-shim, 0) * Math.min(0.48, b.h - 0.28)
  const tilt = Math.asin((rise + pad - wedge) / inside)
  const change = tilt - Math.asin(rise / inside)
  const elevation = clamp(1.52 * change, -0.29, 0.44)
  return {
    length,
    pad,
    wedge,
    elevation,
    pivotY: b.h + 0.099 + pad,
    outside,
    inside,
    tilt,
    lip: -b.d / 2 + 0.066,
    center: (inside - outside) / 2,
    seat: inside - 0.59,
    lift: -Math.min(-LIFT + elevation * 0.58, Math.asin(Math.min(1, (b.h + pad - 0.035) / outside))),
  }
}
export function pivot(b, j) {
  return deckPoint(b, b.guns[j], lever(b, j).pivotY, lever(b).lip)
}
// Both rendering and physics rotate about the rolled lip, not the ruler's centre.
export function leverPoint(b, j, offset, height, pitch) {
  const z = lever(b).lip + offset * Math.cos(pitch) + height * Math.sin(pitch)
  return deckPoint(b, b.guns[j], lever(b, j).pivotY - offset * Math.sin(pitch) + height * Math.cos(pitch), z)
}
export const loadHeight = (b, j) => 0.05 + loadAt(b, j).size[1] * 0.5
export function muzzle(b, j) {
  const arm = lever(b, j)
  return leverPoint(b, j, arm.seat, loadHeight(b, j), arm.lift)
}
export function lidDepth(b) {
  return b.lid === null ? 0 : b.w * Math.cos(b.lid * RAD)
}
export const lidSide = (b) => ((b.teamSlot ?? b.side) ? 1 : -1)
export function silhouette(b) {
  const l = lidDepth(b)
  return { ...point(b, l * lidSide(b) * 0.5, 0), angle: b.angle, w: b.w + l, d: b.d }
}
export function bearing(from, dest, offset) {
  const dx = dest.x - from.x,
    dz = dest.z - from.z
  const heading = Math.atan2(-dz, dx) + Math.asin(clamp(offset / Math.max(0.001, Math.hypot(dx, dz)), -1, 1))
  return Math.atan2(Math.sin(heading - from.angle), Math.cos(heading - from.angle))
}
