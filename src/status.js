import { guardPose, rim, thickness, lean } from './guard.js'
import * as T from 'three'
import { shieldGain } from './roster.js'
import { lidDepth, lidSide, clamp, local, lever } from './game.js'

// Test the real tray, lid and protruding ruler separately. A passing ship
// should never cut through a box just because its centre missed the pickup.
export function bagClearance(b, s) {
  const p = local(b, s),
    lid = lidDepth(b)
  let d = Math.hypot(
    Math.max(0, Math.abs(p.x - lidSide(b) * lid * 0.5) - (b.w + lid) * 0.5),
    Math.max(0, Math.abs(p.z) - b.d * 0.5),
  )
  b.guns.forEach((x, j) => {
    if (!b.disabled.includes(j))
      d = Math.min(
        d,
        Math.hypot(
          Math.max(0, Math.abs(p.x - x) - 0.37),
          Math.max(0, -p.z - b.d / 2 - lever(b, j).outside, p.z + b.d / 2),
        ),
      )
  })
  return d
}

const sphere = new T.SphereGeometry(1, 20, 14)
const gem = new T.OctahedronGeometry(1)
const shieldProfile = new T.Shape(rim.map(([x, y]) => new T.Vector2(x, y)))
const metal = new T.ExtrudeGeometry(shieldProfile, { depth: thickness, bevelEnabled: false })
metal.translate(0, 0, -thickness / 2)
const plateFace = new T.ShapeGeometry(shieldProfile)
const star = new T.ShapeGeometry(
  new T.Shape(
    Array.from({ length: 10 }, (_, i) => {
      const a = (i * Math.PI) / 5,
        r = i % 2 ? 0.39 : 0.82
      return new T.Vector2(Math.sin(a) * r, Math.cos(a) * r)
    }),
  ),
)
function buildShield(parent) {
  const o = new T.Group()
  parent.add(o)
  const mats = [0x103559, 0x80f9ff, 0x0879c9, 0x12488f, 0xffda4a].map(
    (color) => new T.MeshBasicMaterial({ color, side: T.DoubleSide, transparent: true }),
  )
  child(o, metal, mats[0])
  for (const side of [-1, 1]) {
    const badge = (geo, mat, scale, layer) => {
      const piece = child(o, geo, mats[mat])
      piece.scale.setScalar(scale)
      piece.position.z = (thickness / 2 + 0.008 * layer) * side
      return piece
    }
    badge(plateFace, 1, 0.93, 1)
    badge(plateFace, 2, 0.81, 2)
    badge(star, 3, 1.19, 3).position.y = 0.13
    badge(star, 4, 1, 4).position.y = 0.16
  }
  return (p, ghost) => {
    o.visible = !!p
    if (!p) return
    o.position.set(p.x, p.y, p.z)
    o.rotation.set(lean, p.yaw, 0, 'YXZ')
    for (const m of mats) m.opacity = ghost ? 0.49 : 0.95
  }
}
// The group is in world coordinates so the firing and defending clients
// see the same orbit, even on slopes and through cinematic slow motion.
function shieldFleet(scene) {
  const plates = [],
    bits = []
  const shards = [0x55eaff, 0xfffff9, 0x167bd7, 0xffd644].map((color) => new T.MeshBasicMaterial({ color }))
  return (b, preview, time, flight, reduced, aiming) => {
    const broken = flight?.breaks.filter((p) => p.victim === b?.side) || []
    const total = !b?.hp ? 0 : b.shield + (preview === 'shield' ? shieldGain(b) : 0)
    while (plates.length < total) plates.push(buildShield(scene))
    plates.forEach((update, i) => {
      const hidden = i >= total || (!flight?.result && broken.some((p) => p.index === i))
      // On a second pickup the existing pair keeps slots 0 and 2.
      const added = total === 4 && b?.shield === 2 ? i % 2 === 1 : i >= b?.shield
      update(hidden ? null : guardPose(b, i, time, total), aiming || added)
    })
    let n = 0
    if (!reduced)
      for (const { hit, time } of broken) {
        const t = flight.elapsed - time
        if (t > 0.61) continue
        for (let k = 0; k < 20; k++) {
          const bit = (bits[n++] ??= child(scene, gem, shards[k % 4]))
          const a = k * 2.4,
            r = 0.18 + t * (2 + (k % 5))
          bit.visible = true
          bit.scale.set(0.13, 0.32, 0.16).multiplyScalar(1 - t / 0.61)
          bit.position.set(
            hit.x + r * Math.cos(a),
            Math.max(0.04, hit.y + t * ((k % 9) - 1 - 10 * t)),
            hit.z + r * Math.sin(a),
          )
          bit.rotation.set(a + t * 12, 2 * t, k + t * 5)
        }
      }
    for (; n < bits.length; n++) bits[n].visible = false
  }
}
function child(parent, geo, mat) {
  const o = new T.Mesh(geo, mat)
  parent.add(o)
  return o
}
const colors = [0xff2479, 0xffc72a, 0xb035d5, 0x22d8c0, 0x54cfff, 0xfffefe].map(
  (color) => new T.MeshBasicMaterial({ color }),
)

// A pair of reusable effect groups lives as long as the board. None of its
// meshes belong to the aiming raycaster, physics world or selection previews.
export function effectsForBoat(scene) {
  const shields = shieldFleet(scene), burst = new T.Group()
  scene.add(burst)
  const debris = Array.from({ length: 24 }, () => child(burst, sphere, colors[0]))
  return (b, preview, result, age, reduced, shieldTime, flight, aiming) => {
    shields(b, preview, shieldTime, flight, reduced, aiming)
    const detonate = result?.detonated
    burst.visible = !!(b && !reduced && (detonate || result?.inked) && age >= 0 && age < 0.73)
    if (!burst.visible) return
    burst.position.set(b.x, b.y || 0, b.z)
    burst.rotation.set(b.grade || 0, b.angle - Math.PI * 0.5, b.bank || 0, 'YXZ')
    debris.forEach((o, i) => {
      const k = clamp((age - 0.019 * (i % 5)) / 0.63, 0, 1),
        a = 2.4 * i
      const r = 0.15 + (detonate ? 5.3 : 3.68) * k
      o.material = colors[detonate ? i % 4 : 0]
      o.position.set(Math.sin(a) * r, b.h + k * (10 + (i % 4) - 13 * k), Math.cos(a) * r)
      o.rotation.set(i + k * 5, a, k * 6)
      o.scale.set(0.21, 0.39, 0.16).multiplyScalar(Math.sin(Math.PI * k) * (detonate ? 1.35 : 1))
    })
  }
}
