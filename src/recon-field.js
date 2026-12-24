import { arenaRadius, deskBounds, inArena, NAVAL_CELL } from './grounds.js'

// Shared by observation, echo placement and the mask. Keep only data in
// match state so a chart can be cloned without copying any scene objects.
export function reconField({ arena, scale = 1 }) {
  if (!arena) return { round: false, scale, ...deskBounds(scale), cell: 2 * scale }
  const radius = arenaRadius(scale)
  return { round: true, scale, halfWidth: radius, halfDepth: radius, cell: NAVAL_CELL }
}

export const inField = (field, point) => field.round
  ? inArena(field.scale, point)
  : Math.abs(point.x) <= field.halfWidth && Math.abs(point.z) <= field.halfDepth

// Clip an already scattered return without consulting the real ship again.
export function clipEcho(field, x, z) {
  if (field.round) {
    const rim = field.halfWidth * (1 - 2 * Number.EPSILON)
    const scale = rim / Math.max(rim, Math.hypot(x, z))
    return { x: x * scale, z: z * scale }
  }
  const clamp = (value, half) => Math.max(-half, Math.min(value, half))
  return { x: clamp(x, field.halfWidth), z: clamp(z, field.halfDepth) }
}
