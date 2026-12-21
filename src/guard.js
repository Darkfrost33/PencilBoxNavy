import { silhouette } from './game.js'

// The enamel face and its collision hull share this counterclockwise profile.
export const rim = [
  [0, -1.82],
  [1.12, -1.17],
  [1.55, -0.4],
  [1.55, 1.44],
  [0, 1.78],
  [-1.55, 1.44],
  [-1.55, -0.4],
  [-1.12, -1.17],
]
export const thickness = 0.24
export const lean = -0.32
const tau = 2 * Math.PI
export const period = 6.4
export function guardPose(b, index, time, count = b.shield) {
  const c = silhouette(b)
  const r = Math.max(Math.hypot(c.w, c.d) / 2 + 0.64, b.d / 2 + 2.1)
  const yaw = (time / period + (b.offset || 0) + index / count + b.side * 0.37) * tau
  return { x: c.x + r * Math.sin(yaw), z: c.z + r * Math.cos(yaw), y: (b.y || 0) + 1.88, yaw }
}
