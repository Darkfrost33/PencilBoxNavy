import { ROUTE, STATS, balance, unlocked, schoolMatch, saveSeason, rookie } from './season.js'
import { AMMO, CLASS, HERO, portrait, expression } from './roster.js'
import { FLEET } from './game.js'
import { MAPS, mapSketch } from './grounds.js'
import { preview } from './menus.js'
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
export function clubhouse(panel, board, s, start, exit) {
  let level = Math.min(s.cleared, ROUTE.length - 1)
  let confirm = false,
    local = !saveSeason(s),
    library = false
  function persist() {
    local = !saveSeason(s)
  }
  function handle(selector, fn) {
    const btn = panel.querySelector(selector)
    if (btn)
      btn.onclick = () => {
        audio.play('key')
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
      map = MAPS[opponent.map]
    const lineup = schoolMatch(s, level),
      hero = lineup.boats[0]
    const done = s.cleared === ROUTE.length,
      pts = balance(s)
    const actual = [
      hero.hp,
      Math.round(hero.perk.hit * 100) + '%',
      +(hero.speed * 5).toFixed(1) + 'cm',
      +hero.turn.toFixed(1) + '°',
    ]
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
    const choices = [
      [
        'hull',
        FLEET[s.hull].name,
        ['标准护卫船', '重装战列舰', '轻型快艇', '双炮双体舰'][s.hull],
        preview(board, s.ammo, 0, s.hull),
      ],
      ['ammo', AMMO[s.ammo].name, AMMO[s.ammo].desc, preview(board, s.ammo)],
    ]
    panel.innerHTML = `<div class="clubHeading"><h2 id="panelTitle">${done ? '全班制霸！' : '课间挑战赛'}</h2><span>${local ? '仅本次保留' : '已通关 ' + s.cleared + ' / 12'}</span></div>
  <nav class="route">${ROUTE.map(({ pilot }, n) => `<button data-stage="${n}" aria-label="第${n + 1}关 ${CLASS[pilot].name}" title="${CLASS[pilot].name}" ${n > s.cleared ? 'disabled' : ''} aria-pressed="${level === n}">${portrait(pilot)}<small>${n < s.cleared ? '✓' : pad(n + 1)}</small></button>`).join('')}</nav>
  <div class="clubGrid">
   <section class="logbook">
    <div class="clubPerson">${done ? expression(14) : portrait(HERO)}<div><b>小船长</b><small>${s.cleared ? '可分配 ' + pts + ' 点' : '初始属性 · 无加成'}</small></div></div>
    <div class="points">${STATS.map(([title, step], i) => `<div><span>${title}</span><strong>${actual[i]}</strong><button data-minus="${i}" aria-label="收回${title}" ${s.levels[i] ? '' : 'disabled'}>−</button><div class="rank">${[0, 1, 2, 3, 4].map((j) => '<i class="' + (j < s.levels[i] ? 'on' : '') + '"></i>').join('')}</div><button data-plus="${i}" aria-label="增加${title}" title="每点${step}" ${pts && s.levels[i] < 5 ? '' : 'disabled'}>+</button></div>`).join('')}</div>
    <button id="slot" ${s.cleared ? '' : 'disabled'}>${traitCard(s.trait)}${s.cleared ? '›' : ''}</button>
   </section>
   <section class="matchCard">
    <div class="clubPerson" title="${rival.trait} · ${rival.desc}">${portrait(opponent.pilot)}<div><b>${rival.name}</b><small>${FLEET[opponent.hull].name} · ${AMMO[opponent.ammo].name}</small></div><em>第 ${pad(level + 1)} 关</em></div>
    <div class="tactic">${mapSketch(opponent.map, lineup.boats)}<div><b>${map.name}</b><small>${map.hint}</small></div></div>
    <div class="gearPair" aria-label="我的出战装备">${choices.map(([key, name, desc, src]) => `<button data-kit="${key}" title="点击切换 · ${desc}"><img draggable="false" alt="" src="${src}"><b>${name} ›</b><small>${desc}</small></button>`).join('')}</div>
   </section>
  </div>
  <div class="clubFoot"><button class="paper clubBack">主菜单</button>${s.cleared ? '<button id="restartRun">' + (confirm ? '确认清空进度' : '重新闯关') + '</button>' : ''}<button id="launchStage" class="primary">${level < s.cleared ? '重温本关' : '开始挑战'}　›</button></div>`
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
    for (const [key] of choices)
      handle('[data-kit="' + key + '"]', () => update(() => (s[key] = (s[key] + 1) % 4)))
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
    handle('.clubBack', exit)
    handle('#launchStage', () => {
      persist()
      start(level)
    })
  }
  draw()
  panel.scrollTop = 0
}
