import { checkIds, indexById } from './catalog.js'
import { createMatchFromSeats, prepareTurn, legal } from './game.js'
import { arenaById, mapFor, setupGround } from './grounds.js'
import { startRecon } from './recon.js'
import { fitFleet, shipById } from './naval.js'
import { captain, captainPerk, CLASS, HERO, defaultSkin } from './roster.js'
import { t } from './i18n.js'

const roles = ['main', 'scout', 'support']

export function compileCup(stages) {
  return checkIds(stages, 'international match').map((stage) => {
    const pilot = indexById(CLASS, stage.pilot)
    const main = shipById(stage.main)
    const arena = arenaById(stage.arena)
    if (CLASS[pilot].division === 'staff' || !arena.ground.starts[6] ||
        !Number.isFinite(stage.aimError) || stage.aimError < 0 ||
        roles.some((role) => shipById(stage[role]).role !== role))
      throw new Error('Invalid World Cup lineup: ' + stage.id)
    return { ...stage, pilot, map: arena.base, hull: main.hullSlot, ammo: main.ammoSlot }
  })
}

// Vary deployments inside each starting zone. Keep nearby cover and hull
// collisions authoritative, and never move a ship into opening visual range.
function deploy(g, random) {
  for (const b of g.boats) {
    const others = g.boats.filter((o) => o !== b)
    for (let attempt = 0; attempt < 12; attempt++) {
      const pose = { ...b, x: b.x + (random() - .5) * 8, z: b.z + (random() - .5) * 11 }
      if (legal(pose, others, mapFor(g), g.props)) continue
      if (others.some((o) => o.team === b.team && Math.hypot(o.x - pose.x, o.z - pose.z) < 10)) continue
      if (others.some((o) => o.team !== b.team &&
        Math.hypot(o.x - pose.x, o.z - pose.z) <= Math.max(o.ship.sight, b.ship.sight))) continue
      Object.assign(b, { x: pose.x, z: pose.z })
      break
    }
  }
}

export function cupMatch(stage, kit, random) {
  const ids = roles.flatMap((role) => [kit[role], stage[role]])
  const pilots = [HERO, stage.pilot, kit.scoutPilot, stage.pilot, kit.supportPilot, stage.pilot]
  const seats = ids.map((id, i) => {
    const ship = shipById(id)
    return { hull: ship.hullSlot, ammo: ship.ammoSlot, pilot: pilots[i], team: i % 2 ? 'away' : 'home' }
  })
  const g = createMatchFromSeats({ seats, arena: stage.arena, map: stage.map })
  const [hero, rival] = g.boats
  hero.perk = captainPerk(kit.trait)
  hero.skin = defaultSkin(kit.trait)
  hero.shield = hero.perk.shields ?? 0
  rival.name = t('pilot.' + rival.perk.id + '.gear')
  fitFleet(g, ids)
  g.countries = [captain.country, rival.perk.country]
  // The opposing captain keeps their bespoke case. Their two division boats
  // fly national unit insignia and use only their class abilities.
  for (const b of g.boats) {
    if (b.team === rival.team && b !== rival) {
      b.unit = b.ship.role
      b.shield = 0
      b.skin = -1
      b.perk = {
        id: b.unit, country: rival.perk.country, division: rival.perk.division,
        role: t('naval.role.' + b.unit), name: t('world.unit', {
          country: t('country.' + rival.perk.country), role: t('naval.role.' + b.unit),
        }),
      }
    }
  }
  if (random) deploy(g, random)
  return startRecon(prepareTurn(setupGround(g)), random?.() ?? 0)
}
