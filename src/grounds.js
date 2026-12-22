import recipes from '../data/maps.json' with { type: 'json' }
import arenas from '../data/arenas.json' with { type: 'json' }
import { checkIds, indexById } from './catalog.js'
import { checkSpawns, deskScale, seatColors } from './formations.js'
import { t } from './i18n.js'

export { deskScale }
// Width is world X, depth is Z. Measurements are in 5 cm desk units.
export const NAVAL_CELL = 10
export const arenaRadius = (scale) => 13.5 * scale
// Include points on the rim even when hypot rounds a computed chord endpoint up.
export const inArena = (scale, point) => Math.hypot(point.x, point.z) <= arenaRadius(scale) * (1 + 2 * Number.EPSILON)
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
// Level recipes extend a base board. Every object is expressed in desk units
// and enters the same model, minimap, collision and path checks.
const sceneryParts = {
  island: (x, z, w, d, h) => ({ kind: 'island', x, z, w, d, h }),
  reef: (x, z, w, d, h) => ({ kind: 'reef', x, z, w, d, h }),
  beacon: (x, z, w, h) => ({ kind: 'beacon', x, z, w, d: w, h }),
  whirlpool: (x, z, w) => ({ kind: 'whirlpool', x, z, w, d: w, h: 0.06, fixed: true }),
  dock: (x, z, w, d) => ({ x, z, w, d, h: 1.42, kind: 'dock' }),
  board: (x, z, w = 4.45, d = 1.12, h = 3.54) => ({ kind: 'board', x, z, w, d, h }),
  supply: (x, z, side) => ({ x, z, side }),
  tower: (x, z, w = 2.06, h = 5.2) => ({ kind: 'tower', x, z, w, d: w, h }),
  books,
  pencil,
  gum,
  pad,
}
export const MAPS = checkIds(recipes, 'map').map(({ id, ...recipe }) =>
  buildMap({ id, name: t(`map.${id}.name`), hint: t(`map.${id}.hint`), blocks: [] }, recipe),
)

export function layout(id, recipe = {}) {
  return buildMap(MAPS[id], recipe)
}

// World events opt into a separate set of boards. Existing maps, online slots
// and campaign recipes retain their original dimensions and launch profiles.
export const WORLD_ARENAS = checkIds(arenas, 'arena').map(({ id, map, tournament, startsFrom, ...recipe }) => {
  const base = indexById(MAPS, map)
  if (startsFrom !== undefined) recipe.starts = arenas[indexById(arenas, startsFrom)].starts
  // Projectile range grows with speed squared. Keep explicit tuning for
  // existing charts, otherwise match the board's linear enlargement.
  if (recipe.launchSpeed === undefined) recipe.launchSpeed = Math.sqrt(recipe.scale)
  if (![recipe.launchSpeed, recipe.mobility, recipe.scale, recipe.sightDistance].every((value) => Number.isFinite(value) && value > 0) ||
      !Number.isFinite(recipe.wind ?? 0) || !Object.keys(recipe.starts ?? {}).length)
    throw new Error('Invalid arena settings for ' + id)
  for (const [count, spawns] of Object.entries(recipe.starts)) checkSpawns(count, spawns)
  return {
    id, base, tournament: !!tournament,
    ground: layout(base, {
      ...recipe, arena: id, name: t('arena.' + id + '.name'), hint: t('arena.' + id + '.hint'),
    }),
  }
})

export const ARENAS = WORLD_ARENAS.filter((arena) => !arena.tournament)
export const arenaById = (id) => WORLD_ARENAS[indexById(WORLD_ARENAS, id)]

