// Width is world X, depth is Z. Measurements are in 5 cm desk units.
const books = (x, z, h, w, d) => ({ x, z, w, d, h, kind: 'books' })
const pad = (x, z, w, d, h, slope, cover = 0) => ({ x, z, w, d, h, slope, cover })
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
    name: '作业本丘陵',
    hint: '沿书页爬坡，占领高处增加射程',
    hills: [
      pad(-4.4, -1.65, 8.8, 9.5, 1.58, 2.56),
      pad(4.44, 2.24, 8.65, 8.83, 1.12, 2.14, 1),
      pad(3.28, -4.41, 6.1, 4.41, 0.6, 1.18, 2),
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
    hills: [pad(-5.76, -2.36, 8, 9.44, 1.27, 2.31, 2), pad(5.76, 2.36, 8, 9.44, 1.27, 2.31, 0)],
    props: [gum(3.18, -2.04), gum(-3.18, 2.04), pencil(1.78, 5.74), pencil(-1.78, -5.74)],
  },
]
export function mapFor(g) {
  return MAPS[g.map] || MAPS[0]
}
// Truncated pyramids. The four sloping faces are shared by drawing, the
// support plane under a moving case and the static Cannon collider.
export const faces = [
  [0, 1, 2, 3],
  [4, 7, 6, 5],
  [0, 4, 5, 1],
  [1, 5, 6, 2],
  [2, 6, 7, 3],
  [3, 7, 4, 0],
]
export function corners({ w, d, h, slope }) {
  return [0, 1].flatMap((k) => {
    const a = w / 2 - k * slope,
      c = d / 2 - k * slope
    return [
      [-a, h * k, -c],
      [a, h * k, -c],
      [a, h * k, c],
      [-a, h * k, c],
    ]
  })
}
export function surface(map, x, z) {
  let y = 0
  for (const p of map.hills || []) {
    const run = Math.min(p.w / 2 - Math.abs(p.x - x), p.d / 2 - Math.abs(p.z - z))
    y = Math.max(y, p.h * Math.min(1, run / p.slope))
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
export function setupGround(g) {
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

export function mapSketch(id, boats) {
  const { gap, bridge, blocks, hills = [], props = [] } = MAPS[id]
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
  let art = ''
  for (let j = -75; j < 90; j += 36) art += '<path d="M-145 ' + j + 'h290" stroke="#a76834" opacity=".55"/>'
  if (gap) art += mark({ x: 0, z: 0, w: gap, d: 22 }, 'rift', '#274059', 0)
  if (bridge) {
    art += mark({ x: 0, z: 0, w: bridge.length, d: bridge.half * 2 }, 'bridge', '#ffce59')
    for (let i = -5; i <= 5; i++) art += '<path d="M' + i * 10 + ' -36v8"/>'
  }
  for (const o of hills)
    for (const k of [0, 0.45, 1])
      art += mark(
        { ...o, w: o.w - k * o.slope * 2, d: o.d - k * o.slope * 2 },
        'hill',
        k === 1 ? ['#5fb199', '#fddc8c', '#ef9063'][o.cover] : '#ffe9c1',
      )
  for (const o of blocks)
    art += mark(o, o.kind, { books: '#42977d', tower: '#265c71', post: '#c74332', beam: '#ffda57' }[o.kind])
  for (const o of props) art += mark(o, o.kind, '#fe5442', 3, 'stroke="#fff8d3" stroke-width="2"')
  boats.forEach((b, i) => {
    art += mark(
      { ...b, w: 4.5, d: 2.17 },
      'fleet' + (i ? 'B' : 'A'),
      i ? '#dc4229' : '#1475c6',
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
    MAPS[id].name +
    '场地图" viewBox="-145 -92 290 184" stroke="#553c2b" stroke-width="1.6">' +
    art +
    '</svg>'
  )
}
