import {
  contest,
  availableGear,
  prizeAt,
  ROUTE,
  INTERNATIONAL,
  STAGES,
  stageNumber,
  totalCleared,
  cupUnlocked,
  stageAvailable,
  stageCleared,
  nextStage,
  cupLoadout,
  balance,
  unlocked,
  unlockedSkins,
  upgrades,
  schoolMatch,
  saveSeason,
  resetSeason,
  seasonSessionOnly,
} from './season.js'
import { isHomeTeam } from './recon.js'
import { AMMO, CLASS, HERO, captain, portrait, defeatedFace, expression, defaultSkin } from './roster.js'
import { t } from './i18n.js'
import { icon } from './icons.js'
import { AP, FLEET, mobility } from './game.js'
import { mapFor, mapSketch } from './grounds.js'
import { STATS, statLabel } from './charts.js'
import { choose, preview } from './menus.js'
import { cupBriefing, bindCup } from './cup-setup.js'
import * as audio from './sound.js'

const pad = (n) => String(n).padStart(2, '0')
export function defeat(loser) {
  return `<div class="defeat"><div class="still">${defeatedFace(loser.pilot)}</div>
    <div><strong>${loser.perk.name}</strong><p>${loser.perk.loss}</p></div></div>`
}
const country = (pilot) => t('country.' + pilot.country)
export function championAlbum() {
  if (import.meta.schoolOnly) return ''
  const lineup = INTERNATIONAL.map(({ pilot }) => pilot)
  lineup.splice(1, 0, HERO)
  const signatures = lineup.map((pilot) => {
    const person = pilot === HERO ? captain : CLASS[pilot]
    return `<figure${pilot === HERO ? ' class="captain"' : ''}>${portrait(pilot)}<figcaption>${person.name}<small>${country(person)}</small></figcaption></figure>`
  })
  return `<h2 id="panelTitle">${t('international.won')}</h2>
    <div class="signatures">${signatures.join('')}</div>
    <p>${t('international.finale')}</p>
    <footer>${t('international.title')} <strong>${INTERNATIONAL.length} / ${INTERNATIONAL.length}</strong></footer>
    <button class="primary" id="albumBack">${t('result.club')}</button>`
}
function traitCard(id, label, locked = false) {
  const p = CLASS[id]
  const owner = label ?? p?.name
  const skill = p ? p.trait : t('club.none')
  const description = p ? p.desc : t(locked ? 'club.unlock' : 'club.empty')
  return `${p ? portrait(id) : expression(15)}
    <span><b>${owner ? `<em class="skillOwner">${owner}</em>` : ''}${skill}</b>
      <small>${description}</small></span>`
}

function captainControls(s, hero, cup, stamp) {
  const pts = balance(s)
  const damage = (hero.perk.hit ?? 1) * (hero.ship?.power ?? 1)
  const actual = [hero.hp, Math.round(damage * 100) + '%', mobility(hero).move, mobility(hero).turn]
  const trait = cup ? cupLoadout(s).trait : s.trait
  const slotName = !import.meta.schoolOnly ? t(cup ? 'cup.mainSkill' : 'cup.schoolSkill') : t('club.equip')
  const points = `<div class="points">${STATS.map(({ name, step }, i) => {
    const marks = Array.from({ length: upgrades.limit },
      (_, j) => '<i class="' + (j < s.levels[i] ? 'on' : '') + '"></i>')
    return `<div>
      ${statLabel(STATS[i], actual[i])}<strong>${actual[i]}</strong>
      <button data-minus="${i}" aria-label="${t('club.refund', { name })}" ${s.levels[i] ? '' : 'disabled'}>−</button>
      <div class="rank">${marks.join('')}</div>
      <button data-plus="${i}" aria-label="${t('club.increase', { name })}" title="${t('club.upgrade', { step })}" ${pts && s.levels[i] < upgrades.limit ? '' : 'disabled'}>+</button>
    </div>`
  }).join('')}</div>`
  const slot = `<button id="slot" ${s.cleared ? '' : 'disabled'}>${traitCard(trait, slotName, !s.cleared)}${s.cleared ? '›' : ''}</button>`
  return { points, pts, slot, stamp, trait, slotName }
}

