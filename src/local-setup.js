import { TEAM_IDS, MAX_SEATS, presets, makeRoom, readRoom, roomError, addSeat, removeSeat, seatOrder, matchSpec } from './local-room.js'
import { seatColors, seatNames } from './formations.js'
import { ARENAS, MAPS, mapFor, mapSketch } from './grounds.js'
import { AMMO, CLASS, defaultSkin, portrait } from './roster.js'
import { FLEET } from './fleet.js'
import { editions } from './editions.js'
import { indexById, savedSlot, savedId } from './catalog.js'
import { startMatch } from './matches.js'
import { choose, preview } from './menus.js'
import { icon } from './icons.js'
import { t } from './i18n.js'
import * as audio from './sound.js'

const fields = ['pilot', 'hull', 'ammo']
const maps = [
  ...MAPS.map((ground) => ({ ground, map: ground.id })),
  ...ARENAS.filter(({ ground }) => ground.local).map(({ base, ground, id }) =>
    ({ ground, map: MAPS[base].id, arena: id })),
]
const gallery = [...maps].sort((a, b) => Number(!!b.arena) - Number(!!a.arena))
const colorOf = (team) => seatColors[TEAM_IDS.indexOf(team)]
const selected = (condition) => condition ? ' selected' : ''
const toSlots = (seat) => ({
  pilots: [indexById(CLASS, seat.pilot)], types: [indexById(FLEET, seat.hull)],
  ammo: [indexById(AMMO, seat.ammo)], skins: [savedSlot(editions, seat.skin)],
})

function seatRow(board, seat, index, number) {
  const player = t('local.player', { number })
  const team = TEAM_IDS.indexOf(seat.team)
  const { pilots: [pilot], types: [hull], ammo: [ammo], skins: [skin] } = toSlots(seat)
  const pictures = [
    portrait(pilot),
    `<img alt="" src="${preview(board, ammo, team, hull, skin ?? defaultSkin(pilot), true, pilot)}">`,
    `<img alt="" src="${preview(board, ammo)}">`,
  ]
  const names = [CLASS[pilot].name, FLEET[hull].name, AMMO[ammo].name]
  return `<div class="lineupRow" data-seat="${index}">
    <span class="turnNumber" title="${t('local.orderLabel', { number })}">${number}</span>
    <select data-team-select aria-label="${t('local.move', { player })}">
      ${TEAM_IDS.map((id, i) => `<option value="${id}"${selected(i === team)}>${seatNames[i]}</option>`).join('')}
    </select>
    <select data-controller="${seat.controller}" aria-label="${t('local.owner', { player })}">
      <option value="local"${selected(seat.controller === 'local')}>${t('local.human')}</option>
      <option value="cpu"${selected(seat.controller === 'cpu')}>${t('local.cpu')}</option>
    </select>
    ${fields.map((item, i) => `<button class="kitItem" data-edit="${item}"
      title="${names[i]}" aria-label="${t('local.edit', { player, item: t('local.' + item) })} · ${names[i]}">
      ${pictures[i]}<span>${names[i]}</span></button>`).join('')}
    <button class="cutSeat" data-remove title="${t('local.remove', { player })}" aria-label="${t('local.remove', { player })}">${icon('cross')}</button>
  </div>`
}

function mapImage(room, entry) {
  const { map, arena, ground } = entry
  const candidate = { ...room, map, arena }
  if (roomError(candidate)) return mapSketch(0, [], ground)
  const g = startMatch({ kind: 'local', spec: matchSpec(candidate) })
  return mapSketch(g.map, g.boats, mapFor(g))
}

function groupsFor(room) {
  return TEAM_IDS.map((id, slot) => ({
    id, slot, members: room.seats.flatMap((s, i) => s.team === id ? [i] : []),
  })).filter((group) => group.members.length)
}

