import { guardPose, rim, thickness, lean } from './guard.js'
import * as T from 'three'
import { shieldGain } from './roster.js'
import { paint, random } from './art.js'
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

// A transparent overprint follows the actual hinged panel. Twin trays use
// narrow splashes along their floor and the outside wall of the box.
let inkMaterial
function inkPrint() {
  const rnd = random(816)
  return paint(
    512,
    384,
    (c) => {
      const dot = (x, y, r, fill) => {
        c.beginPath()
        c.arc(x, y, r, 0, Math.PI * 2)
        c.fillStyle = fill
        c.fill()
      }
      c.save()
      c.translate(249, 187)
      c.rotate(-0.26)
      const splash = new Path2D()
      splash.moveTo(-135, -18)
      for (let i = 0; i < 13; i++) {
        const a = (i * Math.PI * 2) / 13 + Math.PI,
          mid = a + 0.22,
          end = a + (Math.PI * 2) / 13
        const len = 135 + rnd() * 87
        splash.bezierCurveTo(
          Math.cos(a) * 90,
          Math.sin(a) * 92,
          Math.cos(mid) * len,
          Math.sin(mid) * len * 0.83,
          Math.cos(mid) * len * 0.85,
          Math.sin(mid) * len * 0.68,
        )
        splash.quadraticCurveTo(
          Math.cos(mid) * 86,
          Math.sin(mid) * 70,
          Math.cos(end) * 110,
          Math.sin(end) * 97,
        )
      }
      splash.closePath()
      c.lineJoin = 'round'
      for (const [stroke, width] of [
        ['#6d124d', 18],
        ['#fff5d5', 11],
      ]) {
        c.strokeStyle = stroke
        c.lineWidth = width
        c.stroke(splash)
      }
      c.fillStyle = '#f52583'
      c.fill(splash)
      for (let i = 0; i < 14; i++) {
        const a = i * 2.4,
          x = Math.cos(a) * (173 + rnd() * 45),
          y = Math.sin(a) * (120 + rnd() * 33),
          r = 5 + rnd() * 11
        dot(x, y, r + 3, '#fff6ce')
        dot(x, y, r, '#ef1977')
      }
      dot(-56, -54, 17, '#ffb3d2')
      dot(-22, -71, 8, '#ffc7d3')
      c.restore()
      c.beginPath()
      c.moveTo(253, 115)
      c.lineTo(203, 201)
      c.lineTo(248, 196)
      c.lineTo(236, 263)
      c.lineTo(307, 166)
      c.lineTo(263, 172)
      c.lineTo(288, 115)
      c.closePath()
      c.strokeStyle = '#8b1644'
      c.lineWidth = 9
      c.stroke()
      c.fillStyle = '#ffe358'
      c.fill()
    },
    true,
  )
}
export function inkStamp(parent, w, d, x, y, z, turn = 0, wall = false) {
  if (!inkMaterial)
    inkMaterial = new T.MeshBasicMaterial({
      map: inkPrint(),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      side: T.DoubleSide,
    })
  const stamp = new T.Mesh(unitPanel, inkMaterial)
  stamp.position.set(x, y, z)
  stamp.scale.set(w, d, 1)
  stamp.rotation.set(wall ? 0 : -Math.PI / 2, 0, turn)
  stamp.visible = false
  stamp.renderOrder = 2
  parent.add(stamp)
  return stamp
}

const unitPanel = new T.PlaneGeometry(1, 1)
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
const mint = new T.MeshStandardMaterial({ color: 0x15c9a3, roughness: 0.26 })
const mintLight = new T.MeshStandardMaterial({ color: 0x89f4cb, roughness: 0.24 })

const colors = [0xff2479, 0xffc72a, 0xb035d5, 0x22d8c0, 0x54cfff, 0xfffefe].map(
  (color) => new T.MeshBasicMaterial({ color }),
)

// A pair of reusable effect groups lives as long as the board. None of its
// meshes belong to the aiming raycaster, physics world or selection previews.
export function effectsForBoat(scene) {
  const root = new T.Group(),
    shields = shieldFleet(scene),
    goo = new T.Group(),
    burst = new T.Group()
  scene.add(root)
  root.add(goo, burst)
  const gel = Array.from({ length: 22 }, (_, i) => child(goo, sphere, i % 4 ? mint : mintLight))
  const threads = Array.from({ length: 6 }, () => child(goo, sphere, mintLight))
  const debris = Array.from({ length: 24 }, () => child(burst, gem, colors[0]))
  return (b, preview, time, result, age, reduced, shieldTime, flight, aiming) => {
    shields(b, preview, shieldTime, flight, reduced, aiming)
    if (!b) {
      root.visible = false
      return
    }
    const clock = reduced ? 0 : time
    const detonate = result?.detonated
    root.visible = !!(b.stuck || ((detonate || result?.inked) && age < 0.73 && !reduced))
    if (!root.visible) return
    root.position.set(b.x, b.y || 0, b.z)
    root.rotation.set(b.grade || 0, b.angle - Math.PI * 0.5, b.bank || 0, 'YXZ')
    goo.visible = !!b.stuck
    if (goo.visible) {
      const w = b.w * 0.52,
        d = b.d * 0.51
      // Elastic putty clings to the outside seam and stretches to the desk.
      gel.forEach((o, i) => {
        const side = i < 11 ? -1 : 1
        const z = (d * ((i % 11) - 5)) / 5.4
        const k = 0.5 + 0.5 * Math.sin(clock * 3.7 + i * 0.87)
        o.position.set(side * (w + 0.06 + 0.09 * k), 0.085 + 0.067 * k, z)
        o.scale.set(0.23 + 0.12 * k, 0.123 + 0.19 * k, d * 0.29)
      })
      threads.forEach((o, i) => {
        const k = 0.5 + 0.5 * Math.sin(clock * 4.7 + i * 1.8)
        const h = (0.25 + 0.54 * k) * b.h
        o.position.set((i < 3 ? -1 : 1) * (w + 0.07), h * 0.5 + 0.12, d * ((i % 3) - 1) * 0.68)
        o.scale.set(0.087 + 0.041 * k, h * 0.56, 0.16 - 0.04 * k)
      })
    }
    burst.visible = !!(!reduced && (detonate || result?.inked) && age >= 0 && age < 0.73)
    if (burst.visible)
      debris.forEach((o, i) => {
        const k = clamp((age - 0.019 * (i % 5)) / 0.63, 0, 1),
          a = 2.4 * i
        const r = 0.15 + (detonate ? 5.3 : 3.68) * k
        o.geometry = sphere
        o.material = colors[detonate ? i % 4 : 0]
        o.position.set(Math.sin(a) * r, b.h + k * (10 + (i % 4) - 13 * k), Math.cos(a) * r)
        o.rotation.set(i + k * 5, a, k * 6)
        o.scale.set(0.21, 0.39, 0.16).multiplyScalar(Math.sin(Math.PI * k) * (detonate ? 1.35 : 1))
      })
  }
}
