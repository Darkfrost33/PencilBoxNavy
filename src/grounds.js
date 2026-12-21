// Width is world X, depth is Z. Measurements are in 5 cm desk units.
const books = (x, z, h, w, d) => ({ x, z, w, d, h, kind: 'books' })
// A curled drawing sheet, sampled in local X and -Z for Cannon's heightfield.
function pad(x, z, width, depth, h, cover = 0) {
  const cell = 0.28,
    nx = Math.round(width / cell),
    nz = Math.round(depth / cell)
  const grid = Array.from({ length: nx + 1 }, (_, i) =>
    Array.from({ length: nz + 1 }, (_, j) => {
      const u = i / nx,
        v = j / nz
      const arch = Math.sin(Math.PI * u) ** 1.33
      const edge = Math.sin(Math.PI * v) ** 0.78
      return arch * edge * h * (1 + 0.14 * Math.sin(2 * Math.PI * (v - u)))
    }),
  )
  return { x, z, w: nx * cell, d: nz * cell, h, cover, cell, grid }
}
export function wind(g) {
  return mapFor(g).wind ? (g.round % 2 ? 1 : -1) * mapFor(g).wind : 0
}
const gum = (x, z) => ({ x, z, w: 1.24, d: 1.52, h: 0.96, kind: 'gum' })
const pencil = (x, z) => ({ x, z, w: 0.68, d: 3.42, h: 0.68, kind: 'pencil' })
export const MAPS = [
  { name: '课间操场', hint: '开阔课桌，先试试手感', blocks: [] },
  { name: '同桌海峡', hint: '桌缝不能穿过，留足远射距离', gap: 3.6, blocks: [] },
  { name: '课本防线', hint: '抬高支点，越过书堆', blocks: [books(0, 0, 3.86, 2.8, 5.1)] },
  {
    name: '铅笔弹场',
    hint: '打飞带星标的文具，借力撞船',
    blocks: [{ kind: 'tower', x: -0.68, z: -2.72, w: 2.06, d: 2.06, h: 5.2 }],
    props: [pencil(2.5, -1.1), gum(3.0, 2.54), gum(-2.97, 0.58), pencil(-2.52, 3.58)],
  },
  {
    name: '美术课纸浪',
    hint: '沿拱形画纸上坡，借仰角远射',
    hills: [
      pad(-4.4, -1.65, 8.8, 9.5, 1.58),
      pad(4.44, 2.24, 8.65, 8.83, 1.12, 1),
      pad(3.28, -4.41, 6.1, 4.41, 0.6, 2),
    ],
    blocks: [],
    props: [gum(2.76, -1.22), gum(-2.76, 1.22)],
  },
  {
    name: '直尺浮桥',
    hint: '从宽尺桥过桌缝，桥外不能通行',
    gap: 5.6,
    bridge: { half: 3.65, length: 10.8, h: 0.28 },
    blocks: [],
    props: [pencil(1.82, -1.62), gum(-2.04, 2.4)],
  },
  {
    name: '球门争夺战',
    hint: '贴地穿过尺门，或上坡越过横梁',
    blocks: [
      ...[-1, 1].map((k) => ({ kind: 'post', x: 0, z: k * 4.02, w: 1.22, d: 1.17, h: 4.86 })),
      { kind: 'beam', x: 0, z: 0, w: 0.92, d: 6.9, base: 3.51, h: 1.1 },
    ],
    hills: [pad(-5.76, -2.36, 8, 9.44, 1.27, 2), pad(5.76, 2.36, 8, 9.44, 1.27, 0)],
    props: [gum(3.18, -2.04), gum(-3.18, 2.04), pencil(1.78, 5.74), pencil(-1.78, -5.74)],
  },
  {
    name: '风车走廊',
    hint: '每回合换风向，低射或靠近以减小风偏',
    wind: 2.7,
    blocks: [
      { kind: 'board', x: -0.85, z: -4.12, w: 4.45, d: 1.12, h: 3.54 },
      { kind: 'fan', x: 0.5, z: 4.5, w: 1.58, d: 1.62, h: 3.62 },
    ],
    props: [pencil(-2.36, 2.5), gum(2.57, -2.06)],
  },
]
// Level recipes extend a base board. Every object is expressed in desk units
// and enters the same model, minimap, collision and path checks.
const sceneryParts = {
  dock: (x, z, w, d) => ({ x, z, w, d, h: 1.42, kind: 'dock' }),
  board: (x, z, w = 4.45, d = 1.12, h = 3.54) => ({ kind: 'board', x, z, w, d, h }),
  supply: (x, z, side) => ({ x, z, side }),
  tower: (x, z, w = 2.06, h = 5.2) => ({ kind: 'tower', x, z, w, d: w, h }),
  books,
  pencil,
  gum,
  pad,
}
export function layout(id, recipe = {}) {
  const base = MAPS[id]
  const { place = [], ...options } = recipe
  const map = {
    ...base,
    ...options,
    blocks: [...(options.blocks ?? base.blocks)],
    props: [...(options.props ?? base.props ?? [])],
  }
  for (const [kind, ...args] of place) {
    const part = sceneryParts[kind](...args)
    if (kind === 'supply') map.drops = { ...map.drops, [part.side]: part }
    else if (kind === 'pad') map.hills = [...(map.hills || []), part]
    else if (kind === 'pencil' || kind === 'gum') map.props.push(part)
    else map.blocks.push(part)
  }
  return map
}
export function mapFor(g) {
  if (g.ground) return g.ground
  return MAPS[g.map] || MAPS[0]
}
// Piecewise linear interpolation on the very same triangle diagonal as the mesh.
export function surface(map, x, z) {
  let y = 0
  for (const p of map.hills || []) {
    const u = (x - p.x + p.w / 2) / p.cell,
      v = (p.z - z + p.d / 2) / p.cell
    const i = Math.floor(u),
      j = Math.floor(v)
    const a = p.grid[i],
      b = p.grid[i + 1]
    if (!a || !b || j < 0 || j >= a.length - 1) continue
    const dx = u - i,
      dz = v - j
    y = Math.max(
      y,
      dx + dz <= 1
        ? a[j] * (1 - dx - dz) + b[j] * dx + a[j + 1] * dz
        : b[j + 1] * (dx + dz - 1) + b[j] * (1 - dz) + a[j + 1] * (1 - dx),
    )
  }
  if (map.bridge && Math.abs(z) <= map.bridge.half && Math.abs(x) <= map.bridge.length / 2) y = map.bridge.h
  return y
}
// An inclined plane fitted to the footprint keeps the rigid box level on
// plateaus and smoothly tips both ends as it enters/leaves a slope.
export function seatBoat(b, map) {
  const h = (dx, dz) => surface(map, b.x + dx, b.z + dz)
  if (!map.hills) {
    b.y = h(0, 0)
    b.bank = b.grade = 0
    return b
  }
  const c = Math.cos(b.angle),
    s = Math.sin(b.angle)
  const at = (x, z) => h(s * x - c * z, c * x + s * z)
  const a = b.w / 2,
    l = b.d / 2
  const cross = (at(a, 0) - at(-a, 0)) / b.w,
    fore = (at(0, l) - at(0, -l)) / b.d
  b.bank = Math.atan(cross)
  b.grade = -Math.atan(fore)
  let y = 0
  for (const x of [-a, 0, a])
    for (const z of [-l, -l / 2, 0, l / 2, l]) y = Math.max(y, at(x, z) - x * cross - z * fore)
  b.y = y
  return b
}
export const deskScale = (count) => (count === 3 ? 1.22 : 1)
export function setupGround(g) {
  if (g.boats.length === 3) g.ground = { ...mapFor(g), scale: deskScale(g.boats.length) }
  const map = mapFor(g)
  for (const b of g.boats) seatBoat(b, map)
  g.props = (map.props || []).map((o, id) => ({
    ...o,
    id,
    y:
      Math.max(
        ...[-1, 1].flatMap((ix) =>
          [-1, 1].map((iz) => surface(map, o.x + (ix * o.w) / 2, o.z + (iz * o.d) / 2)),
        ),
      ) +
      o.h / 2,
  }))
  return g
}

