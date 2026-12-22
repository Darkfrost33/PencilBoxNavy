import { concealment, NAVAL_CELL } from './naval.js'
import { arenaRadius, inArena } from './grounds.js'

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const circle = (p, r) => ({ x: p.x, z: p.z, r })
const inside = (circles, point, factor = 1) => circles.some((c) => distance(c, point) <= c.r * factor)
const inBounds = (g, p) => inArena(g.ground.scale, p)

function chart(g, team) {
  return {
    team, step: 0, scale: g.ground.scale, circles: [], explored: [], flares: [], memory: [], waves: [],
    seen: new Map(), visible: new Set(), echoes: new Map(),
  }
}

export function startRecon(g, seed = 0) {
  g.recon = { seed, step: 0, charts: g.boats.slice(0, 2).map((b) => chart(g, b.team)) }
  observeFleet(g)
  return g
}

export const homeChart = (g) => g.recon?.charts[0]
export const detected = (g, b) => !g.recon || g.phase === 'over' || homeChart(g).visible.has(b.side)
export const inView = (g, point) => !g.recon || (inBounds(g, point) && inside(homeChart(g).circles, point))
export const impactVisible = (g, result) =>
  !g.recon || !result || g.boats[g.turn].teamSlot === 0 || !!result.damage || inView(g, result.hit)

// Only a real impact can generate a reflection. Keep its location and
// facing fixed until another splash, even when the unseen hull maneuvers.
export const WAKE_LIFETIME = 8

function reflection(g, source, point, phase, reach) {
  const range = distance(source, point)
  if (!range || range > reach) return
  const nx = (source.x - point.x) / range, nz = (source.z - point.z) / range
  // Coarse bearing and lateral scatter avoid a line back to the hull centre.
  const offset = NAVAL_CELL * .72 * Math.sin(phase)
  const depth = NAVAL_CELL * .31 * Math.cos(phase)
  const snap = (v) => Math.round(v / 4) * 4
  const dx = snap(point.x + nz * offset + nx * depth)
  const dz = snap(point.z - nx * offset + nz * depth)
  // Project a noisy estimate back onto the circular rim without consulting
  // the ship's true position again or clipping each axis independently.
  const rim = arenaRadius(g.ground.scale) * (1 - 2 * Number.EPSILON)
  const scale = rim / Math.max(rim, Math.hypot(dx, dz))
  const x = dx * scale, z = dz * scale
  const sector = Math.PI / 8
  const yaw = Math.round(Math.atan2(source.x - x, source.z - z) / sector) * sector
  return { x, z, yaw, until: g.recon.step + WAKE_LIFETIME }
}

function reflectSalvo(g, view, sources) {
  if (!sources.length) return
  for (const b of g.boats) {
    if (!b.hp || view.team === b.team) continue
    const factor = concealment(g, b)
    const phase = g.recon.seed * 13 + b.side * 17 + g.recon.step * 2.4
    const reflect = (point, decoy = false) => {
      // A spread produces a single return from the closest impact, never
      // multiple arcs that would triangulate the same hidden target.
      const source = sources.reduce((a, c) => distance(a, point) <= distance(c, point) ? a : c)
      const reach = (source.r + 2.8 * NAVAL_CELL) * factor
      const wave = reflection(g, source, point, phase + (decoy ? -b.side - 1 : b.side), reach)
      if (!wave) return
      // Freeze the conditions at impact. A jammer moving later cannot alter
      // the footprint of an existing reflection.
      const key = decoy ? 'decoy-' + b.side : b.side
      view.echoes.set(key, { side: b.side, decoy, factor, wave })
    }
    if (!view.visible.has(b.side)) reflect(b)
    if (b.ship.decoy) {
      const a = g.recon.seed * 11 + g.round * 2.4 + b.side
      const fake = { x: b.x + Math.cos(a) * 19, z: b.z + Math.sin(a) * 19 }
      if (inBounds(g, fake) && !inside(view.circles, fake)) reflect(fake, true)
    }
  }
  updateWaves(g, view)
}

function updateWaves(g, view) {
  view.step = g.recon.step
  view.waves = []
  for (const [key, { side, decoy, factor, wave }] of view.echoes) {
    if (wave.until <= view.step || !g.boats[side].hp || (!decoy && view.visible.has(side)) ||
        inside(view.circles, wave, factor)) {
      view.echoes.delete(key)
      continue
    }
    // Nearby returns blend together instead of revealing a count of ships.
    if (!view.waves.some((other) => distance(other, wave) < NAVAL_CELL)) view.waves.push(wave)
  }
}

// Coalesce overlapping samples of the same trail. The ink layer records
// explored water, never current enemy positions or hit points.
function rememberArea(view, c) {
  if (view.explored.some((o) => o.r >= c.r && distance(c, o) < o.r - c.r * .78)) return
  view.explored.push(c)
}

