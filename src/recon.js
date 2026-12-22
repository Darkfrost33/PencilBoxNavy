import { concealment, NAVAL_CELL } from './naval.js'

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
const circle = (p, r) => ({ x: p.x, z: p.z, r })
const inside = (circles, point, factor = 1) => circles.some((c) => distance(c, point) <= c.r * factor)
const inBounds = (g, p) => Math.abs(p.x) <= g.ground.scale * 14.5 && Math.abs(p.z) <= g.ground.scale * 9.55

function chart(g, team) {
  return {
    team, scale: g.ground.scale, circles: [], explored: [], flares: [], memory: [], waves: [],
    seen: new Map(), visible: new Set(), swept: new Set(), echoes: new Map(),
  }
}

export function startRecon(g, seed = 0) {
  g.recon = { seed, step: 0, round: g.round, charts: g.boats.slice(0, 2).map((b) => chart(g, b.team)) }
  observeFleet(g)
  return g
}

export const homeChart = (g) => g.recon?.charts[0]
export const detected = (g, b) => !g.recon || g.phase === 'over' || homeChart(g).visible.has(b.side)
export const inView = (g, point) => !g.recon || inside(homeChart(g).circles, point)
export const impactVisible = (g, result) =>
  !g.recon || !result || g.boats[g.turn].teamSlot === 0 || !!result.damage || inView(g, result.hit)

// Waves are observations of a patch of water, not tracks attached to the
// model. Hold a noisy, quantized fix for a round so animation cannot reveal it.
function echo(g, view, b, decoy = false) {
  const key = b.side * 2 + Number(decoy)
  if (view.echoes.has(key)) return view.echoes.get(key)
  const phase = g.recon.seed * 13 + b.side * 17 + g.round * 2.4 + (decoy ? 2 : 0)
  const radius = NAVAL_CELL * (decoy ? 1.9 : .57 / concealment(g, b))
  const step = NAVAL_CELL * .6
  const quantize = (v, bound) => Math.max(-bound, Math.min(bound, Math.round(v / step) * step))
  const position = {
    x: quantize(b.x + Math.cos(phase) * radius, 14 * g.ground.scale),
    z: quantize(b.z + Math.sin(phase) * radius, 9 * g.ground.scale),
  }
  view.echoes.set(key, position)
  return position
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
  view.waves = []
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
      view.waves.push(echo(g, view, b))
    } else if (prior.has(i)) view.visible.add(i)
    if (!b.hp) view.seen.delete(i)
    if (b.hp && !friendly(b) && b.ship.decoy) {
      const fake = echo(g, view, b, true)
      if (inside(view.circles, fake)) view.swept.add(i)
      if (!view.swept.has(i)) view.waves.push(fake)
    }
  }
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
  }) ?? []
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
  const until = g.recon.step + (b.ship.role === 'scout' ? 6 : 3)
  for (const contact of result.landings ?? [result, ...(result.others ?? [])]) {
    for (const { hit } of contact.pellets?.length ? contact.pellets : [contact]) {
      if (hit && inBounds(g, hit)) view.flares.push({ ...circle(hit, b.ship.shellSight), until })
    }
  }
  observeFleet(g)
}

export function advanceRecon(g) {
  if (!g.recon) return
  g.recon.step++
  g.recon.order = null
  if (g.recon.round !== g.round) {
    g.recon.round = g.round
    for (const view of g.recon.charts) {
      view.swept.clear()
      view.echoes.clear()
    }
  }
  observeFleet(g)
}

// Both fleets fire from the same information. A contact in the mist has
// neither a hull nor an identity. A false wake can attract a real shot.
export function fireContact(g, random = Math.random, angleTo) {
  const actor = g.boats[g.turn]
  const view = g.recon.charts[actor.teamSlot]
  const live = g.boats.filter((b) => b.hp && b.team !== actor.team && view.visible.has(b.side))
  const clues = [...view.memory, ...view.waves].map((point) => ({ ...point, y: 0, h: 1.2 }))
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
