import combat from '../data/combat.json' with { type: 'json' }
import { workingGuns } from './fleet.js'
import { t } from './i18n.js'
import { shieldGain, springStep } from './roster.js'

function announce(hit, boat, message) {
  hit.skill = boat.perk.trait + ' · ' + message
  hit.events ??= []
  hit.events.push({ side: boat.side, skill: boat.perk.skill, text: hit.skill })
}

// Bind a skill's effect ID to just the impact events it handles. A spread
// counts as one shot, but can trigger direct hits and damage on several boats.
const skills = {
  spring: {
    shot({ shooter, hit, gun }) {
      Object.assign(shooter, springStep(shooter, gun))
      if (shooter.springCount) {
        const percent = Math.round(100 * combat.springBonus * shooter.springCount)
        announce(hit, shooter, t('effect.spring', { percent }))
      }
    },
  },
  review: {
    miss({ shooter, hit }) {
      if (shooter.spent || shooter.shield) return
      shooter.spent = true
      shooter.shield += shieldGain(shooter)
      announce(hit, shooter, t('effect.review', { count: shooter.shield }))
    },
  },
  prank: {
    direct({ shooter, victim, hit }) {
      hit.retracted = [...victim.extensions]
      for (const j of workingGuns(victim)) victim.extensions[j] = 0
      announce(hit, shooter, t('effect.prank'))
    },
  },
  detention: {
    direct({ shooter, victim, hit }) {
      victim.detained = true
      if (shooter.boss?.id === 'stay') victim.punished = true
      announce(hit, shooter, victim.punished ? t('effect.stay', combat) : t('effect.detained'))
    },
  },
  paint: {
    damage({ shooter, victim, hit }) {
      victim.painted = !hit.detonated && !victim.painted
      hit.inked = victim.painted
      announce(hit, shooter, victim.painted ? t('effect.paint', combat) : t('effect.detonate'))
    },
  },
  snack: {
    wounded({ victim, hit }) {
      if (victim.spent || victim.hp > victim.max / 2) return
      hit.heal = Math.min(combat.snackHeal, victim.max - victim.hp)
      victim.hp += hit.heal
      victim.spent = true
      announce(hit, victim, t('effect.snack', { amount: hit.heal }))
    },
  },
  bookmark: {
    rescue({ victim, hit }) {
      victim.spent = true
      announce(hit, victim, t('effect.rescued'))
    },
  },
}

export const hasImpactEffect = (id) => Object.hasOwn(skills, id)

const bosses = {
  spare: {
    wounded({ victim, hit }) {
      if (victim.bossUsed || victim.hp > victim.max / 2) return
      victim.bossUsed = true
      const gain = shieldGain(victim)
      victim.shield += gain
      hit.heal = Math.min(combat.spareHeal, victim.max - victim.hp)
      victim.hp += hit.heal
      hit.events ??= []
      hit.events.push({
        side: victim.side,
        skill: 'spare',
        text: gain
          ? t('effect.spareShield', { amount: hit.heal, count: gain })
          : t('effect.spare', { amount: hit.heal }),
      })
    },
  },
}

export function applyImpactSkills(contact) {
  const { shooter, victim, hit, primary, ammo } = contact
  const attack = skills[shooter.perk.skill]
  const defense = skills[victim.perk.skill]
  if (hit.rescued) defense?.rescue?.(contact)
  if (primary) attack?.shot?.(contact)
  // A lethal hit still counts as a shot, but cannot trigger healing or status changes.
  if (!victim.hp) return
  if (!hit.damage) {
    if (primary && !hit.opening?.damage && !hit.others?.length && !hit.blocked && !hit.lost && !hit.rescued)
      attack?.miss?.(contact)
    return
  }
  if (hit.part === 'hull' || hit.part === 'ruler') {
    if (ammo.sticky) {
      victim.stuck = true
      hit.skill = t('effect.clay', combat)
    }
    attack?.direct?.(contact)
  }
  // A previous paint mark can be detonated by any attacker.
  if (hit.detonated) victim.painted = hit.inked = false
  attack?.damage?.(contact)
  bosses[victim.boss?.id]?.wounded?.(contact)
  defense?.wounded?.(contact)
}
