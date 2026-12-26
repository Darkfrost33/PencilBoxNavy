import { active, target, clamp } from '../game.js'
import { impactVisible, inView, isHomeTeam } from '../recon.js'
import { landingHint } from '../training.js'
import { HEAVY, IMPACT_RELEASE } from '../effects.js'
import { domainCue, domainEndCue, DOMAIN_WAVE, DOMAIN_BREAK, DOMAIN_RELEASE } from '../domain-timing.js'
import { t } from '../i18n.js'
import { boatPortrait } from '../roster.js'
import * as audio from '../sound.js'

export function shotFeedback(app, labels, { skillPop, announce, refresh }) {
  const { ids, board } = app
  const { burst } = ids
  let healthTween = null, scoreSide = 1, summary = ''
  let hint = '', cues

  function reset() {
    healthTween = null
    summary = ''
    hint = ''
    ids.koLines.hidden = burst.hidden = true
  }

  function scoreBounce(first) {
    if (!first.damage) return
    const side = first.victim
    labels[side].classList.add('damaged')
    for (const event of first.events || [])
      skillPop(event.side, event.text, event.skill === 'snack' ? 'heal' : 'skill')
    if (first.detonated && !first.events?.length) skillPop(side, t('pop.paint', { damage: first.extra }), 'paint')
    audio.play('ping')
    burst.hidden = false
    burst.className = first.damage >= HEAVY ? 'strong' : 'normal'
    burst.innerHTML = '<span>' + t('pop.first') + '</span><b>−' + first.damage + '</b>'
    refresh()
  }

  function impact(result, before) {
    const { g, closeups } = app
    const flash = app.session.flight.blackFlash
    hint = landingHint(g, result) ?? hint
    scoreSide = board.screen(g.recon ? result.hit : g.boats[result.victim]).x > innerWidth / 2 ? -1 : 1
    const victim = target(g)
    if (result.damage) {
      healthTween = { index: victim.side, before }
      const label = labels[victim.side]
      if (!flash && (result.damage >= 26 || result.fall)) label.classList.add('damaged')
      if (!flash && closeups && (result.damage >= HEAVY || result.fall))
        ids.hitLight.animate([{ opacity: 0.62 }, { opacity: 0 }], { duration: 340, easing: 'ease-out' })
      if (result.damage > 12 || result.fall)
        audio.play(result.fall ? 'critical' : result.damage >= HEAVY ? 'heavy' : 'ping')
    }
    if (result.skill) announce(result.skill, 1.75)
    for (const contact of [result, ...(result.others || [])])
      for (const event of contact.events || []) {
        const type =
          event.skill === 'paint'
            ? 'paint'
            : event.skill === 'snack'
              ? 'heal'
              : event.skill === 'review'
                ? 'shield'
                : 'skill'
        const text =
          event.skill === 'paint'
            ? contact.detonated
              ? t('pop.paint', { damage: contact.extra })
              : t('pop.ink')
            : event.text
        skillPop(event.side, text, type)
      }
    if (result.detonated && active(g).perk.skill !== 'paint')
      skillPop(victim.side, t('pop.paint', { damage: result.extra }), 'paint')
    for (const side of new Set(result.breaks?.map((o) => o.victim)))
      skillPop(side, t('pop.block'), 'shield')
    for (const other of result.others || []) {
      const v = g.boats[other.victim]
      skillPop(
        v.side,
        other.blocked ? t('pop.broken') : !v.hp ? t('pop.sunk') : other.text + ' −' + other.damage,
        other.blocked ? 'shield' : 'skill',
      )
      if (other.damage) labels[v.side].classList.add('damaged')
    }
    if (result.rescued) audio.play('key')
    if (result.breaks?.length) audio.play('wood')
    if (result.lost) audio.play('heavy')
    if (!victim.hp && !result.fall) audio.play('sink')
    const direct = result.part !== 'desk'
    const title = result.fall
      ? t('pop.ko')
      : result.others?.length
        ? t('pop.multi', { count: result.others.length + 1 })
        : result.text
    burst.className = result.fall
      ? 'critical'
      : result.lost || result.damage >= HEAVY
        ? 'strong'
        : result.damage <= 12 && result.damage
          ? 'graze'
          : result.damage
            ? 'normal'
            : 'miss'
    burst.innerHTML =
      '<span>' +
      title +
      '</span>' +
      (result.opening?.damage
        ? '<small>' + t('pop.first') + ' −' +
          result.opening.damage +
          (result.damage && result.opening.victim === result.victim
            ? ' · ' + t('pop.total', { damage: result.opening.damage + result.damage })
            : '') +
          '</small>'
        : '') +
      (result.detonated && result.extra ? `<small>${t('pop.bonus', { damage: result.extra })}</small>` : '') +
      (result.lost ? '<small>' + t('pop.oneLeft') + '</small>' : result.damage ? '<b>−' + result.damage + '</b>' : '') +
      (!result.hits && direct && result.damage > 12 && !result.fall && result.part !== 'relay'
        ? '<small>' + result.range + ' · ' + Math.round(result.boost * 100) + '%' + '</small>'
        : '')
    if (result.fall) {
      burst.dataset.fall = result.fall
      burst.innerHTML =
        '<div class="finisher">' +
        boatPortrait(active(g)) +
        '<div><small>' +
        (result.fall === 'in' ? t('pop.in') : t('pop.out')) +
        '</small><span>' + t('pop.ko') + '</span></div><b>−' +
        result.damage +
        '</b></div>'
      ids.koLines.hidden = !closeups || !!flash
    }
    burst.hidden = !!flash || !impactVisible(g, result)
    summary = result.fall
      ? t('pop.decisive', { result: result.text })
      : t('pop.zero', { result: result.text, boat: victim.name })
    refresh()
  }

  function tickHealth(time) {
    if (!healthTween) return
    const { index, before } = healthTween,
      b = app.g.boats[index],
      o = labels[index]
    o.querySelector('.hp em').style.width =
      (100 * (before + (b.hp - before) * clamp((time - 0.27) / 0.4, 0, 1))) / b.max + '%'
  }

  function flight(flight, hadContact, result) {
    const { g } = app
    const turn = flight.guidance
    if (turn && !cues.guidance && flight.elapsed >= turn.start) {
      cues.guidance = true
      if (isHomeTeam(g) || inView(g, turn.origin)) audio.play('domainTurn')
    }
    if (flight.rabbit && !cues.bounce) {
      cues.bounce = true
      audio.play('ricochet')
      scoreBounce(flight.rabbit.first)
      if (!flight.rabbit.first.damage) announce(t('play.hop'), 0.72)
    }
    if (flight.rabbit?.first.damage && !result) {
      const p = board.screen(flight.rabbit.first.hit)
      burst.style.left = clamp(p.x, 94, innerWidth - 94) + 'px'
      burst.style.top =
        clamp(p.y - 48 - 50 * (flight.elapsed - flight.rabbit.time), 116, innerHeight - 146) + 'px'
    }
    if (flight.skipped && !cues.bounce) {
      audio.play('ricochet')
      skillPop(g.turn, t('play.skip'))
      announce(t('play.bounce'), 1.1)
      cues.bounce = true
    }
    if (flight.relay && !cues.ricochet) {
      cues.ricochet = true
      audio.play('ricochet')
      announce(t('play.rebound'), 0.75)
    }
    if (!hadContact && flight.result)
      audio.play(
        flight.result.part === 'cover'
          ? 'wood'
          : flight.result.part === 'gap'
            ? 'bubbles'
            : flight.result.part,
      )
    if (flight.cinema && !cues.whistled && flight.elapsed >= flight.cinema.start) {
      cues.whistled = true
      audio.play('rush')
    }
  }

  function score(flight, t) {
    const { g } = app
    const { result } = flight
    const cue = domainCue(g, flight, app.reduce)
    if (!cues.domainEnd && domainEndCue(g, flight, app.reduce)?.elapsed >= DOMAIN_RELEASE) {
      cues.domainEnd = true
      audio.play('domainEnd')
    }
    if (cue && cue.expansion >= 0) {
      if (!cues.domain) {
        cues.domain = true
        audio.play(cue.clash ? 'domainClash' : 'domainOpen')
      }
      if (cue.clash && !cues.shattered && (app.reduce || cue.expansion >= DOMAIN_BREAK)) {
        cues.shattered = true
        audio.play('domainBreak')
      }
      // The impact label has had its beat. Clear the centre for the wave.
      if (cue.expansion >= DOMAIN_WAVE && !flight.blackFlash) burst.hidden = true
    }
    const age = flight.blackFlash?.age
    // A finished domain cue must not reveal the old knockout banner again.
    if (result.fall && cues.domain) burst.hidden = true
    else if (age >= (app.reduce ? .14 : IMPACT_RELEASE + .06) && burst.hidden && impactVisible(g, result)) burst.hidden = false
    if (flight.sinking && t >= 0.76 && !cues.submerged) {
      cues.submerged = true
      audio.play('bubbles')
    }
    // The drop is only scored after the ruler has flown clear of the case.
    tickHealth(flight.fallen ? t : age ?? t)
    if (result.fall) return // The knockout strip is anchored to the screen.
    const large = result.damage > 12 || result.lost
    const p = board.screen(large ? target(g) : result.hit)
    // On a tall phone the wave spans most of the width of the shot.
    const below = flight.blackFlash && innerHeight > innerWidth * 1.35
    const x = large && !below ? p.x + scoreSide * Math.min(innerWidth * 0.265, 320) : p.x
    const y = below ? innerHeight - 164 - t * 20 : p.y + (large ? 26 : -18) - t * 44
    burst.style.left = clamp(x, 90, innerWidth - 90) + 'px'
    burst.style.top = clamp(y, 170, innerHeight - 135) + 'px'
  }

  return {
    reset, flight, impact, score,
    launch() { cues = {} },
    get hint() { return hint },
    get summary() { return summary },
    get healthTween() { return healthTween },
    clearTween() { healthTween = null },
  }
}
