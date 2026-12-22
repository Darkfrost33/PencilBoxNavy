import {
  contest,
  availableGear,
  prizeAt,
  ROUTE,
  balance,
  unlocked,
  unlockedSkins,
  upgrades,
  schoolMatch,
  saveSeason,
  rookie,
} from './season.js'
import { AMMO, CLASS, HERO, captain, portrait, defeatedFace, expression, defaultSkin } from './roster.js'
import { t } from './i18n.js'
import { AP, FLEET, mobility } from './game.js'
import { mapFor, mapSketch } from './grounds.js'
import { STATS, statLabel } from './charts.js'
import { choose, preview } from './menus.js'
import * as audio from './sound.js'

const pad = (n) => String(n).padStart(2, '0')
export function defeat(loser) {
  return `<div class="defeat"><div class="still">${defeatedFace(loser.pilot)}</div>
    <div><strong>${loser.perk.name}</strong><p>${loser.perk.loss}</p></div></div>`
}
export function clubhouse(panel, board, s, start, exit, testing, ending) {
  let level = Math.min(s.cleared, ROUTE.length - 1)
  let confirm = false,
    local = testing || !saveSeason(s),
    library = false
  function persist() {
    local = testing || !saveSeason(s)
  }
  function handle(selector, fn) {
    const btn = panel.querySelector(selector)
    if (btn)
      btn.onclick = () => {
        if (selector !== '#launchStage') audio.play('key')
        fn()
      }
  }
  function update(fn) {
    confirm = false
    fn()
    persist()
    draw()
  }
  function draw() {
    const opponent = ROUTE[level],
      rival = CLASS[opponent.pilot],
      lineup = schoolMatch(s, level),
      map = mapFor(lineup),
      hero = lineup.boats[0],
      boss = lineup.boats[1].boss,
      mode = contest(lineup)
    const done = s.cleared === ROUTE.length,
      pts = balance(s)
    const actual = [hero.hp, Math.round(hero.perk.hit * 100) + '%', mobility(hero).move, mobility(hero).turn]
    const traitCard = (id) => {
      const p = CLASS[id]
      return (
        (p ? portrait(id) : expression(15)) +
        '<span><b>' +
        (p ? p.trait : t('club.none')) +
        '</b><small>' +
        (p ? p.desc : s.cleared ? t('club.empty') : t('club.unlock')) +
        '</small></span>'
      )
    }
    if (library) {
      panel.innerHTML =
        `<div class="clubHeading"><h2 id="panelTitle">${t('club.equip')}</h2><span>${t('club.one')}</span></div><section class="collection">` +
        [-1, ...unlocked(s)]
          .map(
            (id) =>
              '<button data-trait="' +
              id +
              '" aria-pressed="' +
              (id === s.trait) +
              '">' +
              traitCard(id) +
              '</button>',
          )
          .join('') +
        `</section><button class="paper clubBack">${t('club.back')}</button>`
      panel.querySelectorAll('[data-trait]').forEach(
        (btn) =>
          (btn.onclick = () => {
            audio.play('click')
            update(() => {
              s.trait = +btn.dataset.trait
              library = false
            })
          }),
      )
      handle('.clubBack', () => {
        library = false
        draw()
      })
      panel.scrollTop = 0
      return
    }
    const allowed = testing ? null : availableGear(s.cleared)
    const starter = !testing && !s.cleared
    const progress = __DEV__ && testing
      ? t('club.testing')
      : local ? t('club.local') : t('club.progress', { count: s.cleared, total: ROUTE.length })
    const rivalInfo = boss
      ? t(boss.id === 'doubleCheck' ? 'club.rep' : 'club.boss', { hp: lineup.boats[1].hp })
      : lineup.boats.length > 2
        ? t('club.others', { names: lineup.boats.slice(2).map((b) => b.perk.name).join(t('season.separator')) })
        : FLEET[opponent.hull].name + ' · ' + AMMO[opponent.ammo].name
    const tactics = boss
      ? `<strong class="trick">${t('trait.exclusive', { name: boss.name })}</strong>${boss.desc}`
      : mode ? t('club.survivor') : map.hint
    panel.className = 'club'
    panel.innerHTML = `<div class="clubHeading"><h2 id="panelTitle">${done ? t('club.won') : t('club.title')}</h2><span>${progress}</span></div>
  <nav class="route">${ROUTE.map(({ pilot }, n) => `<button data-stage="${n}" aria-label="${t('club.stageName', { number: n + 1, name: CLASS[pilot].name })}" title="${CLASS[pilot].name}" ${n > s.cleared ? 'disabled' : ''} aria-pressed="${level === n}">${portrait(pilot)}<small>${n < s.cleared ? '✓' : pad(n + 1)}</small></button>`).join('')}</nav>
  <div class="clubGrid">
   ${
     starter
       ? `<section class="starter">
      <div class="clubPerson">${portrait(HERO)}<div><b>${captain.name}</b><small>${t('club.starter')}</small></div></div>
      <div class="starterKit"><figure><img alt="" src="${preview(board, s.ammo, 0, s.hull)}"><figcaption>${FLEET[s.hull].name}</figcaption></figure><span>＋</span><figure><img alt="" src="${preview(board, s.ammo)}"><figcaption>${AMMO[s.ammo].name}</figcaption></figure></div>
   </section>`
       : `<section class="logbook">
    <div class="clubPerson">${done ? expression(14) : portrait(HERO)}<div><b>${captain.name}</b><small>${s.cleared ? t('club.points', { count: pts }) : t('club.noPoints')}</small></div></div>
    <small class="apNote">${t('hud.apHint', { ap: AP })}</small>
    <div class="points">${STATS.map((stat, i) => {
      const { name, step } = stat
      const marks = Array.from(
        { length: upgrades.limit },
        (_, j) => '<i class="' + (j < s.levels[i] ? 'on' : '') + '"></i>',
      )
      return `<div>
        ${statLabel(stat, actual[i])}<strong>${actual[i]}</strong>
        <button data-minus="${i}" aria-label="${t('club.refund', { name })}" ${s.levels[i] ? '' : 'disabled'}>−</button>
        <div class="rank">${marks.join('')}</div>
        <button data-plus="${i}" aria-label="${t('club.increase', { name })}" title="${t('club.upgrade', { step })}" ${pts && s.levels[i] < upgrades.limit ? '' : 'disabled'}>+</button>
      </div>`
    }).join('')}</div>
    <button id="slot" ${s.cleared ? '' : 'disabled'}>${traitCard(s.trait)}${s.cleared ? '›' : ''}</button>
   </section>`
   }
   <section class="matchCard">
    <div class="clubPerson">${portrait(opponent.pilot)}<div><b>${rival.name}</b><small>${rivalInfo}</small></div><em>${t('club.stage', { number: pad(level + 1) })}</em></div>
    <div class="rivalTrait"><b>${t('club.trait', { name: rival.trait })}</b><span>${rival.desc}</span></div>
    <div class="tactic">${mapSketch(opponent.map, lineup.boats, map)}<div><b>${mode ? mode + ' · ' : ''}${map.name}</b><small>${tactics}</small></div></div>
    ${starter ? `<div class="firstPrize">★　${t('club.prize', { name: prizeAt(1) })}</div>` : `<button id="editGear"><span>${FLEET[s.hull].name} · ${AMMO[s.ammo].name}</span><b>${allowed?.ammo.length === 1 ? t('club.hull') : t('club.gear')}　›</b></button>`}
   </section>
  </div>
  <div class="clubFoot">
    <button class="paper clubBack">${confirm ? t('club.cancel') : __DEV__ && testing ? t('club.console') : t('club.home')}</button>
    ${done ? `<button id="albumEnd">★ ${t('club.album')}</button>` : ''}
    ${s.cleared && !testing ? `<button id="restartRun">${confirm ? t('club.erase') : t('club.restart')}</button>` : ''}
    <button id="launchStage" class="primary">${level < s.cleared ? t('club.replay') : t('club.start')}　›</button>
  </div>`
    panel.querySelectorAll('[data-stage]').forEach(
      (b) =>
        (b.onclick = () => {
          level = +b.dataset.stage
          audio.play('key')
          confirm = false
          draw()
        }),
    )
    for (const [i] of STATS.entries()) {
      for (const k of ['plus', 'minus'])
        handle('[data-' + k + '="' + i + '"]', () => update(() => (s.levels[i] += k === 'plus' ? 1 : -1)))
    }
    handle('#albumEnd', ending)
    handle('#editGear', () => {
      confirm = false
      panel.className = 'assembly'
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
    handle('#slot', () => {
      confirm = false
      library = true
      draw()
    })
    handle('#restartRun', () => {
      if (!confirm) {
        confirm = true
        draw()
        return
      }
      update(() => {
        Object.assign(s, rookie())
        level = 0
        confirm = false
      })
    })
    handle('.clubBack', () => {
      if (!confirm) return exit()
      confirm = false
      draw()
    })
    handle('#launchStage', () => {
      persist()
      start(level)
    })
  }
  draw()
  panel.scrollTop = 0
}
