import { deskBounds } from './grounds.js'

// Shared by observation, echo placement and the mask. Keep only data in
// match state so a chart can be cloned without copying any scene objects.
export function reconField({ scale = 1 }) {
  return { round: false, scale, ...deskBounds(scale), cell: 2 * scale }
}

export const inField = (field, point) =>
  Math.abs(point.x) <= field.halfWidth && Math.abs(point.z) <= field.halfDepth

// Clip an already scattered return without consulting the real ship again.
export function clipEcho(field, x, z) {
  const clamp = (value, half) => Math.max(-half, Math.min(value, half))
  return { x: clamp(x, field.halfWidth), z: clamp(z, field.halfDepth) }
}