function schoolBriefing(board, s, lineup, { points, pts, slot, stamp }, allowed, testing) {
  const opponent = STAGES[lineup.stage]
  const done = s.cleared === ROUTE.length
  const rival = CLASS[opponent.pilot]
  const boss = lineup.boats[1].boss
  const mode = contest(lineup)
  const map = mapFor(lineup)
  const visible = lineup.boats.filter((boat) => isHomeTeam(lineup, boat))
  const starter = !testing && !s.cleared
  const rivalInfo = boss
    ? t(boss.id === 'doubleCheck' ? 'club.rep' : 'club.boss', { hp: lineup.boats[1].hp })
    : lineup.boats.length > 2
      ? t('club.others', { names: lineup.boats.slice(2).map((b) => b.perk.name).join(t('season.separator')) })
      : lineup.boats[1].name + ' · ' + AMMO[opponent.ammo].name
  const tactics = boss
    ? `<strong class="trick">${t('trait.exclusive', { name: boss.name })}</strong>${boss.desc}`
    : mode ? t('club.survivor') : map.hint
  const rivalCard = `<div><b>${rival.name}</b><small>${rivalInfo}</small></div>${stamp}`
  return `<div class="clubGrid">
   ${
     starter
       ? `<section class="starter">
      <div class="clubPerson">${portrait(HERO)}<div><b>${captain.name}</b><small>${t('club.starter')}</small></div></div>
      <div class="starterKit"><figure><img alt="" src="${preview(board, s.ammo, 0, s.hull)}"><figcaption>${FLEET[s.hull].name}</figcaption></figure><span>＋</span><figure><img alt="" src="${preview(board, s.ammo)}"><figcaption>${AMMO[s.ammo].name}</figcaption></figure></div>
   </section>`
       : `<section class="logbook">
    <div class="clubPerson">${done ? expression(14) : portrait(HERO)}<div><b>${captain.name}</b><small>${s.cleared ? t('club.points', { count: pts }) : t('club.noPoints')}</small></div></div>
    <small class="apNote">${t('hud.apHint', { ap: AP })}</small>
    ${points}
    ${slot}
   </section>`
   }
   <section class="matchCard">
    <div class="clubPerson">${portrait(opponent.pilot)}${rivalCard}</div>
    <div class="rivalTrait"><b>${t('club.trait', { name: rival.trait })}</b><span>${rival.desc}</span></div>
    <div class="tactic">${mapSketch(opponent.map, visible, map)}<div><b>${mode ? mode + ' · ' : ''}${map.name}</b><small>${tactics}</small></div></div>
    ${starter ? `<div class="firstPrize">★　${t('club.prize', { name: prizeAt(1) })}</div>` : `<button id="editGear"><span>${FLEET[s.hull].name} · ${AMMO[s.ammo].name}</span><b>${allowed?.ammo.length === 1 ? t('club.hull') : t('club.gear')}　›</b></button>`}
   </section>
  </div>`
}

function campaignHeading(s, cup, title, progress) {
  let stamp = '', switcher = ''
  if (!import.meta.schoolOnly) {
    const locked = !cupUnlocked(s)
    const label = locked ? t('international.locked') : t(cup ? 'club.title' : 'international.title')
    stamp = `<small class="chapterStamp">${t(cup ? 'cup.chapter2' : 'cup.chapter1')}</small>`
    switcher = `<button id="switchChapter" ${locked ? 'disabled' : ''}>${icon(locked ? 'flag' : 'swap')}${label}</button>`
  }
  return `<div class="clubHeading"><h2 id="panelTitle">${stamp}${title}</h2>${switcher}<span>${progress}</span></div>`
}

