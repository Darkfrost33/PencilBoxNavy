import { active, isCPU } from './game.js'
import { seatLabel, seatColors, seatNames } from './formations.js'
import { mapFor } from './grounds.js'
import { t } from './i18n.js'
import { boatPortrait } from './roster.js'

const player = (b) => t('local.player', { number: b.side + 1 })
const human = (b) => b.controller === 'local'

export function localTurn(g) {
  const boat = active(g)
  if (g.naval) return t('world.turn')
  if (isCPU(g)) return t(g.boats.some(human) ? 'local.rules' : 'local.spectate')
  return t('local.handoff', { player: player(boat), team: seatLabel(boat), name: boat.perk.name })
}

export function localLoss(g) {
  const players = g.boats.filter(human)
  return players.length > 0 && !players.some((b) => b.team === active(g).team)
}

export function localOpening(g) {
  const teams = [...new Set(g.boats.map((b) => b.teamSlot))]
  return `<span class="ringing">${mapFor(g).name}</span>
    <span class="squadIntro">${teams.map((slot) => {
      const members = g.boats.filter((b) => b.teamSlot === slot)
      return `<span style="--squad:${seatColors[slot]}">
        <span>${members.map((b) => boatPortrait(b)).join('')}</span>
        <b>${g.naval ? t('country.' + g.countries[slot]) : seatNames[slot]}</b>
      </span>`
    }).join('')}</span>
    <span class="duel">${t(g.naval ? 'international.title' : 'home.custom')}</span><small>${t('intro.skip')}</small>`
}

export function localResults(g, stats) {
  const winner = active(g)
  const boats = [...g.boats].sort((a, b) =>
    Number(b.team === winner.team) - Number(a.team === winner.team) || a.teamSlot - b.teamSlot)
  return `<h2 id="panelTitle">${t('local.victory', { team: g.naval ? t('country.' + g.countries[winner.teamSlot]) : seatNames[winner.teamSlot] })}</h2>
    <table class="scoreSheet">
      <thead><tr><th>${t('local.standings')}</th><th>${t('local.control')}</th>
        <th>${t('local.fired')}</th><th>${t('local.hp')}</th></tr></thead>
      <tbody>${boats.map((b) => {
        const { hits, shots } = stats[b.side]
        return `<tr class="${b.team === winner.team ? 'won' : ''}" style="--squad:${seatColors[b.teamSlot]}">
          <th scope="row">${boatPortrait(b)}<span>${b.perk.name}<small>${g.naval ? b.ship.name : seatLabel(b) + ' · ' + player(b)}</small></span></th>
          <td>${t(human(b) ? 'local.human' : 'local.cpu')}</td>
          <td>${hits} / ${shots}</td><td>${Math.max(0, b.hp)}</td>
        </tr>`
      }).join('')}</tbody>
    </table>`
}
