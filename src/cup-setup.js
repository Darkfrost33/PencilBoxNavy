import { AP_UNIT, FLEET, mobility } from './game.js'
import { mapFor, mapSketch } from './grounds.js'
import { t } from './i18n.js'
import { icon } from './icons.js'
import { inspectGear } from './inspect-gear.js'
import { preview } from './menus.js'
import { NAVAL_CELL, SHIPS } from './naval.js'
import { AMMO, CLASS, portrait } from './roster.js'
import { cupLoadout, teammates } from './season.js'

const roleName = (role) => t('naval.role.' + role)
const cells = (value) => value === NAVAL_CELL ? t('cup.cell') : t('cup.cells', { n: value / NAVAL_CELL })
const grid = () => t('cup.grid', { meters: NAVAL_CELL * 0.05 })
const shots = (ship) => t('stat.shots', { count: FLEET[ship.hullSlot].guns.length })
const kitImage = (board, ship, boat) =>
  preview(board, ship.ammoSlot, boat.teamSlot, ship.hullSlot, boat.skin, false, boat.pilot)

function crewRow(board, boat) {
  const { ship, perk, pilot } = boat
  const role = roleName(ship.role)
  const main = ship.role === 'main'
  const person = `${portrait(pilot)}<span><b>${perk.name}</b>
    <small><em>${role}</em>${main ? '' : perk.trait}</small></span>`
  const stats = t('cup.view', { hp: boat.hp, range: cells(ship.sight) })
  return `<div class="cupCrew" data-role="${ship.role}">
    ${main ? `<div class="cupCaptain">${person}</div>` :
      `<button data-pilot-role="${ship.role}" title="${perk.desc}"
        aria-label="${t('cup.changePilot', { role, name: perk.name })}">${person}${icon('swap')}</button>`}
    <button ${main ? 'id="editGear"' : ''} data-ship-role="${ship.role}"
      aria-label="${t('cup.changeShip', { role, name: ship.name })}" title="${ship.desc}">
      <img alt="" src="${kitImage(board, ship, boat)}">
      <span><b>${ship.name}</b><small>${stats}</small></span>${icon('arrow')}
    </button>
  </div>`
}

export function cupBriefing(board, game, { points, pts, slot, stamp }) {
  const [hero, rival] = game.boats
  const allies = game.boats.filter((b) => b.team === hero.team)
  const enemies = game.boats.filter((b) => b.team !== hero.team)
  const home = t('country.' + hero.perk.country)
  const away = t('country.' + rival.perk.country)
  const map = mapFor(game)
  // A preview must not give away the opposition's coordinates in the fog.
  return `<div class="cupLineup">
    <section class="cupTeam">
      <div class="cupBanner">${icon('flag')}${t('cup.squad', { country: home })}</div>
      ${allies.map((boat) => crewRow(board, boat)).join('')}
      <div class="cupPoints"><b>${t('cup.upgrades')}</b><span>${t('club.points', { count: pts })}</span></div>
      ${points}${slot}
    </section>
    <section class="matchCard">
      <div class="cupBanner">${icon('flag')}${t('cup.opposition', { country: away })}${stamp}</div>
      <div class="cupRival">
        ${portrait(rival.pilot)}
        <div><b>${rival.perk.name}</b><small>${rival.perk.role}</small><small>${rival.name}</small></div>
        <button id="inspectKit" aria-label="${t('international.inspect')}">
          <img class="rivalKit" alt="${rival.name}" src="${kitImage(board, rival.ship, rival)}"><i>3D</i>
        </button>
      </div>
      <div class="rivalTrait"><b>${rival.perk.trait}</b><span>${rival.perk.desc}</span></div>
      <div class="cupFoes">${enemies.map(({ ship, hp }) => `
        <div title="${ship.desc}"><small>${roleName(ship.role)}</small><b>${ship.name}</b>
          <span>${t('cup.shipStats', { hp, shots: shots(ship), range: cells(ship.sight) })}</span>
        </div>`).join('')}
      </div>
      <div class="cupChart">${mapSketch(game.map, allies, map)}
        <div><b>${map.name}</b><small>${grid()}</small></div>
      </div>
      <small class="cupFog">${t('cup.fog')} ${t('stage.' + game.stageId + '.hint')}</small>
    </section>
  </div>`
}

