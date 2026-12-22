// The two halves of each printed surface share their parent's UV scale.
// Keep the dark gap open all the way down to the classroom floor.
import { arenaRadius, wind } from './grounds.js'
import { atlasTable, whirlpoolFace } from './arena-art.js'
import { grandstand } from './grandstand.js'
import { championshipRim } from './tournament.js'
import * as T from 'three'
export function scenery(scene, desk, { group, box, rod, flat, mesh, book }) {
  const stage = group(scene)
  const tops = desk.children.slice(0, 2)
  const margin = desk.children.slice(2).map((o) => ({ o, x: o.position.x, z: o.position.z }))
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
  // Each drawing is printed once. The ink bends with the surface of the paper.
  function drawing(cover) {
    const page = document.createElement('canvas')
    page.width = 768
    page.height = 768
    const c = page.getContext('2d')
    const ink = ['#136884', '#9b4132', '#4e5297'][cover]
    c.fillStyle = ['#bde4db', '#ffe5a9', '#d3d9f8'][cover]
    c.fillRect(0, 0, 768, 768)
    c.lineWidth = 2
    c.strokeStyle = ink + '42'
    for (let n = 0; n < 768; n += 32) {
      c.beginPath()
      c.moveTo(n, 0)
      c.lineTo(n, 768)
      c.moveTo(0, n)
      c.lineTo(768, n)
      c.stroke()
    }
    c.lineJoin = c.lineCap = 'round'
    c.strokeStyle = ink
    const shade = c.createLinearGradient(0, 0, 768, 70)
    for (const [n, color] of [
      [0, '#32515f32'],
      [0.39, '#ffffff44'],
      [0.55, '#fffef237'],
      [1, '#1f354952'],
    ])
      shade.addColorStop(n, color)
    c.fillStyle = shade
    c.fillRect(0, 0, 768, 768)
    c.lineWidth = 6
    c.strokeRect(12, 12, 744, 744)
    c.lineWidth = 2
    c.strokeRect(23, 23, 722, 722)
    const stroke = (path, fill) => {
      const line = new Path2D(path)
      if (fill) {
        c.fillStyle = fill
        c.fill(line)
      }
      c.stroke(line)
    }
    for (let i = 0; i < 3; i++) {
      c.lineWidth = 5 - i
      let path = 'M50 ' + (571 + i * 37)
      for (let j = 0; j < 8; j++) path += ' q41 42 83 0'
      stroke(path)
    }
    c.lineWidth = 8
    c.translate(380, 352)
    c.rotate(-0.14)
    if (cover === 0) {
      stroke('M-216 48 L219 48 L148 133 L-138 133 Z', '#fdf2c5')
      stroke('M-23 16 V-192 L-171 16 Z', '#fffdf0')
      stroke('M12 16 V-128 L146 16 Z', '#ff7657')
      stroke('M-23 -196 L85 -168 L-23 -138 Z', '#ffde54')
    } else if (cover === 1) {
      stroke('M-230 10 L230 -153 L-14 167 L-63 63 Z', '#fff9df')
      stroke('M-63 63 L230 -153 L-95 130 Z', '#ff8951')
      c.setLineDash([16, 17])
      stroke('M-150 125 Q-302 70 -315 230')
      c.setLineDash([])
    } else {
      stroke('M-212 -38 Q0 -100 212 -38 Q34 150 -212 -38 Z', '#fffdf2')
      stroke('M-140 -121 Q0 21 140 -121 Q0 -163 -140 -121 Z', '#ffb051')
      stroke('M0 -18 L37 67 L129 67 L54 118 L82 202 L0 150 L-76 202 L-52 118 L-127 67 L-39 67 Z', '#ffda65')
    }
    for (const [x, y, k] of [
      [-253, -175, 0.9],
      [204, 140, 0.6],
      [169, -190, 0.53],
    ]) {
      c.save()
      c.translate(x, y)
      c.scale(k, k)
      stroke('M-6 -39 Q0 -4 35 0 Q0 3 -4 42 Q-9 3 -41 -1 Q-10 -5 -6 -39', '#fff9bf')
      c.restore()
    }
    const map = new T.CanvasTexture(page)
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 4
    return new T.MeshStandardMaterial({ map, side: T.DoubleSide })
  }
  function hill(p, spec) {
    const { grid, w, d, cover, cell } = spec
    if (!cache.has(spec)) {
      const verts = [],
        uv = [],
        tri = []
      const nz = grid[0].length
      grid.forEach((row, i) =>
        row.forEach((y, j) => {
          const k = i * nz + j
          verts.push(i * cell - w / 2, y + 0.033, d / 2 - j * cell)
          uv.push(i / (grid.length - 1), j / (nz - 1))
          if (i < grid.length - 1 && j < nz - 1) tri.push(k, k + nz, k + 1, k + 1, k + nz, k + nz + 1)
        }),
      )
      const geo = new T.BufferGeometry()
      geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
      geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
      geo.setIndex(tri)
      geo.computeVertexNormals()
      cache.set(spec, geo)
    }
    const key = 'paper' + cover
    if (!cache.has(key)) cache.set(key, drawing(cover))
    mesh(p, cache.get(spec), cache.get(key), 0, 0, 0)
    for (const s of [-1, 1]) {
      const tape = box(p, 0.41, 0.022, 0.9, 0xffefbe, s * (w / 2 - 0.04), 0.058, s * (d / 2 - 0.36))
      tape.rotation.y = -0.63
    }
  }
  function blackboard(p, { d, h }) {
    box(p, 0.38, h - 0.51, d, 0xad6934, 0, h / 2 + 0.23, 0, 0.05)
    for (const k of [-1, 1]) {
      box(p, 0.04, h - 0.83, d - 0.32, 0x245c52, k * 0.2, h / 2 + 0.24, 0)
      box(p, 0.97, 0.5, 0.36, 0x754b31, 0, 0.25, k * (d * 0.4), 0.04)
      box(p, 0.39, 0.14, d - 0.25, 0xd9974e, k * 0.36, 0.81, 0, 0.035)
      for (let i = 0; i < 3; i++)
        rod(p, 0.069, 0.069, 0.78, [0xffe961, 0xffffff, 0xff9383][i], k * 0.36, 0.95, i - 1, 10).rotation.x =
          Math.PI / 2
      for (let i = -2; i <= 2; i++)
        box(p, 0.024, 0.79, 0.069, 0xebe7bd, k * 0.232, 2.41, i * 0.51).rotation.x = i === 2 ? 1.35 : 0.12
      box(p, 0.029, 0.071, 1.8, 0xffefc6, k * 0.235, 2.38, -0.26).rotation.x = -0.2
      box(p, 0.03, 0.042, 2.63, 0xb1e4cb, k * 0.23, 1.71, 0.12)
    }
  }
  function pinwheel(p) {
    box(p, 1.58, 0.64, 1.62, 0xe35342, 0, 0.32, 0, 0.11)
    box(p, 1.6, 0.24, 1.63, 0xffedac, 0, 0.36, 0, 0.07)
    rod(p, 0.135, 0.135, 2.51, 0xf49431, 0, 1.68, 0, 6)
    const rotor = group(p, 0, 2.64, 0.24)
    rotor.rotation.x = -0.48
    const blades = group(rotor)
    for (let i = 0; i < 4; i++) {
      const hub = group(blades)
      hub.rotation.z = (i * Math.PI) / 2
      const key = 'wing'
      if (!cache.has(key)) {
        const s = new T.Shape()
        s.moveTo(0, 0)
        s.lineTo(-0.39, 0.93)
        s.lineTo(0.49, 0.77)
        s.lineTo(0, 0)
        cache.set(key, new T.ShapeGeometry(s))
      }
      const wing = mesh(hub, cache.get(key), [0xff634a, 0x53bec9, 0xffd449, 0xf9f8d5][i], 0, 0, 0)
      wing.rotation.y = 0.24
      wing.material.side = T.DoubleSide
    }
    rod(rotor, 0.18, 0.18, 0.24, 0xffdb47, 0, 0, 0.08).rotation.x = Math.PI / 2
    const flag = group(p, 0, 0.035, -2.09)
    box(flag, 0.145, 0.04, 1.4, 0xffefbe, 0, 0, 0)
    for (let k of [-1, 1]) box(flag, 0.13, 0.04, 0.76, 0xffefbe, k * 0.22, 0, 0.41).rotation.y = -k * 0.72
    return (g, time) => {
      blades.rotation.z = time * wind(g)
      flag.rotation.y = wind(g) > 0 ? 0 : Math.PI
    }
  }
  function pier(p, { w, d, h }) {
    const axis = group(p)
    if (w > d) axis.rotation.y = Math.PI / 2
    const len = Math.max(w, d)
    const n = Math.ceil(len / 2.6)
    for (let i = 0; i < n; i++) {
      const node = group(axis, 0, 0, len * ((i + 0.5) / n - 0.5))
      box(node, 1.24, h, len / n - 0.04, 0x21556c, 0, h / 2, 0, 0.07)
      box(node, 1.25, 0.35, len / n - 0.013, 0xf1b23b, 0, 0.63, 0, 0.04)
      box(node, 1.12, 0.042, len / n - 0.14, 0xfff1be, 0, h, 0)
      for (const k of [-1, 1]) {
        rod(
          node,
          0.158,
          0.18,
          len / n - 0.44,
          k > 0 ? 0xf39b82 : 0xfbf5e8,
          k * 0.23,
          h + 0.16,
          0,
          12,
        ).rotation.x = Math.PI / 2
      }
      rod(node, 0.22, 0.26, 0.26, 0x3b4c50, 0, h + 0.1, len / (2 * n) - 0.19)
      rod(node, 0.24, 0.24, 0.08, 0xffbc32, 0, h + 0.23, len / (2 * n) - 0.19)
    }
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
  // Painted tabletop pieces. The base of each piece fills its movement
  // footprint and the top reaches exactly the height used by the shot solver.
  function island(p, { w, d, h }) {
    box(p, w, 0.14 * h, d, 0x126283, 0, 0.07 * h, 0, 0.26)
    const shelf = (x, z, low, high, a, b, taper, color, facets = 10) => {
      const y = (low + high) / 2
      const piece = rod(p, taper, 1, high - low, color, x * w, y * h, z * d, facets)
      piece.scale.set(a * w, h, b * d)
    }
    shelf(0, 0, 0.13, 0.2, 0.5, 0.5, 0.98, 0x8af0e8)
    shelf(0, 0, 0.2, 0.33, 0.47, 0.47, 0.92, 0xffcf6d)
    shelf(-0.03, -0.035, 0.33, 0.43, 0.375, 0.37, 0.92, 0x87ca4d)
    shelf(-0.13, -0.13, 0.43, 0.91, 0.225, 0.24, 0.32, 0x267e60, 7)
    shelf(-0.13, -0.13, 0.84, 1, 0.10, 0.107, 0.23, 0xfff3bc, 7)
    shelf(0.14, -0.16, 0.42, 0.80, 0.16, 0.17, 0.25, 0x39914f, 6)
    for (const [x, z, s] of [[0.16, 0.14, 1], [-0.21, 0.15, 0.72]]) {
      const palm = group(p, x * w, h * 0.42, z * d)
      palm.scale.set(s, s, s)
      rod(palm, 0.105, 0.16, 1.19, 0x9f5724, 0, 0.56, 0, 6)
      for (let j = 0; j < 5; j++) {
        const leaf = group(palm, 0, 1.17, 0)
        leaf.rotation.y = j * Math.PI * 0.4
        rod(leaf, 0.04, 0.254, 0.88, j % 2 ? 0x0e785f : 0x22a86e, 0.33, -0.06, 0, 5)
          .rotation.z = -1.83
      }
    }
  }
  function reef(p, { w, h, d }) {
    const r = Math.min(w, d)
    box(p, w, h * 0.25, d, 0x184565, 0, h * 0.125, 0, 0.11 * r)
    box(p, w, h * 0.06, d, 0x90e9ef, 0, h * 0.24, 0, 0.02 * r)
    const n = Math.max(2, Math.ceil(w / (1.65 * d)))
    for (let j = 0; j < n; j++) {
      const height = j === Math.floor(n / 2) ? h : h * (j % 2 ? 0.89 : 0.7)
      const x = (j + 0.5) * w / n - w / 2
      const column = group(p, x, 0.22 * h, j % 2 ? -0.06 * d : 0.06 * d)
      column.scale.set(w / n, height - h * 0.22, d * 0.88)
      rod(column, 0.36, 0.5, 0.85, j % 2 ? 0x566783 : 0x34506e, 0, 0.425, 0, 6)
      rod(column, 0.145, 0.36, 0.15, 0x93b6bc, 0, 0.925, 0, 6)
    }
  }
  function beacon(p, { w, h }) {
    const navy = 0x193b58, red = 0xec422c, ivory = 0xfff8d9
    const band = (lo, hi, bottom, top, color) =>
      rod(p, w * top, w * bottom, h * (hi - lo), color, 0, h * (lo + hi) / 2, 0, 12)
    box(p, w, h * 0.12, w, navy, 0, h * 0.06, 0, w * 0.14)
    band(0.10, 0.18, 0.5, 0.42, 0x97b7b9)
    for (let i = 0; i < 5; i++)
      band(0.18 + i * 0.1, 0.28 + i * 0.1, 0.42 - i * 0.03, 0.39 - i * 0.03, i % 2 ? ivory : red)
    for (const k of [-1, 1]) {
      box(p, w * 0.12, h * 0.07, 0.11, navy, 0, h * 0.43, k * w * 0.35, 0.046)
      box(p, w * 0.18, h * 0.13, 0.13, navy, 0, h * 0.245, k * w * 0.4, 0.05)
    }
    band(0.68, 0.736, 0.46, 0.46, navy)
    band(0.736, 0.866, 0.29, 0.29, 0xffd13b)
    for (const x of [-1, 1]) for (const z of [-1, 1])
      rod(p, 0.062, 0.062, h * 0.14, navy, x * w * 0.218, h * 0.8, z * w * 0.218, 5)
    band(0.866, 0.902, 0.4, 0.4, ivory)
    band(0.902, 0.98, 0.41, 0.066, red)
    band(0.98, 1, 0.07, 0.055, navy)
  }
  function whirlpool(o) {
    if (!cache.has('eddy')) cache.set('eddy', new T.MeshBasicMaterial({ map: whirlpoolFace() }))
    const p = group(stage, o.x, 0, o.z)
    rod(p, o.w / 2, o.w / 2, o.h, 0x165896, 0, o.h / 2, 0, 40)
    const face = flat(p, o.w, o.d, cache.get('eddy'), 0, o.h + 0.016, 0, o.w * 0.5)
    return face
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
    const scale = map.scale || 1
    const atlas = !!map.arena
    desk.visible = !atlas
    let honours
    if (atlas) {
      const key = 'atlas/' + scale
      if (!cache.has(key)) {
        const radius = arenaRadius(scale), table = atlasTable(scale)
        table.add(championshipRim(radius), grandstand(radius))
        cache.set(key, table)
      }
      const table = cache.get(key)
      honours = table.getObjectByName('honours')
      stage.add(table)
    }
    for (const { o, x, z } of margin) o.position.set(x * scale, o.position.y, z * scale)
    for (const half of halves.values()) half.visible = false
    tops.forEach((o) => (o.visible = !map.gap))
    if (map.gap) channel(map.gap).visible = true
    for (const h of map.hills || []) hill(group(stage, h.x, 0, h.z), h)
    if (map.bridge) crossing(map.bridge)
    let spin, docks, sinkAt
    for (const b of map.blocks) {
      if (b.kind === 'dock') {
        docks ??= group(stage)
        pier(group(docks, b.x, b.base || 0, b.z), b)
        continue
      }
      const parent = group(stage, b.x, b.base || 0, b.z)
      if (b.kind === 'island') island(parent, b)
      else if (b.kind === 'reef') reef(parent, b)
      else if (b.kind === 'beacon') beacon(parent, b)
      else if (b.kind === 'books') books(parent, b)
      else if (b.kind === 'tower') tower(parent, b)
      else if (b.kind === 'board') {
        parent.rotation.y = Math.PI / 2
        blackboard(parent, { ...b, d: b.w })
      } else if (b.kind === 'fan') spin = pinwheel(parent)
      else goal(parent, b)
    }
    const pieces = props.map((o) => o.kind === 'whirlpool' ? whirlpool(o) : loose(o))
    return (f, g, time, reduced, yaw = 0) => {
      if (honours) honours.rotation.y = yaw
      spin?.(g, time)
      pieces.forEach((p, i) => {
        if (props[i].fixed) {
          p.rotation.z = reduced ? 0 : -time * 0.46
          return
        }
        const live = f?.relay?.id === i
        p.visible = !props[i].spent && !(live && f.result && f.elapsed - f.impactTime > 0.44)
        if (live) {
          p.position.copy(f.relay.body.position)
          p.quaternion.copy(f.relay.body.quaternion)
        }
      })
      if (!docks) return false
      // The model crosses the exit after the move is accepted. Undo restores the pier.
      if (!g.ground.departed) sinkAt = undefined
      else if (g.boats[0].z <= g.ground.exit) sinkAt ??= time
      const t = sinkAt == null ? 0 : reduced ? 1 : Math.min(1, (time - sinkAt) / 0.48)
      const y = -1.9 * t * t * (3 - 2 * t)
      const changed = docks.position.y !== y
      docks.visible = t < 1
      docks.position.y = y
      return changed || (sinkAt != null && t < 1)
    }
  }
}