function buildMap(base, recipe) {
  const { place = [], ...options } = recipe
  const map = {
    ...base,
    ...options,
    blocks: [...(options.blocks ?? base.blocks)],
    props: [...(options.props ?? base.props ?? [])],
  }
  if (!Number.isFinite(map.scale ?? 1) || (map.scale ?? 1) <= 0)
    throw new Error('Invalid desk scale for ' + map.id)
  for (const [kind, ...args] of place) {
    if (!Object.hasOwn(sceneryParts, kind)) throw new Error(`Unknown scenery part ${kind} on ${base.id}`)
    const part = sceneryParts[kind](...args)
    if (kind === 'supply') map.drops = { ...map.drops, [part.side]: part }
    else if (kind === 'pad') map.hills = [...(map.hills || []), part]
    else if (kind === 'pencil' || kind === 'gum' || kind === 'whirlpool') map.props.push(part)
    else map.blocks.push(part)
  }
  for (const { x, z, w, d, h } of [...map.blocks, ...map.props, ...(map.hills || [])]) {
    if (![x, z].every(Number.isFinite) || ![w, d, h].every((n) => Number.isFinite(n) && n > 0))
      throw new Error('Invalid scenery dimensions for ' + map.id)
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
export function setupGround(g) {
  const scale = deskScale(g.boats.length)
  if (scale > (mapFor(g).scale || 1)) g.ground = { ...mapFor(g), scale }
  const map = mapFor(g)
  for (const b of g.boats) {
    if (map.arena) b.launchSpeed = map.launchSpeed
    seatBoat(b, map)
  }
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

// The chart and the 3D sea share the same chords. Exclude tangents so every
// segment has positive length, even when the radius is an exact cell multiple.
export function deskGrid(scale) {
  const radius = arenaRadius(scale)
  const last = Math.ceil(radius / NAVAL_CELL) - 1
  const vertical = [], horizontal = []
  for (let i = -last; i <= last; i++) {
    const offset = i * NAVAL_CELL
    const half = Math.sqrt(radius * radius - offset * offset)
    vertical.push([offset, -half, offset, half])
    horizontal.push([-half, offset, half, offset])
  }
  return [...vertical, ...horizontal]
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
  const scale = Math.max(ground.scale || 1, deskScale(boats.length))
  const radius = arenaRadius(scale) * 10
  let art = ''
  if (!ground.arena) {
    for (let j = -75 * scale; j < 92 * scale; j += 36)
      art += '<path d="M' + -145 * scale + ' ' + j + 'h' + 290 * scale + '" stroke="#a76834" opacity=".55"/>'
  } else {
    art += `<circle r="${radius}" fill="#147c99" stroke="none"/>`
    art += '<g stroke="#d2f7ff" opacity=".24" stroke-width=".38" transform="scale(10)">'
    for (const [x, z, u, v] of deskGrid(scale))
      art += `<path d="M${x} ${z}L${u} ${v}"/>`
    art += '</g>'
  }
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
        island: '#90b442',
        reef: '#38506d',
        beacon: '#f05233',
      }[o.kind],
    )
  if (ground.wind && !ground.arena)
    art +=
      '<path fill="none" stroke="#fdfae5" stroke-width="4" d="M-25 -20v32m-10 -10 10 10 10 -10M25 20v-32m-10 10 10 -10 10 10"/>'
  for (const o of props) {
    if (o.kind === 'whirlpool')
      art += `<circle cx="${o.x * 10}" cy="${o.z * 10}" r="${o.w * 5}" fill="#12578b" stroke="#d9ffff" stroke-width="6"/>`
    else art += mark(o, o.kind, '#fe5442', 3, 'stroke="#fff8d3" stroke-width="2"')
  }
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
  // Static Cup previews have no live contacts. Never draw an opposing
  // deployment, even when the caller supplies the entire starting fleet.
  const markers = ground.arena ? boats.filter((b) => !b.ship || b.teamSlot === 0) : boats
  markers.forEach((b, i) => {
    if (ground.arena) {
      art += `<g transform="translate(${b.x * 10} ${b.z * 10}) scale(${scale}) rotate(${-b.angle * 180 / Math.PI})">
        <path class="fleet${String.fromCharCode(65 + i)}" d="M-15 -10H5L20 0 5 10H-15Z" fill="${seatColors[b.teamSlot]}" stroke="white" stroke-width="3"/>
      </g>`
      return
    }
    art += mark(
      { ...b, w: 4.5, d: 2.17 },
      'fleet' + String.fromCharCode(65 + i),
      seatColors[b.teamSlot ?? i],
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
  if (ground.arena) {
    art += `<circle r="${radius}" fill="none" stroke="#0a2843" stroke-width="${3 * scale}"/>`
    art += `<circle r="${radius}" fill="none" stroke="#f4c860" stroke-width="${scale}"/>`
  }
  const edge = radius + 2 * scale
  const box = ground.arena ? [-edge, -edge, edge * 2, edge * 2] : [-145, -92, 290, 184].map((n) => n * scale)
  const css = ground.arena ? 'miniMap roundSea' : 'miniMap'
  const stroke = ground.arena ? '#0a2843' : '#553c2b'
  return `<svg class="${css}" role="img" aria-label="${t('map.preview', { name: ground.name })}" viewBox="${box.join(' ')}" stroke="${stroke}" stroke-width="1.6">${art}</svg>`
}
