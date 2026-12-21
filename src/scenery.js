// The two halves of each printed surface share their parent's UV scale.
// Keep the dark gap open all the way down to the classroom floor.
import { corners, faces } from './grounds.js'
import * as T from 'three'
export function scenery(scene, desk, { group, box, rod, flat, mesh, book }) {
  const stage = group(scene)
  const tops = desk.children.slice(0, 3)
  const pages = [0x297ea2, 0xc35042, 0x268269, 0xe4a334]
  const halves = new Map()
  function channel(gap) {
    if (halves.has(gap)) return halves.get(gap)
    const pair = group(scene)
    for (const k of [-1, 1]) {
      for (const top of tops) {
        const { width, height } = top.geometry.parameters
        const total = width * desk.scale.x
        const portion = (total - gap) / 2
        const geo = new T.PlaneGeometry(portion, height * desk.scale.z)
        const uv = geo.attributes.uv
        for (let j = 0; j < uv.count; j++)
          uv.setX(j, (k > 0 ? 1 - portion / total : 0) + (uv.getX(j) * portion) / total)
        mesh(
          pair,
          geo,
          top.material,
          (k * (gap + portion)) / 2,
          top.position.y * desk.scale.y,
          0,
          false,
        ).rotation.x = -Math.PI / 2
      }
      box(pair, 1.4, 0.69, 60, 0x784225, k * (gap / 2 + 0.7), -0.368, 0, 0.06)
      box(pair, 0.22, 0.12, 60, 0xebac61, k * (gap / 2 + 0.092), -0.059, 0, 0.036)
      box(pair, 0.41, 2.63, 60, 0x374553, k * (gap / 2 + 0.55), -1.9, 0)
      for (let z = -12; z < 13; z += 3.1)
        rod(pair, 0.058, 0.058, 0.04, 0x593323, k * (gap / 2 + 0.166), 0.01, z, 12)
    }
    flat(pair, 45, 65, 0x24445a, 0, -3.05, 0)
    for (let z = -18; z < 18; z += 4.8) box(pair, 16, 0.02, 0.042, 0x597378, 0, -3, z)
    halves.set(gap, pair)
    return pair
  }
  function books(p, { w, d, h }) {
    const n = Math.max(3, Math.round(h / 0.54))
    for (let i = 0; i < n; i++) {
      const node = group(p, 0, (i * h) / n, 0)
      const step = h / n
      node.rotation.y = 0.047 * Math.sin(i * 2.5)
      box(node, w, 0.056, d, pages[i % 4], 0, 0.032, 0, 0.02)
      box(node, w - 0.086, step - 0.105, d - 0.067, 0xffebbc, 0, step / 2, 0, 0.035)
      for (const y of [0.36, 0.66]) box(node, w - 0.076, 0.017, d - 0.06, 0xcbac83, 0, step * y, 0)
      box(node, w, 0.06, d, pages[i % 4], 0, step - 0.032, 0, 0.016)
      box(node, 0.155, step, d, pages[i % 4], -w / 2 + 0.06, step / 2, 0, 0.054)
      for (const z of [-0.34, 0.34])
        box(node, 0.19, step * 0.85, 0.091, 0xffd16b, -w / 2 + 0.06, step / 2, z * d)
      if (i === n - 1) {
        const cover = book(node, 0, 0, 0, 0)
        cover.scale.set(w / 4.38, 0.31, d / 5.53)
        cover.position.y = step - 0.055
      }
      if (i % 3 === 1) box(node, 0.34, 0.032, 0.62, pages[(i + 1) % 4], 0.38, step - 0.144, d / 2, 0.014)
    }
  }
  function tower(p, { h, w }) {
    const cup = h * 0.62
    box(p, w, cup, w, 0x235e75, 0, cup / 2, 0, 0.16)
    box(p, w - 0.22, 0.09, w - 0.22, 0x172c39, 0, cup, 0, 0.05)
    for (const y of [0.19, cup * 0.87]) box(p, w + 0.03, 0.17, w + 0.03, 0xfbc352, 0, y, 0, 0.073)
    for (const side of [-1, 1]) {
      box(p, 1.2, 0.72, 0.045, 0xffebc0, 0, 1.68, (side * w) / 2, 0.02)
      for (const y of [1.47, 1.66, 1.84]) box(p, 0.9, 0.029, 0.032, 0x617f87, 0, y, side * (w / 2 + 0.029))
    }
    for (let i = 0; i < 9; i++) {
      const height = h - (i % 4) * 0.29 - cup
      const g = group(p, ((i % 3) - 1) * 0.51, cup, (Math.floor(i / 3) - 1) * 0.5)
      g.rotation.z = (1 - (i % 3)) * 0.105
      rod(
        g,
        0.193,
        0.193,
        height - 0.43,
        [0xe65937, 0xffbe29, 0x359a84, 0xf78150, 0x3f88bc][i % 5],
        0,
        (height - 0.43) / 2,
        0,
        6,
      )
      rod(g, 0.051, 0.19, 0.32, 0xffd998, 0, height - 0.27, 0, 6)
      rod(g, 0.012, 0.055, 0.12, 0x263045, 0, height - 0.06, 0, 6)
    }
  }
  const cache = new Map()
  function hill(p, spec) {
    const { w, d, h, slope, cover } = spec
    if (!cache.has(spec)) {
      const verts = corners(spec).flat()
      const geo = new T.BufferGeometry()
      geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
      geo.setIndex(faces.flatMap(([a, b, c, d]) => [a, b, c, a, c, d]))
      const geometry = geo.toNonIndexed()
      geometry.computeVertexNormals()
      cache.set(spec, geometry)
    }
    mesh(p, cache.get(spec), 0xffedba, 0, 0, 0)
    // Page contours follow each incline, with a coloured edge and cover on top.
    const tint = [0x2b947e, 0xda5040, 0xf6a12a][cover]
    for (let k = 0; k < 9; k++) {
      const r = k / 9
      const a = w - 2 * r * slope,
        b = d - 2 * r * slope
      for (const j of [-1, 1]) {
        const color = k ? 0xd4ac71 : tint
        box(p, a, k ? 0.018 : 0.086, 0.037, color, 0, h * r + 0.027, (j * b) / 2)
        box(p, 0.037, k ? 0.018 : 0.086, b, color, (j * a) / 2, h * r + 0.027, 0)
      }
    }
    // Printed chevrons lie flush against the sloping paper on all four sides.
    for (let j = 0; j < 4; j++) {
      const edge = group(p)
      edge.rotation.y = (j * Math.PI) / 2
      const arrows = group(edge, 0, h / 2, (j % 2 ? w : d) / 2 - slope / 2)
      arrows.rotation.x = Math.atan2(h, slope)
      const size = Math.min(1, slope / 2)
      arrows.scale.setScalar(size)
      for (const offset of [-0.28, 0.26])
        for (const side of [-1, 1]) {
          box(arrows, 0.62, 0.042, 0.18, tint, side * 0.25, 0.063, offset).rotation.y = -side * 0.56
        }
    }
    const top = book(p, 0, 0, 0, cover)
    top.scale.set((w - slope * 2) / 4.38, 0.42, (d - slope * 2) / 5.53)
    top.position.y = h - 0.085
  }
  function crossing({ half, length, h }) {
    box(stage, length, h, 2 * half, 0xffbd36, 0, h / 2, 0, 0.08)
    for (let j = -1; j <= 1; j++) {
      box(stage, length - 0.08, 0.045, 0.08, 0x9d5418, 0, h, j * (half - 0.11))
      for (let n = -24; n <= 24; n++) {
        const len = n % 5 ? 0.29 : 0.67
        box(
          stage,
          0.036,
          0.028,
          len,
          0x5c3b26,
          n * 0.212,
          h + 0.007,
          j * half + (j === 1 ? -1 : 1) * (len / 2 + 0.15),
        )
      }
    }
    for (const j of [-1, 1]) {
      box(stage, length - 0.56, 0.015, 1.02, 0xffdb74, 0, h + 0.01, j * 1.68)
      for (let n = -3; n < 4; n++)
        for (const k of [-1, 1])
          box(stage, 0.41, 0.023, 0.115, 0xd18124, n * 1.12, h + 0.023, j * 1.68 + k * 0.12).rotation.y =
            k * j * 0.71
    }
  }
  function goal(p, { kind, w, d, h }) {
    if (kind === 'post') {
      box(p, w, h, d, 0xf25135, 0, h / 2, 0, 0.08)
      for (let j = 0; j < 5; j++) box(p, w + 0.018, 0.43, d + 0.018, 0xffffdf, 0, j * 0.95 + 0.45, 0, 0.08)
      box(p, w + 0.14, 0.17, d + 0.14, 0x254b68, 0, h, 0, 0.046)
    } else {
      box(p, w, h, d, 0xffc635, 0, h / 2, 0, 0.052)
      for (let j = -15; j <= 15; j++) {
        const len = j % 5 ? 0.32 : 0.78
        box(p, len, 0.018, 0.04, 0x84411d, -w / 2 + len / 2, h + 0.004, j * 0.21)
        for (let k of [-1, 1]) box(p, 0.028, len, 0.04, 0x743418, (k * w) / 2, h - len / 2, j * 0.21)
      }
    }
  }
  function loose(o) {
    const p = group(stage, o.x, o.y, o.z)
    if (o.kind === 'gum') {
      box(p, o.w, o.h, o.d, 0xfff4de, 0, 0, 0, 0.13)
      box(p, o.w + 0.016, o.h + 0.026, o.d * 0.66, 0xfc4431, 0, 0, 0, 0.064)
      for (let k of [-1, 1]) box(p, o.w + 0.024, o.h + 0.04, 0.066, 0x263550, 0, 0, k * 0.46, 0.034)
    } else {
      const barrel = group(p)
      barrel.rotation.x = Math.PI / 2
      rod(barrel, 0.36, 0.36, 2.14, 0xf04c2e, 0, 0, 0, 6)
      rod(barrel, 0.36, 0.08, 0.54, 0xffcc83, 0, -1.34, 0, 6)
      rod(barrel, 0.095, 0.02, 0.16, 0x172b47, 0, -1.66, 0, 6)
      rod(barrel, 0.37, 0.37, 0.33, 0x30405c, 0, 1.2, 0, 10)
      rod(barrel, 0.33, 0.33, 0.37, 0xfc8b73, 0, 1.53, 0)
      for (const z of [-0.85, 0.85]) rod(barrel, 0.364, 0.364, 0.084, 0xffcc40, 0, z, 0, 6)
    }
    const star = group(p, 0, o.h / 2 + 0.044, 0)
    star.rotation.x = 0.34
    const badge = (radius, color, y) => {
      const shape = new T.Shape()
      for (let j = 0; j < 10; j++) {
        const a = (j * Math.PI) / 5,
          r = radius * (j % 2 ? 0.49 : 1)
        shape[j ? 'lineTo' : 'moveTo'](r * Math.sin(a), r * Math.cos(a))
      }
      if (!cache.has(radius)) cache.set(radius, new T.ShapeGeometry(shape))
      mesh(star, cache.get(radius), color, 0, y, 0).rotation.x = -Math.PI / 2
    }
    badge(0.57, 0x172f4c, 0)
    badge(0.46, 0xffed37, 0.022)
    return p
  }
  return (map, props) => {
    stage.clear()
    for (const half of halves.values()) half.visible = false
    tops.forEach((o) => (o.visible = !map.gap))
    if (map.gap) channel(map.gap).visible = true
    for (const h of map.hills || []) hill(group(stage, h.x, 0, h.z), h)
    if (map.bridge) crossing(map.bridge)
    for (const b of map.blocks) {
      const parent = group(stage, b.x, b.base || 0, b.z)
      if (b.kind === 'books') books(parent, b)
      else if (b.kind === 'tower') tower(parent, b)
      else goal(parent, b)
    }
    const pieces = props.map(loose)
    return (f) =>
      pieces.forEach((p, i) => {
        const live = f?.relay?.id === i
        p.visible = !props[i].spent && !(live && f.result && f.elapsed - f.impactTime > 0.44)
        if (live) {
          p.position.copy(f.relay.body.position)
          p.quaternion.copy(f.relay.body.quaternion)
        }
      })
  }
}
