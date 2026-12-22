import hulls from '../data/fleet.json' with { type: 'json' }
import { checkIds } from './catalog.js'
import { t } from './i18n.js'

// Dimensions and gun offsets use desk units. Lid opening and turn speed use degrees.
export const RW = 0.73
export function rulerGeometry(hull, extension, shim) {
  const length = hull.d * 0.89
  const outside = 0.65 + 1.36 * extension
  const pad = Math.max(shim, 0) * 0.54
  return { length, outside, inside: length - outside, rise: hull.h - 0.18, pad }
}

export function compileHull(hull) {
  const { id, hp, w, d, h, radius, speed, turn, guns, lid, unlockAfter, art } = hull
  if (
    ![hp, w, d, h, radius, speed, turn].every((n) => Number.isFinite(n) && n > 0) ||
    !Number.isInteger(hp) || radius > Math.min(w, d) / 2 ||
    ![unlockAfter, art].every((n) => Number.isInteger(n) && n >= 0) ||
    !(lid === null || (Number.isFinite(lid) && lid >= 0 && lid <= 90))
  ) throw new Error('Invalid hull dimensions or stats for ' + id)
  if (
    !Array.isArray(guns) || !guns.length || new Set(guns).size !== guns.length ||
    !guns.every((x) => Number.isFinite(x) && Math.abs(x) + RW / 2 <= w / 2)
  ) throw new Error('Invalid launcher slots for ' + id)
  // The split tray renderer and divider collision must describe the same hull.
  if (art > 3 || (art === 3) !== (lid === null) || guns.length !== (art === 3 ? 2 : 1))
    throw new Error('Unsupported hull art or launcher layout for ' + id)
  if (art === 3 && !(guns[0] < 0 && guns[1] > 0))
    throw new Error('Expected port and starboard launcher slots for ' + id)
  // The steepest allowed setting must still reach the pivot. Otherwise
  // the tilt calculation would yield NaN in rendering and projectile physics.
  const { rise, pad, inside } = rulerGeometry(hull, 1, 1)
  if (h < 0.28 || rise + pad > inside) throw new Error('Ruler cannot span the hull for ' + id)
  return {
    ...hull,
    name: t(`hull.${id}.name`),
    type: t(`hull.${id}.type`),
    desc: t(`hull.${id}.desc`),
  }
}
export const FLEET = checkIds(hulls, 'hull').map(compileHull)

// Keep physical slots stable. The surviving starboard gun can be the first shot.
export const workingGuns = (b) => b.guns.map((_, j) => j).filter((j) => !b.disabled?.includes(j))
