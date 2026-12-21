import {
  contest,
  availableGear,
  prizeAt,
  ROUTE,
  balance,
  unlocked,
  schoolMatch,
  saveSeason,
  rookie,
} from './season.js'
import { AMMO, CLASS, HERO, portrait, expression } from './roster.js'
import { FLEET, mobility } from './game.js'
import { mapFor, mapSketch } from './grounds.js'
import { STATS, statLabel } from './charts.js'
import { choose, preview } from './menus.js'
import * as audio from './sound.js'

const pad = (n) => String(n).padStart(2, '0')
const lines = [
  '下次，我一定会算准的……',
  '呜哇！我的大铁盒！',
  '这回不算，再来一局！',
  '这可是我最新的笔盒呀！',
  '就差那么一点点！',
  '咦？我算错了哪一步？',
  '我的小船沉啦……',
  '下一发一定是全垒打！',
  '我明明把尺子摆稳了呀……',
  '哇啊！不许笑我！',
  '看来还得再备备课。',
  '下课时间到！都给我坐好！',
  '再试一次，我能行！',
]
export function defeat(loser) {
  const id = loser.pilot
  return (
    '<div class="defeat"><div class="still">' +
    expression(id === HERO ? 13 : id) +
    '</div><div><strong>' +
    loser.perk.name +
    '</strong><p>' +
    lines[id] +
    '</p></div></div>'
  )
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
        (p ? p.trait : '无特性') +
        '</b><small>' +
        (p ? p.desc : s.cleared ? '保留空位' : '击败对手解锁') +
        '</small></span>'
      )
    }
    if (library) {
      panel.innerHTML =
        '<div class="clubHeading"><h2 id="panelTitle">装备特性</h2><span>只能选 1 个</span></div><section class="collection">' +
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
        '</section><button class="paper clubBack">返回</button>'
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
    panel.className = 'club'
    panel.innerHTML = `<div class="clubHeading"><h2 id="panelTitle">${done ? '全班制霸！' : '课间挑战赛'}</h2><span>${__DEV__ && testing ? '开发测试 · 不存档' : local ? '仅本次保留' : '已通关 ' + s.cleared + ' / 12'}</span></div>
  <nav class="route">${ROUTE.map(({ pilot }, n) => `<button data-stage="${n}" aria-label="第${n + 1}关 ${CLASS[pilot].name}" title="${CLASS[pilot].name}" ${n > s.cleared ? 'disabled' : ''} aria-pressed="${level === n}">${portrait(pilot)}<small>${n < s.cleared ? '✓' : pad(n + 1)}</small></button>`).join('')}</nav>
  <div class="clubGrid">
   ${
     starter
       ? `<section class="starter">
      <div class="clubPerson">${portrait(HERO)}<div><b>小船长</b><small>初始装备</small></div></div>
      <div class="starterKit"><figure><img alt="" src="${preview(board, 0, 0, 0)}"><figcaption>飞星号</figcaption></figure><span>＋</span><figure><img alt="" src="${preview(board, 0)}"><figcaption>方块橡皮</figcaption></figure></div>
   </section>`
       : `<section class="logbook">
    <div class="clubPerson">${done ? expression(14) : portrait(HERO)}<div><b>小船长</b><small>${s.cleared ? '可分配 ' + pts + ' 点' : '初始属性 · 无加成'}</small></div></div>
    <small class="apNote">移动、转向、调尺共用 60 点体力</small>
    <div class="points">${STATS.map((stat, i) => {
      const { name, step } = stat
      const marks = Array.from(
        { length: 5 },
        (_, j) => '<i class="' + (j < s.levels[i] ? 'on' : '') + '"></i>',
      )
      return `<div>
        ${statLabel(stat, actual[i])}<strong>${actual[i]}</strong>
        <button data-minus="${i}" aria-label="收回${name}" ${s.levels[i] ? '' : 'disabled'}>−</button>
        <div class="rank">${marks.join('')}</div>
        <button data-plus="${i}" aria-label="增加${name}" title="每次升级${step}" ${pts && s.levels[i] < 5 ? '' : 'disabled'}>+</button>
      </div>`
    }).join('')}</div>
    <button id="slot" ${s.cleared ? '' : 'disabled'}>${traitCard(s.trait)}${s.cleared ? '›' : ''}</button>
   </section>`
   }
   <section class="matchCard">
    <div class="clubPerson">${portrait(opponent.pilot)}<div><b>${rival.name}</b><small>${
      boss
        ? (boss.id === 'doubleCheck' ? '班长 · ' : '首领 · ') + lineup.boats[1].hp + ' 耐久'
        : lineup.boats.length > 2
          ? '同场 · ' +
            lineup.boats
              .slice(2)
              .map((b) => b.perk.name)
              .join('、')
          : FLEET[opponent.hull].name + ' · ' + AMMO[opponent.ammo].name
    }</small></div><em>第 ${pad(level + 1)} 关</em></div>
    <div class="rivalTrait"><b>特性 · ${rival.trait}</b><span>${rival.desc}</span></div>
    <div class="tactic">${mapSketch(opponent.map, lineup.boats, map)}<div><b>${mode ? mode + ' · ' : ''}${map.name}</b><small>${boss ? '<strong class="trick">专属技 · ' + boss.name + '</strong>' + boss.desc : mode ? '各自为战，最后一艘船获胜' : map.hint}</small></div></div>
    ${starter ? `<div class="firstPrize">★　获胜解锁${prizeAt(1)}</div>` : `<button id="editGear"><span>${FLEET[s.hull].name} · ${AMMO[s.ammo].name}</span><b>${allowed?.ammo.length === 1 ? '更换笔盒' : '更改配装'}　›</b></button>`}
   </section>
  </div>
  <div class="clubFoot"><button class="paper clubBack">${confirm ? '取消' : __DEV__ && testing ? '控制台' : '主菜单'}</button>${done ? '<button id="albumEnd">★ 通关纪念画</button>' : ''}${s.cleared && !testing ? '<button id="restartRun">' + (confirm ? '确认清空进度' : '重新闯关') + '</button>' : ''}<button id="launchStage" class="primary">${level < s.cleared ? '重温本关' : '开始挑战'}　›</button></div>`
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
        skin: s.trait,
        skins: [s.skin ?? null, null],
        availableSkins: testing ? undefined : unlocked(s),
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
