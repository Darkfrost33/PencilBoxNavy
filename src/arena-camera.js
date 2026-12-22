import { muzzle } from './game.js'

// Centre both ends of the projected ellipse. Perspective would otherwise
// give the near edge more screen space than the far edge. No fleet input.
export function arenaFrame(radius, distance, elevation, aspect, portrait) {
  const c = Math.cos(elevation)
  const offset = 2 * c * radius ** 2 / (distance + Math.hypot(distance, 2 * c * radius))
  const height = 2 * radius * Math.max(Math.sin(elevation) / .74, 1 / (aspect * (portrait ? .99 : .91)))
  return { offset, height }
}

// Keep the directional light at the same angle when the table grows. Its
// shadow camera is orthographic and does not follow the player's camera.
export function lightTable(sun, scale) {
  sun.position.set(-13, 17, -12).multiplyScalar(scale)
  const camera = sun.shadow.camera
  Object.assign(camera, {
    left: -21 * scale,
    right: 21 * scale,
    bottom: -20 * scale,
    top: 20 * scale,
    near: 0.1,
    far: 70 * scale,
  })
  camera.updateProjectionMatrix()
  sun.shadow.bias = -0.00018 / scale
  sun.shadow.intensity = scale > 1 ? .62 : 1
}

// The active ruler, including its lateral offset on a twin, is the *only*
// reference for the sight. Wind, nearby boats and the CPU's choice of foe
// must never change this bearing. Keep at least 38 degrees across on phones.
export function sightCamera(camera, boat, gun, w, h, map) {
  const m = muzzle(boat, gun)
  const dx = Math.cos(boat.angle), dz = -Math.sin(boat.angle)
  const behind = 20
  const halfHeight = Math.max(0.16, Math.tan(19 * Math.PI / 180) * h / w)
  const height = Math.max(5.4, 1 + behind * halfHeight * 0.92)
  camera.position.set(m.x - behind * dx, boat.y + height, m.z - behind * dz)
  camera.lookAt(m.x + map.sightDistance * dx, boat.y + 1, m.z + map.sightDistance * dz)
  camera.near = behind - 6
  camera.far = Math.max(320, 55 * map.scale)
  camera.fov = 2 * Math.atan(halfHeight) * 180 / Math.PI
  if (camera.view?.enabled) camera.clearViewOffset()
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  return { x: w / 2, y: h / 2 }
}