// Compare base ship stats. The briefing above includes the captain's upgrades.
function shipCard(board, ship, boat) {
  const stats = [
    [t('stat.hp'), ship.hp], [t('stat.rate'), shots(ship)],
    [t('stat.hit'), Math.round(ship.power * 100) + '%'], [t('stat.move'), mobility(ship).move],
    [t('cup.sight'), cells(ship.sight)], [t('stat.turn'), mobility(ship).turn],
    [t('cup.shellSight'), cells(ship.shellSight)], [t('local.ammo'), AMMO[ship.ammoSlot].name],
  ]
  return `<button data-ship="${ship.id}" aria-pressed="${ship.id === boat.ship.id}">
    <img alt="" src="${kitImage(board, ship, boat)}">
    <span class="shipCaption"><b>${ship.name}</b><small>${ship.desc} ${t('cup.flare', { count: ship.flareShots })}</small></span>
    <span class="shipStats">${stats.map(([label, value]) =>
      `<span>${label}<b>${value}</b></span>`).join('')}</span>
  </button>`
}

function crewCard(pilot, selected, taken) {
  const p = CLASS[pilot]
  return `<button data-teammate="${pilot}" aria-pressed="${selected}" ${taken ? 'disabled' : ''}>
    ${portrait(pilot)}
    <span><b>${p.name}</b><em>${taken ? t('cup.assigned') : p.trait}</em><small>${p.desc}</small></span>
  </button>`
}

export function bindCup(panel, board, season, game, { handle, draw, update }) {
  handle('#inspectKit', () => inspectGear(board, game.boats[1]))
  function picker(title, hint, list, field, attribute) {
    const scroll = panel.scrollTop
    panel.className = 'club cupPicker'
    panel.innerHTML = `<h2 id="panelTitle">${title}</h2><div class="pickerHint">${hint}</div>${list}
      <button class="paper clubBack" id="previousStep">${t('club.back')}</button>`
    panel.scrollTop = 0
    handle('#previousStep', () => {
      draw()
      panel.scrollTop = scroll
    })
    for (const choice of panel.querySelectorAll('[data-' + attribute + ']')) {
      const id = choice.dataset[attribute]
      handle(`[data-${attribute}="${id}"]`, () => {
        update(() => {
          season.cup = { ...cupLoadout(season), [field]: attribute === 'ship' ? id : Number(id) }
        })
        panel.scrollTop = scroll
      })
    }
  }
  for (const boat of game.boats.filter((b) => b.team === game.boats[0].team)) {
    const { role } = boat.ship
    const label = { role: roleName(role) }
    handle(`[data-ship-role="${role}"]`, () => {
      const cards = SHIPS.filter((ship) => ship.role === role).map((ship) => shipCard(board, ship, boat))
      picker(t('cup.pickShip', label), t('cup.shipHint', { ap: AP_UNIT }) + ' · ' + grid(),
        `<section class="shipChoices">${cards.join('')}</section>`, role, 'ship')
    })
    if (role === 'main') continue
    handle(`[data-pilot-role="${role}"]`, () => {
      const used = cupLoadout(season)
      const other = role === 'scout' ? used.supportPilot : used.scoutPilot
      const cards = teammates(season).map((id) => crewCard(id, id === boat.pilot, id === other))
      picker(t('cup.crewTitle', label), t('cup.crewNote'),
        `<section class="collection">${cards.join('')}</section>`, role + 'Pilot', 'teammate')
    })
  }
}
