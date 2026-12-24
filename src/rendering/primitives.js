import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import * as art from '../art.js'
import { trayLoop } from '../case-shape.js'

const materials = new Map(),
  shapes = new Map()
export function mat(key, color, opts = {}) {
  if (!materials.has(key)) materials.set(key, new T.MeshStandardMaterial({ color, ...opts }))
  return materials.get(key)
}
export function tex(key, fn, opts = {}) {
  if (!materials.has(key)) mat(key, 0xffffff, { map: fn(), ...opts })
  return materials.get(key)
}
export function group(parent, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  g.position.set(x, y, z)
  parent.add(g)
  return g
}
export function mesh(parent, geo, m, x, y, z, shadow = true) {
  const obj = new T.Mesh(geo, m.isMaterial ? m : mat(m, m))
  obj.position.set(x, y, z)
  obj.castShadow = shadow
  obj.receiveShadow = true
  parent.add(obj)
  return obj
}
export function box(p, w, h, d, m, x, y, z, r = 0) {
  const key = [w, h, d, r].join('/')
  if (!shapes.has(key))
    shapes.set(key, r ? new RoundedBoxGeometry(w, h, d, 2, r) : new T.BoxGeometry(w, h, d))
  return mesh(p, shapes.get(key), m, x, y, z)
}
export function rod(p, r0, r1, h, m, x, y, z, seg = 16) {
  const key = ['rod', r0, r1, h, seg].join('/')
  if (!shapes.has(key)) shapes.set(key, new T.CylinderGeometry(r0, r1, h, seg))
  return mesh(p, shapes.get(key), m, x, y, z)
}
export function flat(p, w, d, m, x, y, z, r = 0) {
  const key = ['face', w, d, r].join('/')
  if (!shapes.has(key)) {
    let geo
    if (r) {
      const s = trayLoop(new T.Shape(), w, d, r)
      geo = new T.ShapeGeometry(s, 6)
      const { position, uv } = geo.attributes
      for (let i = 0; i < position.count; i++)
        uv.setXY(i, position.getX(i) / w + 0.5, position.getY(i) / d + 0.5)
    } else geo = new T.PlaneGeometry(w, d)
    shapes.set(key, geo)
  }
  const obj = mesh(p, shapes.get(key), m, x, y, z, false)
  obj.rotation.x = -Math.PI / 2
  return obj
}
export function contact(p, x, z, w, d, y = 0.014, opacity = 0.6) {
  const key = 'contact' + opacity
  if (!materials.has(key)) {
    const map = art.paint(
      256,
      128,
      (c) => {
        c.filter = 'blur(10px)'
        c.fillStyle = '#371202'
        c.beginPath()
        c.roundRect(22, 18, 212, 92, 20)
        c.fill()
      },
      true,
    )
    materials.set(key, new T.MeshBasicMaterial({ map, transparent: true, opacity, depthWrite: false }))
  }
  return flat(p, w * 1.26, d * 1.47, materials.get(key), x, y, z)
}
export const silver = mat('steel', 0xc4c1a9, { metalness: 0.34, roughness: 0.31 }),
  cream = 0xfff1ca
// Closed-loop extrusions create hollow walls and rolled rims, with a separate recessed floor.
export function shell(p, w, d, r, thickness, y, height, m) {
  const key = ['shell', w, d, r, thickness, height].join('/')
  if (!shapes.has(key)) {
    const form = trayLoop(new T.Shape(), w, d, r)
    if (thickness) form.holes.push(trayLoop(new T.Path(), w, d, r, thickness))
    const geo = new T.ExtrudeGeometry(form, {
      depth: height,
      curveSegments: 5,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 2,
    })
    geo.rotateX(-Math.PI * 0.5)
    shapes.set(key, geo)
  }
  return mesh(p, shapes.get(key), m, 0, y, 0)
}
export { shapes }
