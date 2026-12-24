import { editions } from './editions.js'
import { detected } from './recon.js'
import { boatPortrait, AMMO } from './roster.js'
import { seatColors } from './formations.js'
import { seatCaption } from './hud.js'
import { t } from './i18n.js'
import combat from '../data/combat.json' with { type: 'json' }

function readiness(b, current) {
  const p = b.perk
  if (b.spent) return t('trait.used')
  if (p.trigger === 'match') return t('trait.once')
  if (p.trigger === 'turn') return current && b.sprinted ? t('trait.turnUsed') : t('trait.perTurn')
  if (p.trigger === 'start') return t('trait.started')
  if (p.skill === 'memory') return Number.isFinite(b.lastPower) ? t('trait.savedPower') : t('trait.afterFirst')
  if (p.skill === 'spring')
    return b.springCount
      ? t('trait.stacks', { count: b.springCount })
      : b.springEnd
        ? b.springEnd > 0
          ? t('trait.retract')
          : t('trait.extend')
        : t('trait.noStacks')
  return p.when
}
function status(b) {
  return [
    b.shield ? t('trait.shields', { count: b.shield }) : '',
    b.painted ? t('trait.paint', combat) : '',
    b.stuck ? t('trait.clay', combat) : '',
    b.detained ? (b.punished ? t('trait.punished', combat) : t('trait.locked')) : '',
    b.disabled.length ? t('trait.gunLost') : '',
  ]
    .filter(Boolean)
    .join('　')
}
export function traitBook(dialog) {
  let selected
  const close = () => dialog.close()
  dialog.onclick = (e) => {
    if (e.target === dialog) close()
  }
  function draw(g) {
    const b = g.boats[selected]
    if (!b?.hp || !detected(g, b)) return close()
    const { perk, boss } = b
    const text = status(b)
    const equipment = [b.name, editions[b.skin]?.name, AMMO[b.loads[0]].name].filter(Boolean).join(' · ')
    dialog.style.setProperty('--inkTeam', seatColors[b.teamSlot])
    dialog.innerHTML = `<article>
   <button class="closeCard" aria-label="${t('trait.close')}">×</button>
   <div class="identity">${boatPortrait(b)}<div>
     <small>${seatCaption(g, b)}　/　${perk.role}</small>
     <h2 id="traitName">${perk.name}</h2>
     <strong class="durability">${t('stat.hp')} ${b.hp} / ${b.max}</strong>
     <span>${equipment}</span>
   </div></div>
   ${b.ship ? `<section><div><b>${b.ship.name}</b><em>${b.intercepts == null ? t('naval.role.' + b.ship.role) : t('world.charges', { count: b.intercepts })}</em></div>
   <p>${b.ship.desc}</p></section>` : ''}
   <section ${b.unit ? 'hidden' : ''}><div><b>★ ${perk.trait || t('trait.empty')}</b><em>${readiness(b, g.turn === selected) || ''}</em></div>
   <p>${perk.desc || t('trait.earn')}</p></section>
   ${boss ? `<section class="cheat"><div><b>${t('trait.exclusive', { name: boss.name })}</b><em>${b.bossUsed ? t('trait.used') : boss.secondShot ? (b.disabled.length ? t('trait.interrupted') : t('trait.second')) : t('trait.boss')}</em></div><p>${boss.desc}</p></section>` : ''}
   ${text ? '<div class="currentStatus">' + text + '</div>' : ''}
   <footer>${g.boats
     .filter((o) => o.hp > 0 && detected(g, o))
     .map((o) => {
       const name = g.local ? seatCaption(g, o) + ' · ' + o.perk.name : o.perk.name
       const badge = g.local ? `<span style="background:${seatColors[o.teamSlot]}">${t('local.player', { number: o.side + 1 })}</span>` : ''
       return `<button data-view="${o.side}" aria-pressed="${o.side === selected}" aria-label="${t('trait.view', { name })}">${boatPortrait(o)}${badge}</button>`
     })
     .join('')}</footer>
   </article>`
    dialog.querySelector('.closeCard').onclick = close
    for (const btn of dialog.querySelectorAll('[data-view]'))
      btn.onclick = () => {
        selected = Number(btn.dataset.view)
        draw(g)
        dialog.querySelector('[aria-pressed=true]')?.focus({ preventScroll: true })
      }
  }
  return {
    open(g, i) {
      selected = i
      draw(g)
      dialog.showModal()
    },
    update(g) {
      if (dialog.open) draw(g)
    },
    close,
  }
}
