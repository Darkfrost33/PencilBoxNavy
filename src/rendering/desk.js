import * as T from 'three'
import * as art from '../art.js'
import { mat, tex, group, mesh, box, rod, flat, contact, silver } from './primitives.js'

function pencil(p, x, z, a, color, len = 4.3) {
  const g = group(p, x, 0.107, z)
  g.rotation.y = a
  const rodX = (r, t, h, m, px, s = 10) => {
    let o = rod(g, r, t, h, m, px, 0, 0, s)
    o.rotation.z = -Math.PI / 2
    return o
  }
  rodX(0.111, 0.111, len, color, 0, 6)
  rodX(0.006, 0.037, 0.134, 0x28252b, len / 2 + 0.412)
  rodX(0.035, 0.113, 0.36, 0xefbb71, len / 2 + 0.169, 6)
  rodX(0.118, 0.118, 0.29, silver, -len * 0.5 - 0.13)
  for (let j = 0; j < 3; j++) rodX(0.122, 0.122, 0.023, 0x776452, -len * 0.5 - 0.06 - j * 0.065)
  rodX(0.104, 0.104, 0.2, 0xde7466, -len * 0.5 - 0.35)
  box(g, len - 0.08, 0.022, 0.023, 0xffdf92, 0, 0.084, 0.053)
  for (let j = 0; j < 8; j++) box(g, 0.052, 0.01, 0.048, 0xb39146, 0.55 - j * 0.078, 0.1, 0)
  contact(g, 0, 0, len, 0.2, -0.09, 0.44)
}
function clip(p, x, z, a, color) {
  const g = group(p, x, 0.043, z)
  g.rotation.y = a
  const pts = [
    [-0.26, -0.124],
    [0.26, -0.124],
    [0.35, -0.06],
    [0.35, 0.064],
    [0.27, 0.124],
    [-0.29, 0.124],
    [-0.37, 0.05],
    [-0.34, -0.05],
    [-0.24, -0.063],
    [0.21, -0.063],
    [0.27, -0.018],
    [0.24, 0.061],
    [-0.19, 0.061],
  ]
  const path = new T.CatmullRomCurve3(pts.map(([x, z]) => new T.Vector3(x, 0, z)))
  mesh(g, new T.TubeGeometry(path, 64, 0.024, 6, false), color, 0, 0, 0)
}
export function book(p, x, z, a, kind) {
  const g = group(p, x, 0, z)
  g.rotation.y = a
  const col = [0x68b195, 0xe5dfbe, 0xc7884a][kind]
  const w = 4.38,
    d = 5.53
  box(g, w, 0.05, d, col, 0, 0.032, 0, 0.023)
  box(g, w - 0.06, 0.16, d - 0.08, 0xfbe6bd, 0, 0.123, 0, 0.04)
  box(g, w - 0.036, 0.015, d - 0.041, 0xcca67b, 0, 0.126, 0)
  box(g, w, 0.043, d, col, 0, 0.214, 0, 0.018)
  flat(
    g,
    w,
    d,
    tex('book' + kind, () => art.notebook(kind)),
    0,
    0.237,
    0,
  )
  contact(g, 0, 0, w, d)
  return g
}
function triangle(p, x, z, a) {
  const g = group(p, x, 0.06, z)
  g.rotation.y = a
  const s = new T.Shape()
  s.moveTo(0, 0)
  s.lineTo(3.5, 0)
  s.lineTo(0, 2.5)
  s.closePath()
  const hole = new T.Path()
  hole.moveTo(0.48, 0.39)
  hole.lineTo(0.48, 1.67)
  hole.lineTo(2.24, 0.39)
  hole.closePath()
  s.holes.push(hole)
  const geo = new T.ExtrudeGeometry(s, {
    depth: 0.062,
    bevelSize: 0.018,
    bevelThickness: 0.016,
    bevelSegments: 2,
  })
  const t = mesh(g, geo, mat('set', 0x45afa2, { transparent: true, opacity: 0.66, roughness: 0.22 }), 0, 0, 0)
  t.rotation.x = -Math.PI / 2
  for (let i = 0; i < 64; i++)
    box(g, 0.011, 0.006, i % 5 ? 0.085 : 0.17, 0x125351, 0.12 + i * 0.05, 0.086, -0.09)
}
export function desk(scene) {
  const g = group(scene)
  const plank = tex('wood', art.wood, { color: 0xe4d7d2, roughness: 0.69 })
  plank.map.wrapS = plank.map.wrapT = T.MirroredRepeatWrapping
  plank.map.repeat.set(6.45, 6.45)
  flat(g, 140, 93.33, plank, 0, 0, 0)
  flat(g, 23.04, 15.36, tex('sketches', art.sketches, { transparent: true, opacity: 0.14, depthWrite: false }), 0, 0.006, 0)
  book(g, -8.21, -5.44, 0.28, 2)
  book(g, -8.26, -5.68, 0.34, 0).position.y = 0.26
  book(g, 8.97, 4.36, -0.34, 2)
  book(g, 8.4, 4.25, -0.28, 1).position.y = 0.258
  book(g, 8.04, -7.61, -0.27, 1)
  triangle(g, 7.74, 0.35, 0.37)
  pencil(g, -7.62, 1.19, -1.1, 0xffaf0b, 4.55)
  pencil(g, -8.02, 1.95, -1.19, 0x178072, 4.18)
  pencil(g, 6.64, -5.56, 2.92, 0xc93c25, 4.24)
  pencil(g, 7.09, 4.9, 1.17, 0x19498e, 3.87)
  clip(g, -4.96, -3.37, -0.32, silver)
  clip(g, -5.37, -2.94, 0.69, 0xc3371f)
  clip(g, 5.56, 2.98, -0.84, 0x27618b)
  clip(g, 6.14, 3.18, 0.3, silver)
  // Pencil shavings and graphite flecks
  const f = art.random(12)
  for (let i = 0; i < 6; i++) {
    const x = -6.18 + f() * 0.72,
      z = 3.44 + f() * 0.96
    const sh = group(g, x, 0.045, z)
    sh.rotation.y = f() * 6
    const r = 0.12 + f() * 0.16
    for (const [w, h, col] of [
      [0.54, 0.97, 0xeab071],
      [0.97, 1.13, i % 2 ? 0x1d7571 : 0xf7a311],
    ]) {
      const curl = mesh(
        sh,
        new T.RingGeometry(w * r, h * r, 14, 1, 0, 1.96),
        mat('shav' + col, col, { side: T.DoubleSide }),
        0,
        0,
        0,
      )
      curl.rotation.x = -1.19
    }
    box(g, 0.034, 0.025, 0.056, 0x4e3426, x + f() * 0.46, 0.02, z)
  }
  g.scale.setScalar(1.79)
  return g
}
