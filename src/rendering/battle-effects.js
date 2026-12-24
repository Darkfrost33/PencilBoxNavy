import * as T from 'three'
import * as art from '../art.js'
import { bagClearance } from '../status.js'
import { RAD, clamp, lidSide, lidDepth } from '../game.js'
import { mat, group, mesh, box, rod, contact, silver, cream } from './primitives.js'

// Matching miniature school satchels. Build the hardware once per board.
export function supplies(scene) {
  const root = group(scene),
    satchel = group(root)
  const sea = 0x126386,
    gold = 0xffbf33,
    ink = 0x18344a
  const glow = mesh(
    root,
    new T.RingGeometry(0.99, 1.18, 56),
    new T.MeshBasicMaterial({ color: 0x29be9b, transparent: true, opacity: 0.86, depthWrite: false }),
    0,
    0.032,
    0,
    false,
  )
  glow.rotation.x = -Math.PI / 2
  const chalk = new T.RingGeometry(1.08, 1.154, 5, 1, 0, 0.28)
  for (let i = 0; i < 16; i++) {
    const segment = mesh(root, chalk, cream, 0, 0.05, 0, false)
    segment.rotation.set(-Math.PI / 2, 0, (i * Math.PI) / 8)
  }
  contact(root, 0, 0, 1.7, 1.38, 0.028, 0.48)
  for (const side of [-1, 1]) {
    box(satchel, 0.16, 0.55, 0.19, ink, side * 0.31, 0.31, -0.63, 0.05)
  }
  box(satchel, 0.75, 0.14, 0.19, gold, 0, 0.53, -0.63, 0.065)
  box(satchel, 1.53, 0.74, 1.17, ink, 0, 0.38, 0, 0.15)
  const shell = box(satchel, 1.54, 0.55, 1.19, sea, 0, 0.37, 0, 0.12)
  box(satchel, 1.62, 0.13, 1.26, cream, 0, 0.59, 0, 0.055)
  const lid = box(satchel, 1.63, 0.26, 1.27, sea, 0, 0.76, 0, 0.095)
  for (const sign of [-1, 1]) {
    const x = sign * 0.55
    box(satchel, 0.157, 0.79, 1.3, gold, x, 0.523, 0, 0.04)
    box(satchel, 0.24, 0.27, 0.09, ink, x, 0.53, 0.654, 0.032)
    box(satchel, 0.185, 0.19, 0.06, cream, x, 0.53, 0.708, 0.025)
    box(satchel, 0.101, 0.081, 0.055, 0xc67929, x, 0.53, 0.743, 0.012)
    for (const z of [-0.47, 0.47]) rod(satchel, 0.05, 0.05, 0.035, silver, x, 0.925, z)
  }
  const cross = group(satchel),
    shield = group(satchel)
  rod(cross, 0.46, 0.46, 0.06, cream, 0, 0.913, 0, 32)
  for (const k of [0, 1])
    box(cross, 0.218, 0.07, 0.67, 0xe73123, 0, 0.96 + k * 0.002, 0, 0.03).rotation.y = (k * Math.PI) / 2
  const crest = new T.Shape()
  crest.moveTo(-0.43, 0.31)
  crest.lineTo(0, 0.46)
  crest.lineTo(0.43, 0.31)
  crest.bezierCurveTo(0.43, -0.19, 0.32, -0.32, 0, -0.5)
  crest.bezierCurveTo(-0.32, -0.32, -0.43, -0.19, -0.43, 0.31)
  const metal = new T.ExtrudeGeometry(crest, {
    depth: 0.037,
    bevelSize: 0.019,
    bevelThickness: 0.012,
    bevelSegments: 1,
  })
  for (const k of [0, 1]) {
    const face = mesh(shield, metal, k ? 0x2479d2 : cream, 0, 0.897 + k * 0.05, 0)
    face.rotation.x = -Math.PI / 2
    if (k) face.scale.set(0.74, 0.74, 1)
  }
  for (const k of [0, 1])
    box(
      shield,
      0.105,
      0.04,
      k ? 0.413 : 0.256,
      gold,
      k ? 0.062 : -0.129,
      1.017,
      k ? -0.008 : 0.069,
      0.02,
    ).rotation.y = k ? -0.65 : 0.74
  const red = mat('satchelRed', 0xde492e),
    blue = mat(sea, sea)
  return (g, time, inside, moving) => {
    const s = g.supply
    root.visible = !!s && !g.followUp && ['aim', 'charge'].includes(g.phase)
    if (!root.visible) return
    root.position.set(s.x, s.y + 0.017, s.z)
    const b = g.boats[g.turn]
    const d = Math.min(...g.boats.filter((o) => o.hp > 0).map((o) => bagClearance(o, s)))
    // As the bow arrives, fold the satchel into the buoy. A boat passing
    // beside the pickup leaves the marker floating safely above the deck.
    const fold = clamp((d - 1.09) / 0.58, 0, 1)
    const above = 1 - clamp((d - 0.97) / 0.48, 0, 1)
    const scale = moving ? fold : 1 - 0.3 * above
    satchel.visible = !inside && scale > 0.01
    satchel.scale.setScalar(scale)
    glow.material.color.setHex(inside ? 0x92eb68 : 0x26b495)
    satchel.rotation.y = -0.29 + 0.097 * Math.sin(time * 2.2)
    satchel.position.y =
      0.17 +
      0.114 * Math.sin(time * 3.2) +
      (moving ? 0 : above * (b.h + b.w * Math.sin((b.lid || 0) * RAD) + 0.56))
    cross.visible = s.kind === 'repair'
    shield.visible = !cross.visible
    shell.material = lid.material = cross.visible ? red : blue
  }
}
export function marker(p, b, arena) {
  const activeRing = group(p, lidSide(b) * lidDepth(b) * 0.5, 0.054, 0),
    rad = Math.hypot(b.w + lidDepth(b), b.d) * 0.5 + (arena ? .76 : .18)
  const m = new T.MeshBasicMaterial({ color: 0xfff4cf, transparent: true, opacity: 0.94, side: T.DoubleSide })
  const border = arena && new T.MeshBasicMaterial({ color: 0x192a46, transparent: true, depthWrite: false })
  if (arena) {
    m.color.setHex(0xffd55b)
    m.depthWrite = false
  }
  const ring = (radius, half, start, length, material) => {
    const arc = mesh(activeRing, new T.RingGeometry(radius - half, radius + half, 14, 1, start, length),
      material, 0, 0, 0, false)
    arc.rotation.x = -Math.PI * 0.5
    if (arena) arc.renderOrder = material === m ? .25 : .24
  }
  if (arena) {
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2
      ring(rad, .34, a + .19, 1.19, border)
      ring(rad, .21, a + .23, 1.11, m)
    }
  } else {
    for (let i = 0; i < 32; i++)
      if (i !== 7 && i !== 8) ring(rad, .047, i * Math.PI / 16 + .028, .138, m)
  }
  const arrows = group(activeRing, b.guns[0], 0.02, -rad - 0.1)
  const arrow = new T.Shape()
  arrow.moveTo(-0.35, 0)
  arrow.lineTo(0, 0.22)
  arrow.lineTo(0.35, 0)
  arrow.lineTo(0.35, 0.13)
  arrow.lineTo(0, 0.38)
  arrow.lineTo(-0.35, 0.13)
  for (let i = 0; i < 2; i++) {
    const obj = mesh(arrows, new T.ShapeGeometry(arrow), m, 0, 0, -i * (arena ? .39 : .32), false)
    obj.rotation.x = -Math.PI / 2
    if (arena) obj.renderOrder = .26
  }
  arrows.scale.setScalar(arena ? 3.4 : 1.48)
  return { activeRing, arrows }
}
export function impactLines(scene) {
  const g = group(scene)
  const ink = new T.MeshBasicMaterial({
    color: 0xfff2b8,
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
  })
  const rays = new T.BufferGeometry(),
    pts = []
  for (let j = 0; j < 12; j++) {
    const a = (j * Math.PI) / 6,
      s = Math.sin(a),
      c = Math.cos(a),
      r = j % 2 ? 0.7 : 1
    pts.push(
      c * 0.43 - s * 0.04,
      s * 0.43 + c * 0.04,
      0,
      c * r,
      s * r,
      0,
      c * 0.43 + s * 0.04,
      s * 0.43 - c * 0.04,
      0,
    )
  }
  rays.setAttribute('position', new T.Float32BufferAttribute(pts, 3))
  mesh(g, rays, ink, 0, 0, 0, false)
  return (f, cam) => {
    const t = f?.result ? (f.elapsed - f.impactTime) / 0.36 : 1
    g.visible = t < 1 && f?.result?.damage > 12
    if (!g.visible) return
    g.position.copy(f.result.hit)
    g.position.y += 0.14
    g.quaternion.copy(cam.quaternion)
    g.scale.setScalar((0.22 + Math.sqrt(t)) * clamp(f.result.damage / 42, 0.3, 1.2))
    ink.opacity = 1 - t * t
  }
}
export function particles(scene) {
  const seed = art.random(9154)
  const bits = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial(), 54)
  const sparks = Array.from({ length: 54 }, (_, i) => {
    const a = i * 2.4,
      r = 2.2 + seed() * 5
    bits.setColorAt(i, new T.Color([0xffef91, 0xffb21d, 0xfffce4, 0xff672d, 0xfff6d1, 0x68c8ff][i % 6]))
    return { x: r * Math.cos(a), y: 3.3 + seed() * 5, z: r * Math.sin(a), s: 0.08 + seed() * 0.095 }
  })
  bits.frustumCulled = false
  scene.add(bits)
  const obj = new T.Object3D()
  const pulse = mesh(
    scene,
    new T.RingGeometry(0.948, 1, 80),
    new T.MeshBasicMaterial({ color: 0xffe692, transparent: true, depthWrite: false, side: T.DoubleSide }),
    0,
    0,
    0,
    false,
  )
  pulse.rotation.x = -Math.PI / 2
  return (f) => {
    const t = f?.result ? f.elapsed - f.impactTime : 2
    const d = f?.result?.damage || 0
    bits.visible = t < 0.83 && d > 5
    pulse.visible = t < 0.45 && f.result.part !== 'cover' && f.result.part !== 'gap'
    if (!pulse.visible && !bits.visible) return
    const p = f.result.hit,
      scale = clamp(0.18 + d * 0.019, 0.2, 1.2)
    bits.count = Math.min(54, Math.round(d * 1.12))
    for (let i = 0; i < bits.count; i++) {
      const s = sparks[i],
        size = s.s * scale * Math.max(0, 1 - (t / 0.83) ** 2)
      obj.position.set(
        p.x + t * s.x * scale,
        Math.max(0.03, p.y + t * (s.y * scale - 11 * t)),
        p.z + t * s.z * scale,
      )
      obj.rotation.set(i + t * 17, i * 0.47 + t * 7, t * 14)
      obj.scale.set(size * 1.9, size, 0.5 * size)
      obj.updateMatrix()
      bits.setMatrixAt(i, obj.matrix)
    }
    bits.instanceMatrix.needsUpdate = true
    pulse.position.set(p.x, (f.result.part === 'desk' ? p.y : f.target.y) + 0.052, p.z)
    pulse.scale.setScalar(0.56 + Math.sqrt(t) * scale * 5)
    pulse.material.opacity = Math.max(0, 1 - t / 0.45) * Math.min(0.95, 0.55 + scale)
  }
}
