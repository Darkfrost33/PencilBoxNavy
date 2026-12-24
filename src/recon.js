import { concealment } from './naval.js'
import { mapFor } from './grounds.js'
import { clipEcho, inField, reconField } from './recon-field.js'

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const circle = (p, r) => ({ x: p.x, z: p.z, r })
const inside = (circles, point, factor = 1) => circles.some((c) => distance(c, point) <= c.r * factor)
const inBounds = (g, p) => inField(g.recon.field, p)

function chart(field, team) {
  return {
    team, step: 0, field, circles: [], explored: [], flares: [], memory: [], waves: [],
    seen: new Map(), visible: new Set(), echoes: new Map(),
  }
}

export function validateRecon(options) {
  const { sight, shellSight, flareShots, homeTeam } = options ?? {}
  const validTeam = homeTeam === undefined || Number.isSafeInteger(homeTeam) ||
    (typeof homeTeam === 'string' && homeTeam.trim().length > 0)
  if (![sight, shellSight].every(n => Number.isFinite(n) && n > 0) ||
      !Number.isSafeInteger(flareShots) || flareShots < 1 || !validTeam)
    throw new Error('Invalid recon settings')
  return { sight, shellSight, flareShots, ...(homeTeam === undefined ? {} : { homeTeam }) }
}

// Existing Cup matches use their individual ships' sensors. Other modes
// opt in explicitly, without changing the boats' combat or movement rules.
export function startRecon(g, seed = 0, options) {
  const settings = options === undefined ? undefined : validateRecon(options)
  const sensors = g.boats.map(b => settings ?? validateRecon(b.ship))
  const teams = new Set(g.boats.map(b => b.team))
  const homeTeam = settings?.homeTeam ?? g.boats.find(b => b.controller === 'local')?.team ?? g.boats[0].team
  if (!teams.has(homeTeam)) throw new Error('Unknown recon home team')
  const field = reconField(mapFor(g))
  const charts = [...teams].map(team => chart(field, team))
  g.recon = { seed, step: 0, homeTeam, sensors, field, charts }
  observeFleet(g)
  return g
}

export const chartFor = (g, team) => g.recon?.charts.find(chart => chart.team === team)
export const homeChart = (g) => chartFor(g, g.recon?.homeTeam)
export const isHomeTeam = (g, boat = g.boats[g.turn]) => !g.recon || boat.team === g.recon.homeTeam
export const detected = (g, b) => !g.recon || g.phase === 'over' || homeChart(g).visible.has(b.side)
export const inView = (g, point) => !g.recon || (inBounds(g, point) && inside(homeChart(g).circles, point))
export const impactVisible = (g, result) =>
  !g.recon || !result || isHomeTeam(g) ||
  (!!result.damage && g.boats[result.victim]?.team === g.recon.homeTeam) || inView(g, result.hit)

// Only a real impact can generate a reflection. Keep its location and
// facing fixed until another splash, even when the unseen hull maneuvers.
export const WAKE_LIFETIME = 8

function reflection(g, source, point, phase, reach) {
  const range = distance(source, point)
  if (!range || range > reach) return
  const nx = (source.x - point.x) / range, nz = (source.z - point.z) / range
  // Coarse bearing and lateral scatter avoid a line back to the hull centre.
  const { field } = g.recon
  const offset = field.cell * .72 * Math.sin(phase)
  const depth = field.cell * .31 * Math.cos(phase)
  const precision = field.cell * .4
  const snap = (v) => Math.round(v / precision) * precision
  const dx = snap(point.x + nz * offset + nx * depth)
  const dz = snap(point.z - nx * offset + nz * depth)
  const { x, z } = clipEcho(field, dx, dz)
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
      const reach = (source.r + 2.8 * view.field.cell) * factor
      const wave = reflection(g, source, point, phase + (decoy ? -b.side - 1 : b.side), reach)
      if (!wave) return
      // Freeze the conditions at impact. A jammer moving later cannot alter
      // the footprint of an existing reflection.
      const key = decoy ? 'decoy-' + b.side : b.side
      view.echoes.set(key, { side: b.side, decoy, factor, wave })
    }
    if (!view.visible.has(b.side)) reflect(b)
    if (b.ship?.decoy) {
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
    if (!view.waves.some((other) => distance(other, wave) < view.field.cell)) view.waves.push(wave)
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
  view.circles = [...fleet.map((b) => circle(b, g.recon.sensors[b.side].sight)), ...view.flares, ...shells]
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
    return circle(impact?.hit ?? ball.position, g.recon.sensors[shooter.side].shellSight)
  }).filter((c) => inBounds(g, c)) ?? []
  for (const view of g.recon.charts) updateChart(g, view, shooter.team === view.team ? lights : [])
}

// Sweep a move in fixed hundredths of a grid cell. Animation only
// controls when samples are shown. Skipping it runs the same sweep at once.
export function moveSurvey(g, action) {
  if (!g?.recon || action.mode !== 'move') return
  const { side, from, pose, orbit } = action
  const length = orbit ? Math.abs(orbit.r * orbit.delta) : distance(from, pose)
  const count = Math.ceil(length / (g.recon.field.cell / 100))
  if (!count) return
  const moving = { ...pose }
  const state = { ...g, boats: g.boats.map((b, i) => i === side ? moving : b) }
  let sampled = 0
  return (progress = 1) => {
    const end = Math.floor(progress * count)
    while (sampled < end) {
      const t = ++sampled / count
      if (orbit) {
        const angle = orbit.a + t * orbit.delta
        moving.x = orbit.x + orbit.r * Math.cos(angle)
        moving.z = orbit.z + orbit.r * Math.sin(angle)
      } else {
        moving.x = from.x + (pose.x - from.x) * t
        moving.z = from.z + (pose.z - from.z) * t
      }
      observeFleet(state)
    }
  }
}

export function recordSalvo(g, result) {
  if (!g.recon) return
  const b = g.boats[g.turn]
  const view = chartFor(g, b.team)
  const { shellSight, flareShots } = g.recon.sensors[b.side]
  const sources = []
  const until = g.recon.step + flareShots
  const landings = result.landings ?? [result, ...(result.others ?? [])]
  for (const contact of result.opening ? [result.opening, ...landings] : landings) {
    for (const { hit } of contact.pellets?.length ? contact.pellets : [contact]) {
      if (hit && inBounds(g, hit)) sources.push({ ...circle(hit, shellSight), until })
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

// Each fleet fires from its own information. A contact in the mist has
// neither a hull nor an identity. A false wake can attract a real shot.
export function fireContact(g, random = Math.random, angleTo) {
  const actor = g.boats[g.turn]
  const view = chartFor(g, actor.team)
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
