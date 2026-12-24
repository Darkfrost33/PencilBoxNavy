import { active, clamp, enemy, RAD, target } from './state.js'
import { deckLocal, lever, lidSide, lidDepth } from './geometry.js'
import { applyImpactSkills } from '../impact-skills.js'
import { recordSalvo } from '../recon.js'
import { prepareNavalHit, spendInterception } from '../naval.js'
import { loadAt } from '../roster.js'

export const MAX_INK = 12
// The first bounce is its own scored event. Offline simulations can settle
// both contacts at the end. A live match settles the first at its own frame.
export function applyBounce(g, hit) {
  if (!hit?.damage || hit.applied || (hit.victim != null && !enemy(g, g.boats[hit.victim]))) return
  hit.applied = true
  g.lastHit = hit.victim
  applyContact(g, hit, false)
}
export function applyImpact(g, result) {
  if (g.recon) recordSalvo(g, result)
  applyBounce(g, result.opening)
  // A spread can shatter a plate and hit a hull in the same volley.
  for (const side of new Set(result.breaks?.map((o) => o.victim))) {
    const boat = g.boats[side]
    if (!enemy(g, boat)) continue
    const broken = result.breaks.filter((o) => o.victim === side)
    let lead = 0
    while (broken.some((o) => o.index === lead)) lead++
    boat.offset = ((boat.offset || 0) + lead / boat.shield) % 1
    boat.shield -= broken.length
  }
  applyContact(g, result, true)
  for (const extra of result.others || []) applyContact(g, extra, false)
}
// Keep paint in the struck part's coordinates so turning and sliding never move the hit.
function inkSpot(t, contact, ammo) {
  const p = deckLocal(t, contact.hit)
  const gun = contact.part === 'ruler' ? contact.index : null
  if (gun != null) {
    const arm = lever(t, gun)
    const y = p.y - arm.pivotY
    const z = p.z - arm.lip
    p.x -= t.guns[gun]
    p.y = y * Math.cos(arm.tilt) + z * Math.sin(arm.tilt)
    p.z = z * Math.cos(arm.tilt) - y * Math.sin(arm.tilt) - arm.center
  } else if (contact.part === 'desk') {
    // Splash damage has a desk contact only. Anchor the spray to the nearest edge.
    const side = lidSide(t)
    const x = clamp(p.x * side, -t.w / 2, t.w / 2 + lidDepth(t))
    p.x = x * side
    p.z = clamp(p.z, -t.d / 2, t.d / 2)
    p.y = x > t.w / 2 ? t.h + (x - t.w / 2) * Math.tan(t.lid * RAD) : t.h * 0.4
  }
  return {
    ...p,
    gun,
    radius: Math.sqrt((t.w * t.d * ammo.inkArea) / Math.PI),
    color: ammo.colors?.[contact.pellet] ?? 0xf52583,
  }
}
function applyContact(g, result, primary) {
  const t = g.boats[result.victim] || target(g)
  if (!enemy(g, t)) return
  if (g.naval) {
    prepareNavalHit(g, t, result)
    spendInterception(g, result)
  }
  if (primary) {
    g.foe = t.side
    if (result.damage || result.lost) g.lastHit = t.side
  }
  if (result.lost) t.disabled.push(result.index)
  t.hp = Math.max(0, t.hp - result.damage)
  const b = active(g)
  const ammo = loadAt(b, g.gun)
  applyImpactSkills({ shooter: b, victim: t, hit: result, primary, gun: g.gun, ammo })
  if (!t.hp) {
    t.painted = false
    t.ink = []
    t.stuck = false
    return
  }
  if (result.detonated) t.ink = []
  // A detonating volley consumes the old charge but still leaves its own cosmetic dots.
  const charging = result.inked
  if (result.damage && (ammo.spread || charging)) {
    const spots = (result.pellets || [result])
      .filter((c) => c.hit && (charging || ['hull', 'ruler'].includes(c.part)))
      .map((c) => inkSpot(t, c, ammo))
    if (spots.length) t.ink = [...(t.ink || []), ...spots].slice(-MAX_INK)
  }
}