function updateChart(g, view, shells) {
  const friendly = (b) => b.team === view.team
  const fleet = g.boats.filter((b) => b.hp && friendly(b))
  view.flares = view.flares.filter((c) => c.until > g.recon.step)
  view.circles = [...fleet.map((b) => circle(b, b.ship.sight)), ...view.flares, ...shells]
  for (const c of view.circles) if (inBounds(g, c)) rememberArea(view, c)
  const prior = view.visible
  view.visible = new Set()
  for (const b of g.boats) {
    const i = b.side
    const factor = concealment(g, b)
    if (friendly(b) || inside(view.circles, b, factor)) {
      view.visible.add(i)
      if (!friendly(b) && b.hp) view.seen.set(i, { x: b.x, z: b.z })
    } else if (b.hp) {
      const old = view.seen.get(i)
      // A sweep of an empty last-known position clears the stale report.
      if (old && inside(view.circles, old, factor)) view.seen.delete(i)
    } else if (prior.has(i)) view.visible.add(i)
    if (!b.hp) view.seen.delete(i)
  }
  updateWaves(g, view)
  view.memory = [...view.seen].filter(([i]) => !view.visible.has(i)).map(([, point]) => point)
}

// Called only for a real flight. Preview casts and the cinematic prediction
// pass cannot clear fog. Every spread pellet contributes its own moving eye.
export function observeFleet(g, flight) {
  if (!g.recon) return
  const shooter = g.boats[g.turn]
  const lights = flight?.balls?.map((ball, i) => {
    const impact = flight.contacts?.find((r) => (r.pellet ?? 0) === i)
    return circle(impact?.hit ?? ball.position, shooter.ship.shellSight)
  }).filter((c) => inBounds(g, c)) ?? []
  for (const view of g.recon.charts) updateChart(g, view, shooter.team === view.team ? lights : [])
}

// Sweep a straight move in fixed hundredths of a grid cell. Animation only
// controls when samples are shown. Skipping it runs the same sweep at once.
export function moveSurvey(g, action) {
  if (!g?.recon || action.mode !== 'move') return
  const { side, from, pose } = action
  const count = Math.ceil(distance(from, pose) / (NAVAL_CELL / 100))
  if (!count) return
  const moving = { ...pose }
  const state = { ...g, boats: g.boats.map((b, i) => i === side ? moving : b) }
  let sampled = 0
  return (progress = 1) => {
    const end = Math.floor(progress * count)
    while (sampled < end) {
      const t = ++sampled / count
      moving.x = from.x + (pose.x - from.x) * t
      moving.z = from.z + (pose.z - from.z) * t
      observeFleet(state)
    }
  }
}

export function recordSalvo(g, result) {
  if (!g.recon) return
  const b = g.boats[g.turn]
  const view = g.recon.charts[b.teamSlot]
  const sources = []
  const until = g.recon.step + b.ship.flareShots
  for (const contact of result.landings ?? [result, ...(result.others ?? [])]) {
    for (const { hit } of contact.pellets?.length ? contact.pellets : [contact]) {
      if (hit && inBounds(g, hit)) sources.push({ ...circle(hit, b.ship.shellSight), until })
    }
  }
  view.flares.push(...sources)
  observeFleet(g)
  reflectSalvo(g, view, sources)
}

export function advanceRecon(g) {
  if (!g.recon) return
  g.recon.step++
  g.recon.order = null
  observeFleet(g)
}

// Both fleets fire from the same information. A contact in the mist has
// neither a hull nor an identity. A false wake can attract a real shot.
export function fireContact(g, random = Math.random, angleTo) {
  const actor = g.boats[g.turn]
  const view = g.recon.charts[actor.teamSlot]
  const live = g.boats.filter((b) => b.hp && b.team !== actor.team && view.visible.has(b.side))
  const clues = [...view.memory, ...view.waves].map(({ x, z }) => ({ x, z, y: 0, h: 1.2 }))
  if (g.followUp && angleTo) {
    // The second barrel is locked to the current heading. Favor a sighted
    // hull within a few degrees, otherwise probe a wake along that heading.
    const candidates = [...live, ...clues]
    const score = (p) => Math.abs(angleTo(p)) + (p.side === undefined ? .06 : 0)
    return candidates.reduce((best, p) => !best || score(p) < score(best) ? p : best, null)
  }
  if (live.length) {
    const score = (b) => distance(b, actor) + 10 * b.hp / b.max
    return live.sort((a, b) => score(a) - score(b))[0]
  }
  if (!clues.length) return null
  return clues[Math.floor(random() * clues.length) % clues.length]
}