export function clubhouse(panel, board, s, start, exit, testing, ending, showCup = false) {
  function current(cup) {
    const world = cup && cupUnlocked(s)
    const next = nextStage(s, world)
    return next < 0 ? (world ? STAGES : ROUTE).length - 1 : next
  }
  let level = current(showCup)
  function handle(selector, fn) {
    const btn = panel.querySelector(selector)
    if (btn && !btn.disabled)
      btn.onclick = () => {
        if (selector !== '#launchStage') audio.play('key')
        fn()
      }
  }
  function update(fn) {
    fn()
    if (!testing) saveSeason(s)
    draw()
  }
  function confirmRestart() {
    if (panel.querySelector('#restartDialog')) return
    const dialog = document.createElement('dialog')
    dialog.id = 'restartDialog'
    dialog.setAttribute('aria-labelledby', 'restartTitle')
    dialog.setAttribute('aria-describedby', 'restartNote')
    const both = cupUnlocked(s)
    dialog.innerHTML = `<form method="dialog">
      <strong id="restartTitle">${t(both ? 'international.erase' : 'club.erase')}</strong>
      <p id="restartNote">${t('club.eraseNote', { count: totalCleared(s), total: both ? STAGES.length : ROUTE.length })}</p>
      <footer>
        <button id="keepProgress" class="paper" value="keep" autofocus>${t('club.keep')}</button>
        <button id="eraseProgress" class="primary" value="erase">${t('club.eraseAction')}</button>
      </footer>
    </form>`
    // The second click of a double-click belongs to Restart, even if the
    // browser dispatches it on the newly opened dialog or its backdrop.
    dialog.onmousedown = dialog.onclick = (event) => {
      if (event.detail > 1) event.preventDefault()
    }
    dialog.onkeydown = (event) => {
      if (event.repeat && event.key === 'Enter') event.preventDefault()
    }
    // The original stage, panel scroll and focus stay intact on cancel.
    dialog.onclose = () => {
      if (!dialog.isConnected) return
      dialog.remove()
      if (dialog.returnValue !== 'erase') return
      update(() => {
        resetSeason(s)
        level = 0
      })
      panel.scrollTop = 0
    }
    panel.append(dialog)
    dialog.showModal()
  }
  function openSkills(cup, { trait, slotName }) {
    const scroll = panel.scrollTop
    panel.className = 'club skillLibrary'
    panel.innerHTML = `<div class="clubHeading"><h2 id="panelTitle">${slotName}</h2>
      <span>${t(!import.meta.schoolOnly ? 'cup.skillHint' : 'club.one')}</span></div>
      <section class="collection">${[-1, ...unlocked(s)].map((id) =>
        `<button data-trait="${id}" aria-pressed="${id === trait}">${traitCard(id)}</button>`
      ).join('')}</section><button class="paper clubBack">${t('club.back')}</button>`
    for (const button of panel.querySelectorAll('[data-trait]')) {
      button.onclick = () => {
        audio.play('click')
        const id = Number(button.dataset.trait)
        update(() => {
          if (cup) s.cup = { ...cupLoadout(s), trait: id }
          else s.trait = id
        })
        panel.scrollTop = scroll
      }
    }
    handle('.clubBack', () => {
      draw()
      panel.scrollTop = scroll
    })
    panel.scrollTop = 0
  }
  function draw() {
    const cup = !import.meta.schoolOnly && level >= ROUTE.length
    const route = cup ? INTERNATIONAL : ROUTE
    const offset = cup ? ROUTE.length : 0
    const cleared = cup ? s.international ?? 0 : s.cleared
    const done = cleared === route.length
    const lineup = schoolMatch(s, level)
    const allowed = cup || testing ? null : availableGear(s.cleared)
    const progress = !import.meta.release && testing
      ? t('club.testing')
      : seasonSessionOnly() ? t('club.local') : t('club.progress', { count: cleared, total: route.length })
    const title = cup ? t(done ? 'international.won' : 'international.title') : t(done ? 'club.won' : 'club.title')
    const routeButton = ({ pilot }, n) => {
      const p = CLASS[pilot]
      const name = cup ? country(p) + ' · ' + p.name : p.name
      const won = stageCleared(s, n + offset)
      return `<button data-stage="${n + offset}" aria-label="${t('club.stageName', { number: n + 1, name })}" title="${name}" ${stageAvailable(s, n + offset) ? '' : 'disabled'} aria-pressed="${level === n + offset}">
        ${portrait(pilot)}${cup ? '<span>' + country(p) + '</span>' : ''}<small>${won ? '✓' : pad(n + 1)}</small>
      </button>`
    }
    const stamp = `<em>${t('club.stage', { number: pad(stageNumber(level)) })}</em>`
    const controls = captainControls(s, lineup.boats[0], cup, stamp)
    const briefing = !import.meta.schoolOnly && cup ? cupBriefing(board, lineup, controls)
      : schoolBriefing(board, s, lineup, controls, allowed, testing)
    panel.className = cup ? 'club international' : 'club'
    panel.innerHTML = `${campaignHeading(s, cup, title, progress)}
  <nav class="route">${route.map(routeButton).join('')}</nav>
  ${briefing}
  <div class="clubFoot">
    <button class="paper clubBack">${!import.meta.release && testing ? t('club.console') : t('club.home')}</button>
    ${done ? `<button id="albumEnd">★ ${t(cup ? 'international.album' : 'club.album')}</button>` : ''}
    ${s.cleared && !testing ? `<button id="restartRun" aria-haspopup="dialog">${t('club.restart')}</button>` : ''}
    <button id="launchStage" class="primary">${stageCleared(s, level) ? t('club.replay') : t('club.start')}　›</button>
  </div>`
    panel.querySelectorAll('[data-stage]:enabled').forEach(
      (b) =>
        (b.onclick = () => {
          level = +b.dataset.stage
          audio.play('key')
          draw()
        }),
    )
    for (const [i] of STATS.entries()) {
      for (const k of ['plus', 'minus'])
        handle('[data-' + k + '="' + i + '"]', () => update(() => (s.levels[i] += k === 'plus' ? 1 : -1)))
    }
    if (!import.meta.schoolOnly) handle('#switchChapter', () => {
      level = current(!cup)
      draw()
    })
    handle('#albumEnd', () => ending(cup))
    if (!import.meta.schoolOnly && cup) bindCup(panel, board, s, lineup, { handle, update, draw })
    else handle('#editGear', () => {
      panel.className = 'assembly'
      const opponent = STAGES[level]
      const kit = {
        allowed,
        cpu: true,
        pilots: [HERO, opponent.pilot],
        skin: defaultSkin(s.trait),
        skins: [s.skin ?? null, null],
        availableSkins: testing ? undefined : unlockedSkins(s),
        types: [s.hull, opponent.hull],
        ammo: [s.ammo, opponent.ammo],
        ship: (hull) => schoolMatch({ ...s, hull }, level).boats[0],
      }
      choose(panel, board, kit, {
        cancel: draw,
        start: () =>
          update(() => {
            s.hull = kit.types[0]
            s.ammo = kit.ammo[0]
            s.skin = kit.skins[0]
          }),
      })
    })
    handle('#slot', () => openSkills(cup, controls))
    handle('#restartRun', confirmRestart)
    handle('.clubBack', exit)
    handle('#launchStage', () => start(level))
  }
  draw()
  panel.scrollTop = 0
}
