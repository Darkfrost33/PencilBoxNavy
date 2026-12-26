import { editions } from './editions.js'
import palettes from '../data/palettes.json' with { type: 'json' }
import * as T from 'three'
import { clamp } from './game.js'
import { impactBurst, SINK_DURATION, WAVE_CREST } from './effects.js'
const tau = Math.PI * 2,
  white = 0xfff6db,
  ink = 0x1c354b
const smooth = (t) => {
  t = clamp(t, 0, 1)
  return t * t * (3 - 2 * t)
}
const color = (c, opacity = 1) =>
  new T.MeshBasicMaterial({
    color: c,
    transparent: opacity < 1,
    opacity,
    depthWrite: opacity === 1,
    side: T.DoubleSide,
  })
const ballGeo = new T.SphereGeometry(1, 14, 10)
function part(parent, geo, material, x = 0, y = 0, z = 0) {
  const obj = new T.Mesh(geo, material)
  obj.position.set(x, y, z)
  parent.add(obj)
  return obj
}
function oval(p, mat, x, y, z, w, h, d) {
  const o = part(p, ballGeo, mat, x, y, z)
  o.scale.set(w, h, d)
  return o
}
function layer(p) {
  const g = new T.Group()
  p.add(g)
  return g
}
function plate(points, thickness) {
  const path = new T.Shape(points.map(([x, z]) => new T.Vector2(x, -z)))
  const geo = new T.ExtrudeGeometry(path, {
    depth: thickness,
    bevelThickness: 0.04,
    bevelSize: 0.04,
    bevelSegments: 2,
  })
  geo.rotateX(-Math.PI / 2)
  return geo
}
// A short, broad, toy harbour tug, bow along local -Z like the launcher.
function tug(parent, banner, { box, rod, mesh }, team, deep) {
  const boat = layer(parent)
  const outline = [
    [0, -2.67],
    [0.48, -2.36],
    [0.88, -1.62],
    [1.02, -0.72],
    [1.02, 1.57],
    [0.81, 2.11],
    [-0.81, 2.11],
    [-1.02, 1.57],
    [-1.02, -0.72],
    [-0.88, -1.62],
    [-0.48, -2.36],
  ]
  function deck(y, h, c, k) {
    const block = mesh(boat, plate(outline, h), c, 0, y, 0)
    block.scale.set(k, 1, k)
  }
  deck(-0.16, 0.42, deep, 0.94)
  deck(0.21, 0.46, team, 1)
  deck(0.31, 0.085, white, 1.01)
  deck(0.69, 0.085, ink, 1.035)
  deck(0.776, 0.045, 0xecac62, 0.955)
  box(boat, 1.51, 0.79, 1.42, white, 0, 1.18, 0.05, 0.095)
  box(boat, 1.56, 0.4, 1.46, 0x214263, 0, 1.31, 0.05, 0.077)
  for (const k of [-1, 1]) {
    for (let j = -1; j <= 1; j++) {
      box(boat, 0.386, 0.225, 0.06, 0x88dfe2, j * 0.485, 1.331, 0.05 + k * 0.729, 0.042)
      box(boat, 0.06, 0.225, 0.36, 0x8cdee4, 0.78 * k, 1.33, j * 0.446, 0.032)
      rod(boat, 0.123, 0.123, 0.05, 0xffce59, k * 1.012, 0.55, 0.86 * j, 14).rotation.z = 1.57
      rod(boat, 0.072, 0.072, 0.062, ink, k * 1.04, 0.55, 0.86 * j, 14).rotation.z = 1.57
    }
    const ring = mesh(boat, new T.TorusGeometry(0.212, 0.07, 8, 26), 0xf34627, k * 0.807, 1.004, 0.33)
    ring.rotation.y = Math.PI / 2
    for (const a of [-1, 1]) box(boat, 0.144, 0.12, 0.086, white, k * 0.812, 1.004 + a * 0.21, 0.33, 0.018)
  }
  box(boat, 1.84, 0.16, 1.71, team, 0, 1.61, 0.05, 0.068)
  box(boat, 1.73, 0.076, 1.59, white, 0, 1.715, 0.05, 0.035)
  for (const [y, r, h, c] of [
    [1.35, 0.316, 1.06, 0xf9a527],
    [1.68, 0.33, 0.21, team],
    [1.93, 0.37, 0.21, ink],
    [2.04, 0.235, 0.04, 0x2d2432],
  ])
    rod(boat, r, r, h, c, 0, y, 1.31)
  rod(boat, 0.039, 0.05, 1.19, ink, 0, 2.26, -0.28)
  rod(boat, 0.082, 0.082, 0.14, 0xffc831, 0, 2.9, -0.28)
  const pennant = plate(
    [
      [0, 0],
      [0.76, 0],
      [0, -0.38],
    ],
    0.01,
  )
  const flag = mesh(boat, pennant, banner, 0, 2.8, -0.28)
  flag.rotation.set(0, -1.57, 0)
  flag.rotateX(-Math.PI / 2)
  rod(boat, 0.402, 0.47, 0.23, deep, 0, 0.93, -1.38)
  box(boat, 0.72, 0.39, 0.75, team, 0, 1.15, -1.38, 0.16)
  rod(boat, 0.114, 0.114, 0.84, ink, 0, 1.26, -2).rotation.x = 1.57
  rod(boat, 0.15, 0.15, 0.14, white, 0, 1.26, -2.39).rotation.x = 1.57
  const steam = layer(boat),
    steamMat = color(0xfffbdf, 0.88)
  for (let i = 0; i < 5; i++) oval(steam, steamMat, 0, 0, 0, 0.1, 0.1, 0.1)
  return { boat, steam, turrets: [] }
}
// One fleet per team. Hull proportions, mast, deck and guns remain recognisable
// from the overhead camera as well as the lower, oblique view.
function vessel(parent, banner, type, tools, paint, navy) {
  if (type === 0) return tug(parent, banner, tools, paint, navy)
  const { box, rod, mesh } = tools,
    boat = layer(parent),
    steam = layer(boat)
  const steel = 0x98b3bd
  const hull = (x, w, len, top, c) => {
    const outline = [
      [0, -1],
      [0.56, -0.78],
      [0.95, -0.41],
      [1, 0.52],
      [0.79, 0.89],
      [-0.79, 0.89],
      [-1, 0.52],
      [-0.95, -0.41],
      [-0.56, -0.78],
    ]
    const shape = outline.map(([a, b]) => [a * w, b * len])
    for (const [height, h, color, k] of [
      [-0.15, 0.43, navy, 0.95],
      [0.24, top - 0.24, paint, 1],
      [top - 0.23, 0.085, white, 1.01],
      [top, 0.094, ink, 1.028],
      [top + 0.094, 0.038, c, 0.94],
    ]) {
      const block = mesh(boat, plate(shape, h), color, x, height, 0)
      block.scale.set(k, 1, k)
    }
  }
  const turrets = []
  function gun(x, y, z, heading, count, size) {
    const g = layer(boat)
    if (type === 3) turrets.push(g)
    g.position.set(x, y, z)
    g.rotation.y = heading
    g.scale.setScalar(size)
    rod(g, 0.49, 0.55, 0.21, ink, 0, 0.11, 0)
    box(g, 1.01, 0.48, 1.02, paint, 0, 0.375, 0, 0.14)
    box(g, 0.76, 0.07, 0.74, steel, 0, 0.61, 0.02, 0.035)
    for (let i = 0; i < count; i++) {
      const dx = (i - (count - 1) / 2) * 0.254
      rod(g, 0.104, 0.104, 1.14, ink, dx, 0.39, -0.96).rotation.x = 1.49
      rod(g, 0.134, 0.134, 0.175, white, dx, 0.434, -1.46).rotation.x = 1.49
      rod(g, 0.078, 0.078, 0.03, ink, dx, 0.44, -1.56).rotation.x = 1.49
    }
  }
  function bridge(width, y, z) {
    box(boat, width, 0.62, 1.1, white, 0, y, z, 0.11)
    box(boat, width + 0.042, 0.31, 1.13, ink, 0, y + 0.038, z, 0.06)
    for (let k = -1; k < 2; k++)
      box(boat, width * 0.25, 0.175, 0.06, 0x88e7ef, width * 0.29 * k, y + 0.05, z - 0.566, 0.02)
    for (const k of [-1, 1])
      for (let j = -1; j < 2; j++)
        box(boat, 0.061, 0.161, 0.232, 0x88e7ef, k * width * 0.507, y + 0.037, z + j * 0.313, 0.02)
    box(boat, width + 0.24, 0.127, 1.21, paint, 0, y + 0.32, z, 0.041)
  }
  function mast(y, z) {
    rod(boat, 0.044, 0.061, 0.98, ink, 0, y, z)
    const flag = mesh(
      boat,
      plate(
        [
          [0, 0],
          [0.79, 0],
          [0, -0.38],
        ],
        0.01,
      ),
      banner,
      0,
      y + 0.42,
      z,
    )
    flag.rotation.set(0, -Math.PI / 2, 0)
    flag.rotateX(-Math.PI / 2)
  }
  if (type === 1) {
    hull(0, 1.25, 3.43, 0.73, steel)
    for (const k of [-1, 1]) {
      for (let j = -2; j <= 2; j++) {
        rod(boat, 0.11, 0.11, 0.048, ink, k * 1.25, 0.42, 0.647 * j, 12).rotation.z = 1.57
        box(boat, 0.12, 0.26, 0.41, navy, k * 1.15, 1, 0.65 * j, 0.042)
      }
      rod(boat, 0.235, 0.296, 0.9, navy, k * 0.34, 1.48, 0.92)
      rod(boat, 0.274, 0.274, 0.13, white, k * 0.34, 1.86, 0.92)
      rod(boat, 0.301, 0.301, 0.165, ink, k * 0.34, 1.99, 0.92)
    }
    box(boat, 1.61, 0.45, 2.28, navy, 0, 1.07, 0.25, 0.107)
    bridge(1.46, 1.55, -0.25)
    bridge(0.98, 2.16, -0.24)
    mast(2.97, -0.23)
    box(boat, 1.55, 0.08, 0.14, ink, 0, 2.8, -0.23, 0.036)
    gun(0, 0.86, -1.73, 0, 3, 1.03)
    gun(0, 0.86, 2.02, Math.PI, 3, 0.91)
    const plume = color(0xfaf6de, 0.81)
    for (let i = 0; i < 6; i++) oval(steam, plume, 0, 0, 0, 0.15, 0.15, 0.15)
    steam.position.z = -0.39
  } else if (type === 2) {
    hull(0, 0.827, 2.55, 0.38, white)
    const chevron = plate(
      [
        [0, -2.36],
        [0.57, -0.7],
        [0, -0.98],
        [-0.57, -0.7],
      ],
      0.02,
    )
    mesh(boat, chevron, paint, 0, 0.523, 0)
    box(boat, 0.17, 0.044, 1.06, 0xffbe28, 0, 0.583, -1.47, 0.022)
    box(boat, 1.33, 0.154, 1.91, navy, 0, 0.565, 0.49, 0.067)
    box(boat, 1.31, 0.49, 0.134, 0x5ddde9, 0, 0.86, -0.46, 0.052).rotation.x = 0.49
    box(boat, 1.41, 0.084, 0.108, ink, 0, 1.09, -0.35, 0.03)
    for (const k of [-1, 1]) {
      box(boat, 0.56, 0.32, 0.52, 0xf9aa3d, 0.315 * k, 0.77, 0.56, 0.094)
      box(boat, 0.58, 0.53, 0.2, white, 0.315 * k, 0.89, 0.83, 0.097)
      box(boat, 0.267, 0.23, 2.4, paint, 0.72 * k, 0.58, 0.42, 0.102)
      box(boat, 0.391, 0.51, 0.66, ink, 0.33 * k, 0.51, 2.13, 0.14)
      box(boat, 0.395, 0.118, 0.33, 0xffb72c, 0.33 * k, 0.76, 2.06, 0.044)
    }
    mast(1.11, 1.54)
  } else {
    for (const k of [-1, 1]) {
      hull(k * 0.85, 0.63, 2.56, 0.6, 0xf4ba75)
      gun(k * 0.85, 0.75, -1.015, -k * 0.08, 2, 1)
      box(boat, 0.58, 0.41, 0.75, navy, k * 0.85, 0.945, 1.51, 0.072)
      for (let j = -1; j <= 1; j++)
        box(boat, 0.48, 0.073, 0.095, white, k * 0.85, 1.157, 1.51 + j * 0.17, 0.016)
    }
    box(boat, 2.64, 0.37, 1.64, paint, 0, 0.921, 0.47, 0.101)
    bridge(1.84, 1.35, 0.56)
    mast(2.19, 0.53)
  }
  return { boat, steam, turrets }
}
function water(parent) {
  const group = layer(parent)
  const sea = color(0x1aadd2, 0.76),
    aqua = color(0x5ae4e1, 0.74),
    foam = color(0xfff9df, 0.95)
  const pools = []
  for (let i = 0; i < 17; i++) {
    const a = (tau * i) / 17
    pools.push(
      oval(group, i % 3 ? aqua : sea, 1.42 * Math.cos(a), 0.034, 2.32 * Math.sin(a), 0.69, 0.02, 0.87),
    )
  }
  oval(group, sea, 0, 0.062, 0, 1.85, 0.024, 2.91)
  const ripples = []
  for (let j = 0; j < 32; j++) ripples.push(oval(group, j % 4 ? foam : aqua, 0, 0.11, 0, 0.1, 0.04, 0.21))
  return (v, t, sink) => {
    group.visible = v > 0.01
    if (!group.visible) return
    group.scale.set(v, 1, v)
    pools.forEach((p, i) => {
      p.scale.z = 0.82 + 0.16 * Math.sin(t * 8 + i * 2)
    })
    ripples.forEach((r, i) => {
      const k = i % 2 ? 1 : -1,
        q = (t * 1.27 + i * 0.317) % 1
      const a = (tau * i) / 32
      if (sink) {
        r.position.set(Math.cos(a) * (1.13 + q * 1.65), 0.14, Math.sin(a) * (1.83 + q * 1.66))
        r.rotation.y = -a
      } else {
        r.position.set(
          k * (0.47 + Math.sin(Math.min(1, q * 3) * 1.5) * 0.69 + q * 0.94 + 0.24 * Math.sin(i)),
          0.115,
          -2.54 + q * 6.6,
        )
        r.rotation.y = 0.38 * k
      }
      const size = Math.sin(Math.PI * q)
      r.scale.set(0.053 + size * 0.082, 0.041 + size * 0.052, 0.126 + 0.34 * size)
    })
  }
}
// These actors are allocated once. They never participate in a collision.
export function imagination(scene, tools) {
  const ships = []
  function makeShip() {
    const group = layer(scene),
      waves = water(group)
    const models = []
    const veil = splash(group)
    return {
      group,
      models,
      waves,
      veil,
      base: new T.MeshStandardMaterial(),
      shade: new T.MeshStandardMaterial(),
      banner: new T.MeshStandardMaterial(),
    }
  }
  draw.reset = () => ships.forEach((s) => (s.group.visible = false))
  return draw
  function draw(b, voyage, f, time, reduced, hitPose) {
    if (ships[b.side]) ships[b.side].group.visible = false
    if (reduced) return false
    const sail = voyage?.side === b.side && voyage.mode === 'move'
    const sinking = f?.sunk?.includes(b.side)
    if (!sail && !sinking) return false
    const { group, models, waves, veil, base, shade, banner } = (ships[b.side] ??= makeShip())
    const theme = editions[b.skin]
    const palette = palettes[b.teamSlot ?? b.side] ?? palettes[0]
    base.color.set(theme?.base ?? palette.ship)
    shade.color.set(theme?.shade ?? palette.keel)
    banner.color.set(b.art ? 0xffc33a : b.side ? 0xffcc33 : 0xe93429)
    const { boat, steam, turrets } = (models[b.art] ??= vessel(group, banner, b.art, tools, base, shade))
    turrets.forEach((mesh, j) => (mesh.visible = !b.disabled.includes(j)))
    const u = sail ? voyage.age / voyage.duration : f.sinkAge / SINK_DURATION
    const e = sail ? smooth(u / 0.13) * smooth((1 - u) / 0.13) : smooth(u / 0.12) * smooth((1 - u) / 0.24)
    group.visible = e > 0.002
    if (!group.visible) return sinking && u > 0.8
    const dx = sail ? voyage.pose.x - voyage.from.x : 0,
      dz = sail ? voyage.pose.z - voyage.from.z : 0
    const heading = sail ? Math.atan2(-dz, dx) : b.angle
    group.position.set(b.x, b.y, b.z)
    const c = Math.cos(heading - b.angle),
      s = Math.sin(heading - b.angle)
    group.rotation.set(c * b.grade - s * b.bank, heading - Math.PI / 2, c * b.bank + s * b.grade, 'YXZ')
    const down = sinking ? smooth((u - 0.15) / 0.66) : 0
    boat.rotation.set(
      -0.06 * Math.sin(time * 9) + down * 1.03 + (hitPose?.pitch ?? 0),
      0,
      0.06 * Math.sin(time * 7) + down * 0.36 + (hitPose?.roll ?? 0),
    )
    const height = 0.1 + 0.065 * Math.sin(time * 9) - 3.65 * down
    boat.position.set(hitPose?.x ?? 0, height + (hitPose?.y ?? 0), hitPose?.z ?? 0)
    const scale = sinking ? 1 : 0.75 + 0.25 * e
    boat.scale.setScalar(scale * (0.92 + b.d * 0.022))
    const swap = sail ? Math.min(u, 1 - u) : u
    const changed = swap >= WAVE_CREST
    models.forEach((m) => (m.boat.visible = changed && m.boat === boat))
    // A crest rises across the hull before the change, then breaks into foam.
    const spread = hitPose ? .36 + .64 * smooth(swap / .044) : 1
    veil({ x: 0, z: 0 }, swap * 2.48, 2.09 * spread)
    if (b.art === 2) boat.rotation.x += 0.115
    if (b.art === 1) boat.position.y -= 0.07
    steam.children.forEach((v, i) => {
      const t = (time * 1.3 + i * 0.2) % 1
      v.position.set(0.07 * Math.sin(i + time * 6), 2.15 + 1.14 * t, 1.31 + t * t * 1.64)
      v.scale.setScalar((0.08 + 0.24 * t) * smooth((1 - t) * 3))
    })
    waves(e * (sinking ? 1 + 0.32 * down : [1, 1.25, 0.82, 1.12][b.art]), time, sinking)
    return changed
  }
}

