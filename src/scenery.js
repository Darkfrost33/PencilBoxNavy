// The two halves of each printed surface share their parent's UV scale.
// Keep the dark gap open all the way down to the classroom floor.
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
  return (map) => {
    stage.clear()
    for (const half of halves.values()) half.visible = false
    tops.forEach((o) => (o.visible = !map.gap))
    if (map.gap) channel(map.gap).visible = true
    for (const b of map.blocks) {
      const parent = group(stage, b.x, 0, b.z)
      if (b.kind === 'books') books(parent, b)
      else tower(parent, b)
    }
  }
}