// The room is a draft. Launching is the only operation that persists it.
// Switching teams and editing the map never touch the match being paused.
export function localSetup(panel, board, { cancel, start, replacing, current: match }) {
  const room = match ? matchSpec(match) : readRoom()
  let scroll = 0, pageScroll = 0
  const el = (selector) => panel.querySelector(selector)
  function selectMap(entry) {
    room.map = entry.map
    if (entry.arena) room.arena = entry.arena
    else delete room.arena
    draw()
  }
  function showMaps() {
    pageScroll = panel.scrollTop
    panel.className = 'assembly'
    panel.innerHTML = `<div class="atlases">
      <h2 id="panelTitle">${t('pick.map')}</h2>
      <div class="atlas">${gallery.map((entry) => {
        const { ground, arena, map } = entry
        return `<button class="${arena ? 'worldMap' : ''}" data-room-map="${arena ?? map}"
          aria-pressed="${room.map === map && room.arena === arena}">
          ${mapImage(room, entry)}<b>${ground.name}</b><small>${ground.hint}</small></button>`
      }).join('')}</div>
      <button class="paper clubBack">${t('local.editBack')}</button></div>`
    el('.clubBack').onclick = draw
    for (const button of panel.querySelectorAll('[data-room-map]'))
      button.onclick = () => selectMap(maps.find((e) => (e.arena ?? e.map) === button.dataset.roomMap))
    panel.scrollTop = 0
  }
  function editSeat(index, step, number) {
    pageScroll = panel.scrollTop
    const seat = room.seats[index], pending = toSlots(seat)
    panel.className = 'assembly seatEdit'
    panel.style.setProperty('--squad', colorOf(seat.team))
    choose(panel, board, pending, {
      edit: { step, label: t('local.player', { number }), team: TEAM_IDS.indexOf(seat.team) },
      cancel: draw,
      start: () => {
        seat.pilot = CLASS[pending.pilots[0]].id
        seat.hull = FLEET[pending.types[0]].id
        seat.ammo = AMMO[pending.ammo[0]].id
        seat.skin = savedId(editions, pending.skins[0])
        draw()
      },
    })
  }
  function draw() {
    if (panel.classList.contains('localSetup')) pageScroll = panel.scrollTop
    panel.className = 'localSetup'
    panel.style.removeProperty('--squad')
    delete panel.dataset.team
    delete panel.dataset.step
    const { seats } = room
    const groups = groupsFor(room), order = seatOrder(room)
    const size = seats.length, full = size === MAX_SEATS
    const humans = seats.filter((s) => s.controller === 'local').length
    const error = roomError(room)
    const spare = TEAM_IDS.find((id) => !seats.some((s) => s.team === id))
    const current = maps.findIndex((m) => m.map === room.map && m.arena === room.arena)
    const entry = maps[current]
    const count = t('local.size', { count: size, max: MAX_SEATS })
    const preset = presets.find((p) => p.teams.length === size &&
      order.every((id, i) => seats[id].team === p.teams[i]))
    const columns = ['team', 'control', ...fields]
    panel.innerHTML = `<div class="roomHeader">
      <h2 id="panelTitle">${icon('flag')}${t('home.custom')}</h2>
      <div class="formats" role="group" aria-label="${t('local.presets')}">
        ${presets.map(({ id }) => `<button data-format="${id}" aria-pressed="${preset?.id === id}">${t('local.preset.' + id)}</button>`).join('')}
      </div>
      <button class="square clubBack" id="localBack" aria-label="${t('pick.back')}">${icon('cross')}</button>
    </div>
    <div class="roomColumns">
      <div class="lineups">
        <div class="roomHeadings"><span>#</span>${columns.map((key) => `<span>${t('local.' + key)}</span>`).join('')}</div>
        <div class="squadsList">${groups.map(({ id, members, slot }) =>
          `<section data-squad="${id}" style="--squad:${seatColors[slot]}">
            <div class="squadTitle"><b>${icon('flag')}${t('local.teamSize', { team: seatNames[slot], count: members.length })}</b>
            <button data-add="${id}" ${full ? 'disabled' : ''} aria-label="${t('local.addTo', { team: seatNames[slot] })}"
              title="${full ? t('local.full') : t('local.add')}">＋ ${t('local.add')}</button></div>
            ${members.map((i) => seatRow(board, seats[i], i, order.indexOf(i) + 1)).join('')}
          </section>`).join('') || `<p>${t('local.empty')}</p>`}</div>
        <div class="roomCapacity"><b>${count}</b><span>${t('local.editHint')}</span>
          <button id="newTeam" ${spare ? '' : 'disabled'} title="${t(full ? 'local.splitHint' : 'local.newTeam')}">
            ${full ? icon('swap') : '＋'} ${t(full ? 'local.split' : 'local.newTeam')}</button>
        </div>
      </div>
      <div class="roomAside">
        <div class="roomChart">
          <div class="roomMapHeading"><b>${icon('anchor')}${t('local.map')}</b>
            <button id="prevMap" aria-label="${t('local.mapPrev')}">‹</button>
            <button id="nextMap" aria-label="${t('local.mapNext')}">›</button>
          </div>
          <button id="roomMap" aria-label="${t('local.change')} · ${entry.ground.name}">
            ${mapImage(room, entry)}<b>${entry.ground.name}${icon('arrow')}</b>
            <small>${entry.ground.hint}</small>
          </button>
        </div>
        <div class="deployment">
          <b>${t('local.order')}</b>
          <div class="turnOrder">${order.map((i) =>
            `<i title="${CLASS[indexById(CLASS, seats[i].pilot)].name}" style="--squad:${colorOf(seats[i].team)}">${portrait(indexById(CLASS, seats[i].pilot))}</i>`).join('')}</div>
          <small>${t('local.counts', { teams: groups.length, humans, cpus: size - humans })}</small>
        </div>
        <div class="roomLaunch">
          <small role="status" class="${error || replacing ? 'issue' : ''}">${t(error || (replacing ? 'local.replaceNote' : 'local.rules'))}</small>
          <button class="primary" id="launchLocal" ${error ? 'disabled' : ''}>${icon('play')}${t(replacing ? 'local.replace' : humans ? 'local.start' : 'local.watch')}</button>
        </div>
      </div>
    </div>`
    panel.scrollTop = pageScroll
    const list = el('.squadsList')
    list.scrollTop = scroll
    list.onscroll = () => { scroll = list.scrollTop }
    el('#localBack').onclick = cancel
    el('#roomMap').onclick = showMaps
    el('#prevMap').onclick = () => selectMap(maps[(current + maps.length - 1) % maps.length])
    el('#nextMap').onclick = () => selectMap(maps[(current + 1) % maps.length])
    el('#launchLocal').onclick = () => { if (!roomError(room)) start(room) }
    el('#newTeam').onclick = () => {
      if (!spare) return
      if (full) {
        const largest = groups.reduce((a, b) => b.members.length >= a.members.length ? b : a)
        seats[largest.members.at(-1)].team = spare
      } else addSeat(room, spare)
      draw()
      el(`[data-squad="${spare}"]`)?.scrollIntoView({ block: 'nearest' })
    }
    for (const button of panel.querySelectorAll('[data-format]')) {
      button.onclick = () => {
        const next = makeRoom(button.dataset.format)
        // Keep custom gear and controllers in turn order when regrouping.
        room.seats = next.seats.map((s, n) => ({ ...s, ...seats[order[n]], team: s.team }))
        scroll = 0
        audio.play('key')
        draw()
      }
    }
    for (const button of panel.querySelectorAll('[data-add]'))
      button.onclick = () => {
        addSeat(room, button.dataset.add)
        draw()
        el(`[data-seat="${room.seats.length - 1}"]`)?.scrollIntoView({ block: 'nearest' })
      }
    for (const row of panel.querySelectorAll('[data-seat]')) {
      const i = Number(row.dataset.seat), seat = seats[i]
      const team = row.querySelector('[data-team-select]'), control = row.querySelector('[data-controller]')
      team.onchange = () => {
        seat.team = team.value
        draw()
        el(`[data-seat="${i}"]`).scrollIntoView({ block: 'nearest' })
      }
      control.onchange = () => { seat.controller = control.value; draw() }
      row.querySelector('[data-remove]').onclick = () => { removeSeat(room, i); draw() }
      for (const button of row.querySelectorAll('[data-edit]'))
        button.onclick = () => editSeat(i, fields.indexOf(button.dataset.edit), order.indexOf(i) + 1)
    }
  }
  draw()
  panel.scrollTop = 0
}
