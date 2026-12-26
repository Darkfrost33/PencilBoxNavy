import { DOMAIN_WAVE, DOMAIN_BREAK, DOMAIN_FADE, expansionDuration } from '../domain-timing.js'
import { t } from '../i18n.js'
import { boatPortrait, CLASS, HERO } from '../roster.js'

const unit = x => Math.max(0, Math.min(1, x))

export function domainCutin(app) {
  const strip = document.createElement('div')
  strip.className = 'domainCutin'
  strip.hidden = true
  strip.setAttribute('role', 'status')
  strip.innerHTML = '<div class="domainWing"></div><div class="domainWing"></div><b></b>'
  app.ids.game.append(strip)
  const [left, right, title] = strip.children
  const names = {
    expand: t('domain.expand'), clash: t('domain.clash'), cancel: t('domain.cancel'), fade: t('domain.fade'),
  }
  function portrait(wing, boat) {
    wing.classList.toggle('warm', boat.teamSlot !== 0)
    // These two atlas portraits already face the centre of the left panel.
    wing.classList.toggle('inward', boat.pilot === HERO || CLASS[boat.pilot]?.portrait === 4)
    wing.innerHTML = '<span>' + boatPortrait(boat) + '</span>'
  }

  // The same flight age drives the desk and the comic strip, even on pause or fast-forward.
  return effects => {
    const ending = effects?.ending
    const age = ending?.elapsed ?? effects?.expansion
    const clash = effects?.clash
    const end = ending ? DOMAIN_FADE : clash || app.reduce ? expansionDuration(clash, app.reduce) : DOMAIN_WAVE + .32
    if (age == null || age < 0 || age >= end) {
      if (!strip.hidden) strip.hidden = true
      return
    }
    const canceled = clash && (app.reduce || age >= DOMAIN_BREAK)
    const stage = ending ? 'fade' : canceled ? 'cancel' : clash ? 'clash' : 'expand'
    if (strip.hidden || strip.dataset.stage !== stage) {
      strip.dataset.stage = stage
      strip.classList.toggle('quiet', app.reduce)
      if (!app.reduce && !canceled && !ending) {
        const { participants } = effects
        const caster = participants[participants.length - 1]
        const other = clash && participants[0]
        // Keep blue on the same side regardless of who triggered the clash.
        const swap = clash && other.teamSlot < caster.teamSlot
        portrait(left, swap ? other : caster)
        if (clash) portrait(right, swap ? caster : other)
        else right.replaceChildren()
      }
      title.textContent = names[stage]
      strip.hidden = false
    }
    if (app.reduce) return
    if (ending) {
      strip.style.opacity = unit((age - .13) / .12) * unit((end - age) / .19)
      strip.style.setProperty('--slam', 1 + .12 * unit((.28 - age) / .15))
      return
    }
    const elapsed = canceled ? age - DOMAIN_BREAK : age
    const until = clash && !canceled ? DOMAIN_BREAK : end
    const enter = 1 - unit(elapsed / .16)
    const exit = unit((age - until + .17) / .17)
    strip.style.opacity = Math.min(unit(elapsed / .065), 1 - exit)
    strip.style.setProperty('--rush', enter ** 3 + exit ** 2)
    strip.style.setProperty('--slam', 1 + enter ** 3 * .42 - .08 * Math.sin(enter * Math.PI) - .12 * exit)
    strip.style.setProperty('--drift', elapsed + 'em')
  }
}