// Pencil-blue foam, white caps and streaked droplets at the impact point.
function splash(parent) {
  const root = layer(parent),
    blue = color(0x049cd9),
    mint = color(0x53e5f4),
    cap = color(0xfffce3)
  const vertices = []
  for (let i = 0; i <= 80; i++) {
    const a = (tau * i) / 80,
      c = Math.cos(a),
      s = Math.sin(a)
    const h =
      0.28 +
      0.68 *
        Math.pow(0.5 + 0.5 * Math.sin(9 * a + 1.1 * Math.cos(4 * a)), 2) *
        (0.75 + 0.34 * Math.sin(a * 5))
    vertices.push(0.6 * c, 0, 0.6 * s, c * (0.74 + h * 0.36), h, s * (0.74 + h * 0.36))
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  const tris = []
  for (let i = 0; i < 160; i += 2) tris.push(i, i + 1, i + 2, i + 2, i + 1, i + 3)
  geometry.setIndex(tris)
  const crown = part(root, geometry, mint)
  const base = oval(root, blue, 0, 0.06, 0, 1, 0.04, 1)
  const rings = [0, 1, 2].map((i) => {
    const ring = part(root, new T.RingGeometry(0.935, 1, 56), i === 1 ? mint : cap, 0, 0.11, 0)
    ring.rotation.x = -Math.PI / 2
    return ring
  })
  const drops = Array.from({ length: 33 }, (_, i) =>
    oval(root, [cap, blue, mint][i % 3], 0, 0, 0, 0.1, 0.1, 0.1),
  )
  return (p, t, k) => {
    root.visible = !!p && t >= 0 && t < 0.86
    if (!root.visible) return
    root.position.set(p.x, (p.y || 0) + 0.028, p.z)
    root.scale.setScalar(k)
    const h = Math.max(0, Math.sin(Math.PI * Math.min(t / 0.55, 1)))
    crown.scale.set(0.48 + t * 1.9, 1.72 * h, 0.48 + t * 1.9)
    crown.visible = h > 0.01
    base.scale.set(1 + 1.2 * t, 0.042, 1 + 1.2 * t)
    base.visible = t < 0.51
    rings.forEach((o, i) => {
      const u = (t - i * 0.075) / 0.66
      o.visible = u >= 0 && u < 1
      o.scale.setScalar(0.42 + Math.sqrt(Math.max(0, u)) * (2.1 - i * 0.32))
    })
    drops.forEach((o, i) => {
      const a = i * 2.4,
        v = 3.2 + Math.sin(i * 3.68) * 1.61,
        up = 4.92 + Math.cos(i * 7.4) * 2.63
      const y = t * (up - 10.3 * t)
      o.visible = y >= 0
      o.position.set(Math.cos(a) * (0.33 + t * v), 0.11 + y, Math.sin(a) * (0.33 + t * v))
      const s = 0.085 + 0.034 * Math.cos(4 * i)
      o.scale.set(s, s * 1.87, s)
      o.rotation.set(0.56 * Math.sin(a), 0, -0.56 * Math.cos(a))
    })
  }
}
function starGeometry(n, inside, outer) {
  const shape = new T.Shape()
  for (let i = 0; i < n * 2; i++) {
    const a = (Math.PI * i) / n,
      r = i % 2 ? inside : outer
    shape[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r)
  }
  shape.closePath()
  return new T.ShapeGeometry(shape)
}
export function comic(scene) {
  const waterHit = splash(scene),
    sunk = splash(scene),
    root = layer(scene)
  const star = starGeometry(5, 0.45, 1),
    flash = starGeometry(11, 0.58, 1)
  const fill = [color(0xffcd26), color(0xff6531), color(white), color(0x73ecff)]
  const line = color(ink)
  function sticker(geo, mat) {
    const s = layer(root)
    part(s, geo, line).scale.setScalar(1.17)
    part(s, geo, mat, 0, 0, 0.027)
    return s
  }
  const sun = sticker(flash, fill[1])
  part(sun, flash, fill[0], 0, 0, 0.057).scale.setScalar(0.79)
  part(sun, flash, fill[2], 0, 0, 0.085).scale.setScalar(0.55)
  const stars = Array.from({ length: 17 }, (_, i) => sticker(star, fill[i % 4]))
  const mist = Array.from({ length: 9 }, () => oval(root, fill[2], 0, 0, 0, 0.14, 0.14, 0.14))
  return (f, cam) => {
    const r = f?.result, burst = impactBurst(f)
    const t = burst?.age ?? 9
    const desk = r?.part === 'desk'
    waterHit(desk ? r.hit : null, t, r?.damage ? 1.04 : 0.81)
    sunk(f?.sinking ? f.target : null, (f?.sinkAge || 0) - 0.76, 1.75)
    root.visible = !!burst && !desk && r.part !== 'gap' && t < 0.86
    if (!root.visible) return
    root.position.copy(r.hit)
    root.position.y += 0.2
    root.quaternion.copy(cam.quaternion)
    const power = clamp((burst.strength + 12) / 54, 0.44, 1.4)
    root.scale.setScalar(power)
    const pulse = smooth((0.33 - t) / 0.24)
    sun.visible = pulse > 0
    sun.scale.setScalar((1.4 + 3.35 * t) * pulse)
    sun.rotation.z = t * 0.82
    stars.forEach((o, i) => {
      const u = t / (0.64 + 0.19 * Math.cos(i * 7))
      o.visible = u < 1 && i < 7 + power * 7
      const a = i * 2.4,
        dist = 0.28 + (1 - (1 - Math.min(1, u)) ** 2) * (1.8 + 0.87 * Math.cos(i * 4.93))
      o.position.set(dist * Math.cos(a), dist * Math.sin(a) + 3.15 * u - 3.68 * u * u, 0.24)
      o.rotation.z = i + t * (i % 2 ? 6 : -6)
      o.scale.setScalar((0.16 + 0.18 * (i % 3 === 0)) * smooth((1 - u) * 2.2))
    })
    mist.forEach((o, i) => {
      const d = 0.5 + 2.6 * t,
        a = (i * tau) / 9
      o.position.set(d * Math.cos(a), d * Math.sin(a) + t, 0.03)
      o.scale.setScalar((0.26 + 0.085 * Math.cos(i * 3)) * smooth((0.56 - t) * 3))
    })
  }
}