export function mapSketch(id, boats, ground = MAPS[id]) {
  const { gap, bridge, blocks, hills = [], props = [] } = ground
  // Draw to the same scale across all maps. Heights show up as layered page contours.
  const mark = (o, kind, color, rx = 3, extra = '') =>
    '<rect class="' +
    kind +
    '" x="' +
    -o.w * 5 +
    '" y="' +
    -o.d * 5 +
    '" width="' +
    o.w * 10 +
    '" height="' +
    o.d * 10 +
    '" transform="translate(' +
    o.x * 10 +
    ' ' +
    o.z * 10 +
    ') rotate(' +
    -(((o.angle || 0) * 180) / Math.PI) +
    ')" rx="' +
    rx +
    '" fill="' +
    color +
    '" ' +
    extra +
    '/>'
  const scale = ground.scale || deskScale(boats.length)
  let art = ''
  for (let j = -75 * scale; j < 92 * scale; j += 36)
    art += '<path d="M' + -145 * scale + ' ' + j + 'h' + 290 * scale + '" stroke="#a76834" opacity=".55"/>'
  if (gap) art += mark({ x: 0, z: 0, w: gap, d: 22 * scale }, 'rift', '#274059', 0)
  if (bridge) {
    art += mark({ x: 0, z: 0, w: bridge.length, d: bridge.half * 2 }, 'bridge', '#ffce59')
    for (let i = -5; i <= 5; i++) art += '<path d="M' + i * 10 + ' -36v8"/>'
  }
  for (const o of hills)
    for (const k of [0, 0.45, 1])
      art += mark(
        { ...o, w: o.w * (1 - k * 0.5), d: o.d * (1 - k * 0.5) },
        'hill',
        k === 1 ? ['#5fb199', '#fddc8c', '#ef9063'][o.cover] : '#ffe9c1',
      )
  for (const o of blocks)
    art += mark(
      o,
      o.kind,
      {
        dock: '#338699',
        board: '#225e52',
        fan: '#fc6541',
        books: '#42977d',
        tower: '#265c71',
        post: '#c74332',
        beam: '#ffda57',
      }[o.kind],
    )
  if (ground.wind)
    art +=
      '<path fill="none" stroke="#fdfae5" stroke-width="4" d="M-25 -20v32m-10 -10 10 10 10 -10M25 20v-32m-10 10 10 -10 10 10"/>'
  for (const o of props) art += mark(o, o.kind, '#fe5442', 3, 'stroke="#fff8d3" stroke-width="2"')
  for (const o of Object.values(ground.drops || {})) {
    art +=
      '<circle cx="' +
      o.x * 10 +
      '" cy="' +
      o.z * 10 +
      '" r="10" fill="#1969a7" stroke="#fff3c0" stroke-width="3"/>'
    art +=
      '<path transform="translate(' +
      o.x * 10 +
      ' ' +
      o.z * 10 +
      ')" d="M-5 -4L0 -6 5 -4V1L0 6 -5 1Z" stroke="none" fill="#ffe174"/>'
  }
  boats.forEach((b, i) => {
    art += mark(
      { ...b, w: 4.5, d: 2.17 },
      'fleet' + 'ABCD'[i],
      ['#1475c6', '#dc4229', '#098159', '#8948b5'][i],
      7,
      'stroke="white" stroke-width="3.5"',
    )
    art +=
      '<path transform="translate(' +
      b.x * 10 +
      ' ' +
      b.z * 10 +
      ') rotate(' +
      (-b.angle * 180) / Math.PI +
      ')" fill="#fff" stroke="none" d="M7 -6L17 0 7 6Z"/>'
  })
  return (
    '<svg class="miniMap" role="img" aria-label="' +
    ground.name +
    '场地图" viewBox="' +
    [-145, -92, 290, 184].map((n) => n * scale).join(' ') +
    '" stroke="#553c2b" stroke-width="1.6">' +
    art +
    '</svg>'
  )
}
