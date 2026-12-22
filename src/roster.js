import roster from '../data/roster.json' with { type: 'json' }
import combat from '../data/combat.json' with { type: 'json' }
import { checkIds, indexById } from './catalog.js'
import { icon } from './icons.js'
import { t } from './i18n.js'

export const SHIELD_PAIR = 2
export const MAX_SHIELDS = 4

const skillValues = {
  ...combat,
  sprintCm: combat.sprintDistance * 5,
  piercePct: Math.round(combat.piercePower * 100),
  springPct: Math.round(combat.springBonus * 100),
}

// Pilot, perk, sprite cell and finish are independent choices. Multiple students
// can use the same perk or reuse its effect with different text.
export const SKILLS = checkIds(roster.skills, 'skill').map((skill) => ({
  ...skill,
  trait: t('skill.' + skill.id + '.name'),
  desc: t('skill.' + skill.id + '.desc', { ...skillValues, ...skill }),
  when: t('skill.when.' + skill.trigger),
}))
for (const skin of checkIds(roster.editions, 'edition')) {
  if (!Number.isInteger(skin.art) || skin.art < 0 || skin.art >= 12 || !(skin.radius > 0))
    throw new Error('Unsupported skin design for ' + skin.id)
}

// The first 12 cells of both illustrations belong to students. Additional
// portraits can be standalone PNGs, identified by basename without extension.
export function portraitAsset(ref) {
  if (Number.isInteger(ref) && ref >= 0 && ref < 12) return null
  if (typeof ref === 'string' && /^[a-zA-Z][a-zA-Z0-9_-]*$/.test(ref)) return ref
  throw new Error('Invalid portrait reference: ' + ref)
}

function identity(id) {
  return {
    id,
    name: t('pilot.' + id + '.name'),
    role: t('pilot.' + id + '.role'),
    loss: t('pilot.' + id + '.loss'),
  }
}
function bindSkill(id) {
  const skill = SKILLS[indexById(SKILLS, id)]
  return { ...skill, skillId: id, skill: skill.effect ?? id }
}
export const CLASS = checkIds(roster.pilots, 'pilot').map((pilot) => {
  if (pilot.id === roster.captain.id) throw new Error('Reserved captain ID: ' + pilot.id)
  if (!/^[A-Z]{2}$/.test(pilot.country) || !pilot.division) throw new Error('Invalid pilot metadata: ' + pilot.id)
  portraitAsset(pilot.portrait)
  if (pilot.reaction != null) portraitAsset(pilot.reaction)
  return {
    ...pilot,
    ...bindSkill(pilot.skill),
    ...identity(pilot.id),
    skin: pilot.edition == null ? -1 : indexById(roster.editions, pilot.edition),
  }
})
export function compileAmmo(ammo) {
  const positive = (n) => Number.isFinite(n) && n > 0
  if (
    !Array.isArray(ammo.size) ||
    ammo.size.length !== 3 ||
    ![...ammo.size, ammo.mass, ammo.speed, ammo.hit, ammo.inkArea].every(positive) ||
    !Number.isInteger(ammo.unlockAfter) ||
    ammo.unlockAfter < 0
  ) throw new Error('Invalid projectile dimensions or stats for ' + ammo.id)
  if (!['cube', 'brick', 'clay', 'bunny', 'spread'].includes(ammo.model))
    throw new Error('Unknown projectile model for ' + ammo.id)
  if (ammo.spread && ammo.bounce)
    throw new Error('Bouncing pellets need independent flight state for ' + ammo.id)
  if (ammo.model === 'spread' || ammo.spread || ammo.colors) {
    if (
      !Array.isArray(ammo.spread) || !ammo.spread.length || !ammo.spread.every(Number.isFinite) ||
      !Array.isArray(ammo.colors) || ammo.colors.length !== ammo.spread.length ||
      !ammo.colors.every((hex) => /^#[a-f0-9]{6}$/i.test(hex))
    ) throw new Error('Invalid spread or pellet colors for ' + ammo.id)
  }
  return {
    ...ammo,
    name: t('ammo.' + ammo.id + '.name'),
    desc: t('ammo.' + ammo.id + '.desc', combat),
    ...(ammo.colors ? { colors: ammo.colors.map((hex) => Number.parseInt(hex.slice(1), 16)) } : {}),
  }
}
export const AMMO = checkIds(roster.ammo, 'ammo').map(compileAmmo)

// Keep the campaign-only captain outside the playable slots. Sprite positions
// are fixed by the artwork and do not shift as more students join.
export const HERO = CLASS.length
export const captain = { ...roster.captain, ...identity(roster.captain.id) }
// Borrow the skill only. The player keeps their own identity and nationality.
export const captainPerk = (slot) => ({
  ...(CLASS[slot] && bindSkill(CLASS[slot].skillId)),
  ...captain,
})
export const defaultSkin = (pilot) => CLASS[pilot]?.skin ?? -1
function face(i, css) {
  const attrs = typeof i === 'string' ? `data-pilot-art="${portraitAsset(i)}"`
    : `style="--col:${i % 4};--row:${Math.floor(i / 4)}"`
  return `<i aria-hidden="true" class="${css}" ${attrs}></i>`
}
export const expression = (i) => face(i, 'face reaction')
export const portrait = (i) => i === HERO ? expression(captain.portrait) : face(CLASS[i].portrait, 'face')
export const boatPortrait = (b) => b.unit
  ? `<i aria-hidden="true" class="face crewBadge">${icon(b.unit === 'scout' ? 'aim' : 'anchor')}</i>`
  : portrait(b.pilot)
export const defeatedFace = (i) => expression(i === HERO ? captain.reaction : CLASS[i].reaction ?? CLASS[i].portrait)
export const shieldGain = (boat) => Math.max(0, Math.min(SHIELD_PAIR, MAX_SHIELDS - boat.shield))
export function outfit(spec, side, pilot = 0, ammo = 0) {
  const perk = pilot === HERO ? captain : CLASS[pilot]
  const hp = spec.hp
  return {
    ...spec,
    pilot,
    skin: defaultSkin(pilot),
    disabled: [],
    perk,
    side,
    hp,
    max: hp,
    shield: perk.shields ?? 0,
    offset: 0,
    extensions: spec.guns.map(() => 0.5),
    shims: spec.guns.map(() => 0),
    loads: spec.guns.map(() => ammo),
  }
}
export const loadAt = (b, j = 0) => AMMO[b.loads?.[j] ?? 0]
export const slideAt = (b, j = 0) => b.extensions?.[j] ?? 0.5
export function springStep(b, j) {
  const v = slideAt(b, j)
  const end = v <= 1 / 3 ? -1 : v >= 2 / 3 ? 1 : 0
  const count = end && end === -b.springEnd ? Math.min(combat.springLimit, (b.springCount || 0) + 1) : 0
  return { springEnd: end, springCount: count }
}
export function shotBonus(b, j) {
  return (
    loadAt(b, j).hit *
    (0.77 + 0.52 * slideAt(b, j)) *
    (b.perk?.hit || 1) *
    (j === 1 && !b.disabled?.length ? b.boss?.secondShot ?? 1 : 1) *
    (b.perk?.skill === 'spring' ? 1 + combat.springBonus * springStep(b, j).springCount : 1)
  )
}
