import { period } from './guard.js'
import { traitBook } from './traits.js'
import { ready, coach, learn } from './training.js'
import { cpuPlan, cpuArc } from './tactics.js'
import { lobby } from './network.js'
import { mapFor, wind } from './grounds.js'
import { prizeAt, ROUTE, rookie, readSeason, schoolMatch, graduate, saveSeason } from './season.js'
import { clubhouse, defeat } from './club.js'
import { lastRoster, saveRoster, copyRoster, roster } from './loadouts.js'
import { advance, boatVisible, HEAVY } from './effects.js'
import { AMMO, CLASS, portrait, springStep, shieldGain } from './roster.js'
import { notebook } from './notebook.js'
import { choose, opening, preview } from './menus.js'
import { Board } from './scene.js'
import { icon } from './icons.js'
import { Controls } from './controls.js'
import * as audio from './sound.js'
import { launch } from './physics.js'
import {
  sides,
  lever,
  velocity,
  propose,
  accept,
  RAD,
  AP,
  AP_UNIT,
  clamp,
  createMatch,
  active,
  target,
  isCPU,
  distance,
  rangeClass,
  gauge,
  estimate,
  commitPosition,
  repairAmount,
  applyBounce,
  applyImpact,
  finishShot,
} from './game.js'

const $ = (s) => document.querySelector(s)
const ids = Object.fromEntries([...document.querySelectorAll('[id]')].map((o) => [o.id, o]))
const { sea, overlay, panel, fire, notice, power, burst } = ids
const traits = traitBook(ids.traits)
const teamColors = ['var(--blue)', 'var(--red)', '#087b53', '#8645af']
const campaign = readSeason()
let run = campaign,
  testing = false,
  adjusting = false
let stage = null,
  ground = 0,
  reward = false,
  storedRun = true
let room = null,
  duel = null
const remote = () => !!duel && g.turn !== duel.side
let controls,
  healthTween = null
let config = [0, 1],
  pilots = [0, 1],
  skins = [],
  ammo = [0, 0],
  introEnd = 0,
  cpu = true,
  g,
  board,
  flight,
  menu = '',
  dialogBack = '',
  prevTime = 0,
  age = 0
let held = null,
  chargeAt = 0,
  ai = null,
  elapsed = 0,
  force = 0,
  noticeTime = 0,
  dirty = true,
  apLabel
let hit = false,
  stats,
  summary,
  currentTime = 0
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
let closeups = !reduce

for (const o of document.querySelectorAll('[data-icon]')) o.innerHTML = icon(o.dataset.icon)
ids.sound.innerHTML = icon('sound')
const labels = sides.map((side, i) => {
  const node = document.createElement('div')
  node.className = 'label team' + i + (i === 1 ? ' red' : '')
  node.style.setProperty('--team', teamColors[i])
  node.innerHTML =
    '<button class="pilot" aria-haspopup="dialog"></button><div class="nameplate">' +
    '<span></span><b></b></div><div class="hp"><em></em><div></div><i class="patch"></i><i class="barrier"></i></div><aside class="condition"></aside><aside class="skillPop" hidden></aside>'
  node.querySelector('.pilot').onclick = () => {
    if (menu || held || controls.pointer || !g.boats[i]?.hp) return
    traits.open(g, i)
    audio.play('key')
  }
  ids.labels.append(node)
  return node
})
const bars = Array.from({ length: AP / AP_UNIT }, () => {
  const o = document.createElement('i')
  ids.bars.append(o)
  o.innerHTML = '<span></span>'
  return o.firstChild
})
bindFire(fire)
function now() {
  return performance.now() / 1000
}
function announce(text, seconds = 1.5) {
  notice.textContent = text
  notice.classList.add('show')
  noticeTime = seconds
}
function reset(home = false) {
  traits.close()
  controls?.cancel()
  healthTween = null
  if (home) stage = null
  reward = false
  board.home = home
  g = home
    ? createMatch()
    : stage !== null
      ? schoolMatch(run, stage)
      : createMatch(config, cpu, pilots, ammo, ground)
  if (!home && stage === null) g.boats.forEach((b, i) => (b.skin = skins[i] ?? b.pilot))
  if (home || (testing && stage === null)) g.supply = null
  if (home) {
    Object.assign(g.boats[0], { x: 1.45, z: 3.68, angle: 0.46 })
    Object.assign(g.boats[1], { x: 5.48, z: -2.01, angle: Math.PI + 0.21 })
    g.boats[1].loads[0] = 3
    board.top = false
    board.high = 0
    ids.view.querySelector('span').textContent = '俯视'
  }
  board.reset(g)
  controls.reset()
  ids.labels.classList.toggle('melee', g.boats.length > 2)
  labels.forEach((o, i) => {
    o.hidden = !g.boats[i]
    if (o.hidden) return
    o.classList.remove('damaged', 'danger')
    o.querySelector('.skillPop').hidden = true
    o.dataset.conditions = ''
    o.querySelector('.pilot').innerHTML = portrait(g.boats[i].pilot)
    const btn = o.querySelector('.pilot')
    btn.title = btn.ariaLabel = '查看' + sides[i] + ' · ' + g.boats[i].perk.name + '的特性'
    o.dataset.sprinted = ''
  })
  ai = flight = held = null
  elapsed = 0
  hit = false
  dirty = true
  stats = g.boats.map(() => ({ shots: 0, hits: 0 }))
  summary = ''
  adjusting = false
  ids.koLines.hidden = burst.hidden = power.hidden = true
  notice.classList.remove('show')
  noticeTime = 0
  resume()
  refresh()
  document.body.classList.toggle('titleScreen', home)
  ids.home.hidden = !home
  menu = home ? 'home' : 'intro'
  ids.game.inert = true
  if (!home && !(testing && stage === null)) {
    ids.intro.innerHTML = opening(g)
    ids.intro.hidden = false
    audio.unlock()
    audio.play('opening')
    introEnd = now() + 1.46
  }
}
function goHome() {
  room?.close()
  room = duel = null
  testing = false
  run = campaign
  reset(true)
}
function rigLocked() {
  return (
    !!(menu && menu !== 'intro') ||
    controls.pointer ||
    board.voyage ||
    held ||
    remote() ||
    isCPU(g) ||
    g.phase !== 'aim'
  )
}
ids.arc.onpointerdown = () => {
  if (!rigLocked()) adjusting = true
}
for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'])
  ids.arc.addEventListener(event, () => {
    adjusting = false
  })
ids.arc.oninput = () => {
  if (rigLocked()) return updateGear()
  const b = active(g),
    v = Number(ids.arc.value) / 100
  const next = Math.abs(v) <= 0.035 ? 0 : v
  if (Math.round(next * 5) !== Math.round(b.shims[g.gun] * 5)) audio.play('slide')
  b.shims[g.gun] = next
  board.shadows()
  dirty = true
  updateGear()
  announce(ids.arc.ariaValueText, 1.2)
}
function updateGear() {
  const b = active(g),
    j = g.gun,
    idx = b.loads[j]
  ids.arc.disabled = remote() || g.phase !== 'aim' || isCPU(g) || !!board.voyage
  const shim = b.shims[j]
  const arm = lever(b, j)
  const v = velocity(0.65, b, j)
  const deg = Math.round(Math.atan2(v.up, v.flat) / RAD)
  const msg =
    shim > 0
      ? '支点垫高 ' + Math.round(arm.pad * 50) + ' mm'
      : shim < 0
        ? '尺尾垫高 ' + Math.round(arm.wedge * 50) + ' mm'
        : '标准支点'
  ids.arc.value = Math.round(shim * 100)
  ids.arc.ariaValueText = msg + ' · 出射约 ' + deg + '°'
  ids.rig.dataset.position = shim > 0 ? 'high' : shim < 0 ? 'low' : 'mid'
  ids.rig.title = ids.arc.ariaValueText
  if (!board.home && ids.ammo.dataset.type !== String(idx)) {
    ids.ammo.dataset.type = idx
    ids.ammo.title = AMMO[idx].name + ' · ' + AMMO[idx].desc + ' · 本局锁定'
    ids.ammo.ariaLabel = AMMO[idx].name + '，本局锁定'
    ids.ammo.querySelector('img').src = preview(board, idx)
  }
}
function refresh() {
  const b = active(g),
    side = sides[g.turn],
    robot = isCPU(g) || remote()
  document.documentElement.style.setProperty('--team', teamColors[g.turn])
  ids.round.textContent = String(g.round).padStart(2, '0')
  ids.controls.dataset.map = mapFor(g).name
  ids.round.parentElement.title = mapFor(g).name
  ids.wind.hidden = !wind(g)
  ids.wind.textContent = wind(g) > 0 ? '↓　风吹向桌前' : '↑　风吹向桌后'
  if (__DEV__ && testing)
    ids.round.parentElement.dataset.test = stage === null ? '试射' : '测试 ' + (stage + 1)
  else delete ids.round.parentElement.dataset.test
  let action =
    g.phase === 'charge' ? '蓄力' : g.phase === 'aim' ? '行动' : g.phase === 'over' ? '获胜' : '开炮'
  ids.turnText.textContent =
    side + action + (b.disabled.length ? ' 单炮' : b.guns.length > 1 ? ' ' + (g.gun + 1) + '/2' : '')
  if (g.phase === 'aim' && b.perk.skill === 'spring') {
    const { springCount, springEnd } = springStep(b, g.gun)
    ids.turnText.textContent +=
      ' · ' +
      (springCount
        ? '弹簧 ×' + springCount
        : springEnd
          ? springEnd > 0
            ? '长尺'
            : '短尺'
          : b.springEnd === 1
            ? '收尺'
            : b.springEnd === -1
              ? '伸尺'
              : '收或伸')
  }
  if (g.phase === 'aim' && b.stuck) ids.turnText.textContent += ' · 黏住'
  fire.disabled = !ready(g) || !!board.voyage || robot || !['aim', 'charge'].includes(g.phase)
  fire.classList.toggle('charging', g.phase === 'charge' && !robot)
  fire.querySelector('strong').textContent = board.voyage
    ? board.voyage.mode === 'aim'
      ? '转向中'
      : '航行中'
    : robot
      ? remote()
        ? '好友回合'
        : '电脑回合'
      : g.phase === 'charge'
        ? '松开发射'
        : g.phase === 'aim'
          ? '按住蓄力'
          : '发射中'
  if (!ready(g)) fire.querySelector('strong').textContent = '先出港'
  if (duel && !g.boats[duel.side].hp) fire.querySelector('strong').textContent = '出局观战'
  updateGear()
  controls?.sync()
  updateRange()
  for (let i = 0; i < g.boats.length; i++) {
    const o = labels[i],
      a = g.boats[i]
    if (a.sprinted && !o.dataset.sprinted) skillPop(i, '接力冲刺 · 体力已返还', 'heal')
    o.dataset.sprinted = a.sprinted ? 'yes' : ''
    o.hidden = !boatVisible(a, g.phase === 'flight' ? flight : null)
    o.classList.toggle('mine', duel?.side === i)
    o.querySelector('span').textContent =
      g.boats.length > 2
        ? (duel?.side === i ? '我方' : sides[i]) + (a.disabled.length ? '·单炮' : '')
        : a.disabled.length
          ? '双子·单炮'
          : a.name
    o.querySelector('b').innerHTML = a.hp + '<small> /' + a.max + '</small>'
    o.querySelector('.hp div').style.width = (a.hp / a.max) * 100 + '%'
    if (healthTween?.index !== i) o.querySelector('.hp em').style.width = (a.hp / a.max) * 100 + '%'

    o.title = [
      a.boss?.desc,
      a.name,
      a.shield ? '环绕盾 ×' + a.shield : '',
      a.stuck ? '可塑球 · 体力 −20' : '',
      a.perk.trait,
      a.perk.desc,
      a.spent ? '已使用' : '',
      a.detained ? '本回合禁止调尺' : '',
    ]
      .filter(Boolean)
      .join(' · ')
    o.classList.toggle('danger', a.hp > 0 && a.hp <= a.max * 0.28)
  }
  traits.update(g)
  updateAP()
}
function statusPlate(i) {
  const o = labels[i],
    b = g.boats[i],
    preview = i === g.turn ? board.pickup : null
  const heal = preview === 'repair' ? repairAmount(b) : 0
  const key = [
    b.hp,
    b.max,
    b.side,
    b.shield,
    preview,
    b.bossUsed,
    b.disabled.length,
    b.punished,
    b.painted,
    b.detained,
    b.stuck,
    b.springCount,
    b.perk.skill,
  ].join('/')
  if (o.dataset.conditions === key) return
  o.dataset.conditions = key
  o.classList.toggle('preShield', preview === 'shield')
  o.classList.toggle('preRepair', heal > 0)
  o.classList.toggle('shielded', !!b.shield)
  o.classList.toggle('painted', !!b.painted)
  o.classList.toggle('sticky', !!b.stuck)
  const patch = o.querySelector('.patch')
  patch.style.left = (100 * b.hp) / b.max + '%'
  patch.style.width = (100 * heal) / b.max + '%'
  const states = []
  function tag(cls, text) {
    states.push('<span class="' + cls + '">' + text + '</span>')
  }
  if (b.shield) tag('guard', '环绕盾 ×' + b.shield)
  if (preview === 'shield') tag('trial', '预览 · 盾 +' + shieldGain(b))
  if (heal) tag('mend', '预览 +' + heal)
  if (b.painted) tag('paint', '引爆 +18')
  if (b.stuck) tag('goo', '黏附 −20')
  if (b.boss)
    tag(
      'chief',
      b.bossUsed ? '零件已用' : b.boss.id === 'doubleCheck' && b.disabled.length ? '验算中断' : b.boss.name,
    )
  if (b.detained) tag('lock', b.punished ? '锁尺 · 留堂 −20' : '锁尺')
  if (b.springCount) tag('spring', '弹簧 +' + 15 * b.springCount + '%')
  const rack = o.querySelector('.condition')
  rack.innerHTML = states.join('')
  o.setAttribute('aria-label', sides[i] + b.name + ' 耐久 ' + b.hp + ' / ' + b.max + ' ' + rack.innerText)
}
function skillPop(i, text, type = 'skill') {
  const badge = labels[i].querySelector('.pilot')
  badge.animate(
    reduce
      ? [{ outline: '3px solid #ffd655' }, { outline: '3px solid #ffd655' }]
      : [
          { scale: 1 },
          { scale: 1.21, rotate: '-7deg', boxShadow: '0 0 0 4px #ffd655', offset: 0.23 },
          { scale: 1.06, rotate: '3deg', boxShadow: '0 0 0 8px #ffe07655', offset: 0.58 },
          { scale: 1 },
        ],
    { duration: 680, easing: 'ease-out' },
  )
  const node = labels[i].querySelector('.skillPop')
  node.getAnimations().forEach((a) => a.cancel())
  node.hidden = false
  node.textContent = text
  node.dataset.type = type
  const animation = node.animate(
    reduce
      ? [{ opacity: 1 }, { opacity: 1 }]
      : [
          { opacity: 0, translate: '0 6px', scale: 0.9 },
          { opacity: 1, translate: '0 0', scale: 1.08, offset: 0.12 },
          { opacity: 1, translate: '0 0', scale: 1, offset: 0.72 },
          { opacity: 0, translate: '0 -8px' },
        ],
    { duration: 1350, easing: 'ease-out' },
  )
  animation.onfinish = () => (node.hidden = true)
}
function updateRange() {
  if (g.boats.length > 2) {
    fire.title = '按住空格蓄力，远距直击增伤'
    return
  }
  const name = rangeClass(distance(g))
  const text = name + { 远距: ' · 直击增伤', 近距: ' · 易命中', 中距: ' · 均衡' }[name]
  fire.title = text + '，按住空格蓄力'
}
function updateAP() {
  const n = g.ap
  if (n === apLabel) return
  ids.ap.textContent = n
  bars.forEach((v, i) => (v.style.width = clamp(g.ap / AP_UNIT - i, 0, 1) * 100 + '%'))
  apLabel = n
}
function positionLabels(anchors) {
  const w = innerWidth,
    h = innerHeight,
    small = w < 690,
    flat = h < 520
  const offset = flat ? 9 : small ? 17 : 21
  const sample = labels.find((o) => !o.hidden)
  const width = sample.offsetWidth,
    ht = sample.offsetHeight
  const pts = anchors.map(({ x, y, bottom }, i) => {
    let left = clamp(x, width * 0.5 + 8, w - width * 0.5 - 8)
    let top = y - offset
    const controlsLeft = ids.pause.parentNode.getBoundingClientRect().left
    if (top < ht + (flat ? 52 : 82) && left + width / 2 > controlsLeft - 12)
      left = controlsLeft - width / 2 - 15
    const hidden = (board.zoom > 0.05 && g.turn === i) || x < 0 || x > w
    labels[i].style.opacity = hidden ? '0' : '1'
    labels[i].style.visibility = hidden ? 'hidden' : 'visible'
    const portrait = w / h < 1.18
    if (
      top < ht + 8 ||
      (Math.abs(left - w / 2) < width * 0.5 + 85 && top < ht + (small ? 149 : 100)) ||
      (portrait && y > h * 0.45)
    ) {
      if (bottom + ht + 25 < h - (small ? 180 : 104)) {
        top = bottom + ht + 16
        labels[i].classList.add('below')
      } else if (portrait) {
        top = y - offset
        left = clamp(left + (left >= w * 0.5 ? -1 : 1) * width * 0.91, width * 0.5 + 6, w - width * 0.5 - 6)
        labels[i].classList.remove('below')
      } else {
        top = ht + 16
        labels[i].classList.remove('below')
      }
    } else labels[i].classList.remove('below')
    if (i === 0 && !ids.harbor.hidden) {
      const port = ids.harbor.getBoundingClientRect()
      if (
        left + width / 2 > port.left - 10 &&
        left - width / 2 < port.right + 10 &&
        top > port.top - 9 &&
        top - ht < port.bottom + 9
      ) {
        if (port.top > ht + 100) {
          top = port.top - 12
          labels[i].classList.remove('below')
        } else left = clamp(port.right + width / 2 + 12, width / 2 + 8, w - width / 2 - 8)
      }
    }
    return [left, top]
  })
  if (pts.length > 2) {
    const used = []
    for (const [i, p] of pts.entries()) {
      if (labels[i].hidden || labels[i].style.opacity === '0') continue
      const clear = ([x, y]) =>
        !used.some(([a, b]) => Math.abs(x - a) < width + 6 && Math.abs(y - b) < ht + 22)
      if (!clear(p)) {
        const choices = used.flatMap(([x, y]) => [
          [x - width - 8, p[1]],
          [x + width + 8, p[1]],
          [p[0], y - ht - 25],
          [p[0], y + ht + 25],
        ])
        const score = ([x, y]) => Math.hypot(x - p[0], y - p[1])
        const free = choices
          .filter(([x, y]) => x >= width / 2 + 5 && x <= w - width / 2 - 5 && y > ht + 12 && y < h - 92)
          .filter(clear)
          .sort((a, b) => score(a) - score(b))[0]
        if (free) [p[0], p[1]] = free
      }
      used.push(p)
    }
  } else if (Math.abs(pts[0][0] - pts[1][0]) < width + 8 && Math.abs(pts[0][1] - pts[1][1]) < ht + 6) {
    const j = pts[0][0] < pts[1][0] ? 0 : 1
    const middle = clamp((pts[0][0] + pts[1][0]) * 0.5, width + 12, w - width - 12)
    pts[j][0] = middle - width / 2 - 4
    pts[1 - j][0] = middle + width / 2 + 4
  }
  for (let i = 0; i < g.boats.length; i++) {
    labels[i].querySelector('.condition').classList.toggle('low', pts[i][1] - ht < 23)
    labels[i].style.left = Math.round(pts[i][0]) + 'px'
    labels[i].style.top = Math.round(pts[i][1]) + 'px'
  }
}
function startCharge() {
  chargeAt = now()
  g.phase = 'charge'
  force = 0
  notice.classList.remove('show')
  if (!isCPU(g)) {
    power.hidden = false
    meter(0)
  }
  audio.play('load')
  refresh()
}
function meter(p) {
  updateRange()
  const b = active(g)
  const memory =
    b.perk.skill === 'memory' && Number.isFinite(b.lastPower) && Math.abs(p - b.lastPower) < 0.00001
  if (memory && !power.classList.contains('memory')) skillPop(g.turn, '记住刻度 · 停一拍')
  power.classList.toggle('memory', memory)
  ids.fill.style.clipPath = 'inset(' + (100 - p * 100) + '% 0 0 0)'
  ids.tip.style.bottom = p * 100 + '%'
}
function shoot(p, seed = Math.random()) {
  if (
    remote() &&
    active(g).perk.skill === 'memory' &&
    Number.isFinite(active(g).lastPower) &&
    p === active(g).lastPower
  )
    skillPop(g.turn, '记住刻度 · 停一拍')
  g.shotSeed = seed
  if (duel && !remote()) duel.fire(g, p)
  active(g).lastPower = p
  const before = active(g).shield
  const pickup = commitPosition(g)
  if (pickup) {
    announce(pickup, 1.5)
    const gained = active(g).shield - before
    skillPop(g.turn, gained ? '环绕盾 +' + gained : pickup, gained ? 'shield' : 'heal')
  }
  controls.history = []
  force = p

  stats[g.turn].shots++
  power.hidden = true
  g.phase = 'snap'
  elapsed = 0
  dirty = true
  audio.play('snap')
  refresh()
}
function down(source) {
  audio.unlock()
  if (menu || held || remote() || isCPU(g) || g.phase !== 'aim') return
  if (controls.pointer || board.voyage || adjusting || !ready(g)) return
  held = { source }
  startCharge()
}
function up(source) {
  if (!held || source !== held.source) return
  held = null
  if (menu) return
  if (g.phase === 'charge') shoot(gauge(now() - chargeAt, active(g)))
}
function cancelInput() {
  adjusting = false
  controls?.cancel()
  held = null
  if (g.phase === 'charge' && !isCPU(g)) {
    g.phase = 'aim'
    power.hidden = true
    refresh()
  }
}
function bindFire(btn) {
  btn.onpointerdown = (e) => {
    if (e.button !== 0 || held || btn.disabled) return
    e.preventDefault()
    btn.setPointerCapture(e.pointerId)
    down(e.pointerId)
  }
  btn.onpointerup = (e) => up(e.pointerId)
  btn.onpointercancel = btn.onlostpointercapture = (e) => {
    if (held?.source === e.pointerId) cancelInput()
  }
}
window.addEventListener('keydown', (e) => {
  if (!g || e.isComposing || e.defaultPrevented) return
  if (e.key === 'Escape') {
    // Let native dialogs handle their own cancel without also leaving the menu behind them.
    if (e.repeat) return e.preventDefault()
    if ($('dialog[open]') || menu === 'home') return
    e.preventDefault()
    if (menu) back()
    else if (controls.pointer || held) cancelInput()
    else show('pause')
    return
  }
  if (e.code !== 'Space' || e.ctrlKey || e.metaKey || e.altKey || menu || ids.traits.open) return
  e.preventDefault()
  if (!e.repeat) down('charge')
})
window.addEventListener('keyup', (e) => {
  if (e.code === 'Space') up('charge')
})
window.addEventListener('blur', () => {
  if (g) cancelInput()
})
document.addEventListener('visibilitychange', () => {
  audio.visibility(document.hidden)
  if (document.hidden && g && !duel && !menu && g.phase !== 'over') show('pause')
})
window.addEventListener('resize', () => {
  controls?.cancel()
  board?.resize()
  dirty = true
})
window.addEventListener('contextmenu', (e) => e.preventDefault())
window.addEventListener('pointerdown', () => audio.unlock())
function aiStep(dt) {
  if (!ai) ai = { ...cpuPlan(g), wait: 0.48, stage: g.followUp ? 2 : 0, clock: 0 }
  const a = ai,
    b = active(g)
  if ((a.wait -= dt) > 0) return
  if (a.stage === 3) {
    a.clock += dt
    if (a.clock > 0.15 + a.force * 0.62) shoot(a.force)
    return
  }
  if (!a.action) {
    if (a.stage === 0) {
      a.action = a.move
    } else if (a.stage === 1) {
      const limit = (b.turn * RAD * g.ap) / AP_UNIT,
        turn = clamp(a.angle, -limit, limit)
      a.action = propose(g, 'aim', { angle: turn })
    } else {
      const spring = b.perk.skill === 'spring'
      const v = spring
        ? b.springEnd === -1
          ? 0.72
          : 0.28
        : clamp(0.98 - distance(g) * 0.032 + Math.random() * 0.22, 0.08, 0.94)
      b.shims[g.gun] = cpuArc(g)
      const old = b.extensions[g.gun]
      a.action = propose(g, 'ruler', { value: clamp(v, old - g.ap / AP_UNIT, old + g.ap / AP_UNIT) })
    }
    if (a.action.mode !== 'aim' && !a.action.issue && a.action.effort > 0.015) {
      board.ghost = a.action
      a.wait = 0.31
      dirty = true
      return
    }
  }
  if (accept(g, a.action)) {
    board.travel(a.action)
    if (board.voyage?.mode === 'move') audio.play('sail')
    if (a.stage === 2) audio.play('slide')
  }
  a.action = board.ghost = null
  board.shadows()
  dirty = true
  a.stage++
  a.wait = 0.18
  if (a.stage === 3) {
    a.force = estimate(g)
    startCharge()
  } else refresh()
}
function scoreBounce(first) {
  if (!first.damage) return
  applyBounce(g, first)
  const side = first.victim
  labels[side].classList.add('damaged')
  for (const event of first.events || [])
    skillPop(event.side, event.text, event.skill === 'snack' ? 'heal' : 'skill')
  if (first.detonated && !first.events?.length) skillPop(side, '颜料引爆 +' + first.extra, 'paint')
  audio.play('ping')
  burst.hidden = false
  burst.className = first.damage >= HEAVY ? 'strong' : 'normal'
  burst.innerHTML = '<span>第一跳</span><b>−' + first.damage + '</b>'
  refresh()
}
function onImpact(result) {
  hit = true
  learn(g, result)
  result.scoreSide = board.screen(g.boats[result.victim]).x > innerWidth / 2 ? -1 : 1
  g.foe = result.victim
  const t = target(g)
  if (result.damage) {
    healthTween = { index: t.side, before: t.hp }
    const label = labels[t.side]
    if (result.damage >= 26 || result.fall) label.classList.add('damaged')
    if (closeups && (result.damage >= HEAVY || result.fall))
      ids.hitLight.animate([{ opacity: 0.62 }, { opacity: 0 }], { duration: 340, easing: 'ease-out' })
    if (result.damage > 12 || result.fall)
      audio.play(result.fall ? 'critical' : result.damage >= HEAVY ? 'heavy' : 'ping')
  }
  applyImpact(g, result)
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
            ? '颜料引爆 +' + contact.extra
            : '颜料炸弹 · 已附着'
          : event.text
      skillPop(event.side, text, type)
    }
  if (result.detonated && active(g).perk.skill !== 'paint')
    skillPop(t.side, '颜料引爆 +' + result.extra, 'paint')
  for (const side of new Set(result.breaks?.map((o) => o.victim)))
    skillPop(side, '盾牌破碎 · 拦截成功', 'shield')
  for (const other of result.others || []) {
    const v = g.boats[other.victim]
    skillPop(
      v.side,
      other.blocked ? '护盾破碎' : !v.hp ? '击沉！' : other.text + ' −' + other.damage,
      other.blocked ? 'shield' : 'skill',
    )
    if (other.damage) labels[v.side].classList.add('damaged')
  }
  if (result.rescued) audio.play('key')
  if (result.breaks?.length) audio.play('wood')
  if (result.lost) audio.play('heavy')
  if (t.hp <= 0) {
    flight.sinking = true
    flight.sunk = [result, ...(result.others || [])]
      .filter((hit) => !g.boats[hit.victim].hp)
      .map((hit) => hit.victim)
    flight.sinkAge = 0
    if (!result.fall) audio.play('sink')
  }
  if (result.opening?.damage || result.damage || result.lost || result.others?.some((o) => o.damage))
    stats[g.turn].hits++
  const direct = result.part !== 'desk'
  const title = result.fall
    ? '一击击沉！'
    : result.others?.length
      ? '同时命中 ' + (result.others.length + 1) + ' 艘'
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
      ? '<small>第一跳 −' +
        result.opening.damage +
        (result.damage && result.opening.victim === result.victim
          ? ' · 共 −' + (result.opening.damage + result.damage)
          : '') +
        '</small>'
      : '') +
    (result.detonated && result.extra ? '<small>含颜料伤害 +' + result.extra + '</small>' : '') +
    (result.lost ? '<small>还剩一门炮</small>' : result.damage ? '<b>−' + result.damage + '</b>' : '') +
    (!result.hits && direct && result.damage > 12 && !result.fall && result.part !== 'relay'
      ? '<small>' + result.range + ' · ' + Math.round(result.boost * 100) + '%' + '</small>'
      : '')
  if (result.fall) {
    burst.dataset.fall = result.fall
    burst.innerHTML =
      '<div class="finisher">' +
      portrait(active(g).pilot) +
      '<div><small>' +
      (result.fall === 'in' ? '内落 · 尺子跌入盒内' : '击飞 · 尺子飞出船外') +
      '</small><span>一击击沉！</span></div><b>−' +
      result.damage +
      '</b></div>'
    ids.koLines.hidden = !closeups
    if (closeups) flight.stop = 0.17
  }
  burst.hidden = false
  summary = result.fall ? result.text + '，一击致胜！' : result.text + '，' + t.name + '耐久归零'
  refresh()
}
function tickHealth(time) {
  if (!healthTween) return
  const { index, before } = healthTween,
    b = g.boats[index],
    o = labels[index]
  const tween = 1 - (1 - clamp(time / 0.47, 0, 1)) ** 3
  const n = Math.round(before + (b.hp - before) * tween)
  o.querySelector('b').innerHTML = n + '<small> /' + b.max + '</small>'
  o.querySelector('.hp em').style.width =
    (100 * (before + (b.hp - before) * clamp((time - 0.27) / 0.4, 0, 1))) / b.max + '%'
}
function onEnd() {
  if (duel?.side && !duel.queue.length) {
    if (!noticeTime) announce('等待房主结算…', 1)
    return
  }
  if (flight.relay) g.props[flight.relay.id].spent = true
  if (__DEV__ && testing && stage === null && flight.relay) {
    burst.hidden = true
    openConsole()
    return
  }
  finishShot(g)
  if (duel && !duel.settle(g)) return
  healthTween = null
  controls.reset()
  labels.forEach((o) => o.classList.remove('damaged'))
  hit = false
  ai = null
  ids.koLines.hidden = burst.hidden = true
  dirty = true
  board.shadows()
  if (g.phase === 'over') {
    if (stage !== null && graduate(run, g)) {
      reward = true
      storedRun = !testing && saveSeason(run)
    }
    audio.play((cpu && g.turn) || remote() ? 'loss' : 'win')
    refresh()
    show('over')
  } else {
    flight = null
    audio.play('turn')
    if (active(g).punished) announce('强制留堂 · 锁尺，本回合只有 40 点体力', 2)
    else if (active(g).stuck) announce('可塑球黏住了 · 本回合只有 40 点体力', 1.8)
    else if (active(g).detained) announce(sides[g.turn] + '本回合不能推拉尺子', 1.9)
    else if (g.followUp && active(g).boss?.id === 'doubleCheck') {
      skillPop(g.turn, '二次验算 · 增伤 25%')
      announce('班长第二炮 · 精度提升，伤害 +25%', 1.65)
    } else if (g.followUp) announce('第二把尺子就位，再来一炮！')
    else if (duel) announce(remote() ? '等待好友行动' : '轮到你了 · ' + sides[g.turn], 1.4)
    else if (!cpu) announce('轮到' + sides[g.turn] + '，请交换操作', 1.25)
    refresh()
  }
}
function loop() {
  const stamp = now(),
    dt = Math.min(stamp - prevTime, 0.108)
  prevTime = stamp
  requestAnimationFrame(loop)
  if (ids.traits.open && !duel) return
  if (menu === 'intro' && stamp >= introEnd) resume()
  if (menu && !dirty) return
  let kick = 0,
    impact = 0
  if (!menu) {
    duel?.pump(g, controls, board, shoot, () => {
      dirty = true
      refresh()
    })
    age += dt
    if (g.phase === 'aim' || g.phase === 'charge') g.shieldTime = (g.shieldTime + dt) % period
    if (noticeTime > 0 && (noticeTime -= dt) <= 0) notice.classList.remove('show')
    if (board.voyage) {
      board.voyage.age += dt
      if (board.voyage.age >= board.voyage.duration) {
        board.voyage = null
        refresh()
      }
      board.shadows()
      dirty = true
    } else if (isCPU(g) && ['aim', 'charge'].includes(g.phase)) aiStep(dt)
    if (g.phase === 'charge' && !isCPU(g)) meter(gauge(stamp - chargeAt, active(g)))
    if (g.phase === 'snap') {
      elapsed += dt
      kick = Math.min(1, elapsed / 0.085) ** 2
      if (elapsed >= 0.085) {
        g.phase = 'flight'
        flight = launch(g, force, closeups)
        if (flight.pierce) {
          skillPop(g.turn, '全垒打 · 穿透开启')
          announce('全垒打 · 穿透开启！', 1.5)
        }
      }
      board.shadows()
    } else if (g.phase === 'flight') {
      const before = flight.result
      const result = advance(flight, dt, !closeups)
      g.shieldTime = (flight.startClock + flight.elapsed) % period
      if (flight.rabbit && !flight.bounceFX) {
        flight.bounceFX = true
        audio.play('ricochet')
        scoreBounce(flight.rabbit.first)
        if (!flight.rabbit.first.damage) announce('小白兔 · 再跳一下！', 0.72)
      }
      if (flight.rabbit?.first.damage && !result) {
        const p = board.screen(flight.rabbit.first.hit)
        burst.style.left = clamp(p.x, 94, innerWidth - 94) + 'px'
        burst.style.top =
          clamp(p.y - 48 - 50 * (flight.elapsed - flight.rabbit.time), 116, innerHeight - 146) + 'px'
      }
      if (flight.skipped && !flight.bounceFX) {
        audio.play('ricochet')
        skillPop(g.turn, '水漂高手 · 弹起！')
        announce('水漂高手 · 再跳一下！', 1.1)
        flight.bounceFX = true
      }
      if (flight.relay && !flight.ricochet) {
        flight.ricochet = true
        audio.play('ricochet')
        announce('借力反弹！', 0.75)
      }
      if (!before && flight.result)
        audio.play(
          flight.result.part === 'cover'
            ? 'wood'
            : flight.result.part === 'gap'
              ? 'bubbles'
              : flight.result.part,
        )
      if (flight.cinema && !flight.whistled && flight.elapsed >= flight.cinema.start) {
        flight.whistled = true
        audio.play('rush')
      }
      kick = Math.exp(-flight.elapsed * 7) * Math.abs(Math.cos(flight.elapsed * 14))
      if (flight.result) {
        const t = flight.elapsed - flight.impactTime
        impact = Math.exp(-t * 6) * Math.sin(t * 30) * Math.min(1, flight.result.damage / 48)
      }
      if (result) {
        if (!hit) onImpact(result)
        const t = flight.elapsed - flight.impactTime - (flight.fallen ? 0.82 : 0)
        if (flight.sinking) {
          flight.sinkAge = t
          if (t >= 0.76 && !flight.submerged) {
            flight.submerged = true
            audio.play('bubbles')
          }
        }
        tickHealth(t)
        const large = result.damage > 12 || result.fall || result.lost
        const p = board.screen(large ? target(g) : result.hit)
        const side = result.scoreSide
        const x = large ? p.x + side * Math.min(innerWidth * 0.265, 320) : p.x
        burst.style.left = clamp(x, 90, innerWidth - 90) + 'px'
        burst.style.top = clamp(p.y + (large ? 26 : -18) - t * 44, 170, innerHeight - 135) + 'px'
        if (
          t >
          (flight.sinking && !reduce
            ? result.fall
              ? 2.46
              : 1.97
            : result.part === 'relay'
              ? 1.55
              : result.damage > 12
                ? 0.98
                : 0.88)
        )
          onEnd()
      }
      board.shadows()
    }
  }
  const movingView = Math.abs(+board.top - board.high) > 0.001
  if (
    !dirty &&
    !board.moving &&
    !flight &&
    !movingView &&
    g.phase !== 'snap' &&
    stamp - currentTime <
      (g.boats.some((b) => b.shield && b.hp) || board.pickup === 'shield' ? 0.016 : reduce ? 0.5 : 0.05)
  )
    return
  currentTime = stamp
  const anchors = board.frame(g, dt, age, flight, kick, impact)
  for (let i = 0; i < g.boats.length; i++) statusPlate(i)
  coach(g, ids, board)
  positionLabels(anchors)
  const drop = ids.supply
  drop.hidden = !g.supply || !!board.home || !!g.followUp || !['aim', 'charge'].includes(g.phase)
  if (!drop.hidden) {
    const p = board.screen(g.supply)
    const collecting = board.pickup
    const size = Math.abs(board.screen({ ...g.supply, x: g.supply.x + 1.18 }).x - p.x) * 2
    const bar = ids.controls.getBoundingClientRect()
    const below = p.y + size * 0.4
    const crowded = below + 30 >= bar.top && p.x > bar.left - 45 && p.x < bar.right + 45
    const shift = (p.x < innerWidth / 2 ? -1 : 1) * (size * 0.54 + 36)
    drop.style.left = clamp(p.x + (crowded ? shift : 0), 45, innerWidth - 45) + 'px'
    drop.style.top = (crowded ? p.y - 16 : below) + 'px'
    drop.style.width = Math.max(40, size) + 'px'
    drop.dataset.kind = g.supply.kind
    drop.classList.toggle('picked', collecting)
    drop.querySelector('b').textContent = collecting ? '开炮生效' : g.supply.label
  }
  dirty = false
}

// Battles are only replaced after the user starts a match in the selection screen.
function resume() {
  if (menu === 'intro') {
    for (const b of g.boats) {
      if (b.perk.skill === 'vip') skillPop(b.side, '限量护套 · 环绕盾 +' + b.shield, 'shield')
      else if (b.boss?.id === 'stay') skillPop(b.side, '强制留堂 · 环绕盾 +' + b.shield, 'shield')
    }
  }
  if (menu === 'intro' && duel)
    announce('你是' + sides[duel.side] + ' · ' + mapFor(g).name + ' · 蓝方先手', 2.8)
  else if (menu === 'intro' && g.boats[1].boss)
    announce(g.boats[1].boss.name + ' · ' + g.boats[1].boss.desc, 3.6)
  else if (menu === 'intro' && g.boats.length > 2) announce('你是蓝方 · 各自为战，留到最后获胜', 2.75)
  else if (menu === 'intro' && !g.ground)
    announce(
      g.map ? mapFor(g).name + ' · ' + mapFor(g).hint : '拖盒移动 · 推拉尺子 · 绕船拖动转向',
      2.75,
    )
  menu = ''
  dialogBack = ''
  ids.intro.hidden = true
  ids.home.inert = false
  ids.game.inert = false
  overlay.hidden = true
  panel.innerHTML = ''
  prevTime = now()
  dirty = true
  document.activeElement?.blur()
}
function back() {
  // Reuse the visible step's cancel action, including the room exit confirmation.
  const previous =
    panel.querySelector('.atlases .clubBack') || panel.querySelector('#previousStep, .clubBack, #roomExit')
  if (previous) return previous.click()
  if (menu === 'over') {
    if (stage !== null) return show('club', testing ? 'developer' : 'home')
    if (duel) return returnToLobby()
    if (__DEV__ && testing) return openConsole()
    return goHome()
  }
  return closeMenu()
}
function returnToLobby() {
  goHome()
  show('online', 'home')
}
function closeMenu() {
  if (menu === 'developer') return goHome()
  if (__DEV__ && dialogBack === 'developer') return openConsole()
  if (dialogBack === 'club') return show('club', testing ? 'developer' : 'home')
  if (dialogBack === 'home') goHome()
  else if (dialogBack) show(dialogBack)
  else resume()
}
function show(kind, origin = '', mode = cpu) {
  traits.close()
  cancelInput()
  menu = kind
  ids.home.inert = true
  panel.className = kind === 'setup' ? 'assembly' : kind === 'club' ? 'club' : kind === 'over' ? 'finish' : ''
  dialogBack = origin
  ids.game.inert = true
  overlay.hidden = false
  panel.innerHTML = ''
  if (kind === 'online') {
    room = lobby(
      panel,
      board,
      (setup, match) => {
        duel = match
        cpu = testing = false
        stage = null
        config = setup.types
        pilots = setup.pilots
        skins = setup.skins
        ammo = setup.ammo
        ground = setup.map
        reset()
      },
      (reason) => {
        if (
          reason &&
          duel &&
          (g.phase === 'over' ||
            (duel.side &&
              duel.queue.some(
                (m) =>
                  m.type === 'state' &&
                  Array.isArray(m.boats) &&
                  m.boats.filter((b) => b?.hp > 0).length === 1,
              )))
        )
          return
        goHome()
        if (typeof reason === 'string') {
          show('online', 'home')
          const reasonText = document.createElement('p')
          reasonText.setAttribute('role', 'alert')
          reasonText.textContent = reason
          panel.querySelector('h2').after(reasonText)
        }
      },
    )
    return
  }
  if (kind === 'club') {
    clubhouse(
      panel,
      board,
      run,
      (index) => {
        cpu = true
        stage = index
        reset()
      },
      __DEV__ && testing ? openConsole : goHome,
      testing,
      () => show('ending', 'club'),
    )
    return
  }
  if (__DEV__ && kind === 'developer') {
    consolePanel()
    return
  }
  if (kind === 'ending') {
    panel.className = 'graduation'
    panel.innerHTML =
      '<h2 id="panelTitle">全班制霸！</h2><div class="print"></div><footer>四年二班　·　课间十分钟 <strong>12 / 12</strong></footer><button class="primary" id="albumBack">' +
      (__DEV__ && origin === 'developer' ? '返回控制台' : '返回挑战赛') +
      '</button>'
    panel.querySelector('.print').append(ids.graduation.content.cloneNode(true))
    panel.querySelector('#albumBack').onclick = back
    audio.play('ending')
    panel.scrollTop = 0
    return
  }
  const titles = { setup: '选择角色', help: '课间规则', pause: '暂停对战', over: sides[g.turn] + '获胜！' }
  panel.innerHTML = '<h2 id="panelTitle">' + titles[kind] + '</h2>'
  function action(label, fn, primary = false) {
    const btn = document.createElement('button')
    btn.className = primary ? 'primary' : 'action paper'
    btn.textContent = label
    btn.onclick = () => {
      audio.play('key')
      fn()
    }
    panel.append(btn)
  }
  if (kind === 'help') {
    notebook(panel, back)
  }
  if (kind === 'setup') {
    const saved = lastRoster(mode)
    const pending = saved ? copyRoster(saved) : roster(mode)
    choose(panel, board, pending, {
      saved,
      warn: origin !== 'home' && origin !== 'over' && !!(stats[0].shots || g.ap < AP),
      cancel: closeMenu,
      start: () => {
        stage = null
        ground = pending.map || 0
        config = pending.types
        cpu = pending.cpu
        pilots = pending.pilots
        skins = pending.skins
        ammo = pending.ammo
        const stored = saveRoster(pending)
        reset()
        if (!stored) announce('本次搭配仅在当前窗口保留', 2.4)
      },
    })
    return
  }
  if (kind === 'pause') {
    panel.insertAdjacentHTML(
      'beforeend',
      '<p class="summary">第 ' +
        g.round +
        ' 回合　·　' +
        (stage !== null
          ? '第 ' + (stage + 1) + ' 关'
          : duel
            ? '联机 · 你是' + sides[duel.side]
            : cpu
              ? '人机对战'
              : '同屏双人') +
        '　·　' +
        sides[g.turn] +
        '行动</p>',
    )
    action('继续对战　Esc', resume, true)

    action('游戏规则', () => show('help', 'pause'))
    if (!reduce) {
      action('空中特写　' + (closeups ? '开' : '关'), () => {
        closeups = !closeups
        if (!closeups && flight) {
          flight.fxAge = undefined
          flight.cinema = null
        }
        show('pause')
      })
    }
    action('背景音乐　' + (audio.musicEnabled ? '开' : '关'), () => {
      audio.toggleMusic()
      show('pause')
    })
    if (window.chrome?.webview) action('切换全屏', () => window.chrome.webview.postMessage('fullscreen'))
    if (!duel) action('重新开始本局', reset)
    if (__DEV__ && testing) {
      if (stage !== null)
        action('测试本关胜利', () => {
          g.turn = 0
          g.gun = 0
          g.phase = 'over'
          g.foe = 1
          g.boats.slice(1).forEach((b) => (b.hp = 0))
          flight = null
          summary = '模拟胜利 · 临时测试'
          reward = graduate(run, g)
          storedRun = false
          show('over')
        })
      action('开发者控制台', openConsole)
    }
    action('返回主菜单', goHome)
  }
  if (kind === 'over') {
    const loser = target(g),
      winner = active(g)
    if (stage !== null)
      panel.querySelector('h2').textContent = g.turn
        ? '再接再厉'
        : stage === ROUTE.length - 1
          ? '全班制霸！'
          : '第 ' + (stage + 1) + ' 关胜利！'
    const line = reward
      ? '<div class="reward">★ 属性点 +1　解锁「' +
        CLASS[ROUTE[stage].pilot].trait +
        '」' +
        (!testing && prizeAt(run.cleared) ? '<br>新装备　' + prizeAt(run.cleared) : '') +
        (storedRun ? '' : ' · 仅本次保留') +
        '</div>'
      : ''
    panel.insertAdjacentHTML(
      'beforeend',
      defeat(loser) +
        line +
        '<div class="summary">' +
        winner.perk.name +
        ' · ' +
        g.round +
        ' 回合　' +
        summary +
        '</div>',
    )
    if (stage !== null) {
      if (g.turn) action('再战本关', reset, true)
      action(
        g.turn
          ? !testing && !run.cleared
            ? '返回整备'
            : '调整搭配'
          : stage === ROUTE.length - 1
            ? '查看通关纪念画'
            : reward
              ? '加点与下一关'
              : '返回挑战赛',
        () => (!g.turn && stage === ROUTE.length - 1 ? show('ending', 'club') : show('club', 'home')),
        !g.turn,
      )
    } else if (duel) {
      action('返回联机大厅', returnToLobby, true)
    } else if (__DEV__ && testing) {
      action('返回控制台', openConsole, true)
    } else {
      action('再来一局', reset, true)
      action('重新选人', () => show('setup', 'over'))
    }
    action('返回主菜单', goHome)
  } else {
    const close = document.createElement('button')
    close.id = 'close'
    close.className = 'square'
    close.innerHTML = icon('cross')
    close.ariaLabel = '关闭'
    panel.append(close)
    close.onclick = back
  }
  panel.scrollTop = 0
  panel.querySelector('.primary')?.focus({ preventScroll: true })
}
function openConsole() {
  testing = true
  run = rookie()
  show('developer', 'home')
}
function consolePanel() {
  panel.className = 'lab'
  panel.innerHTML =
    '<h2 id="panelTitle">开发者控制台</h2><p>选择关卡直接整备。测试进度独立，返回主菜单后丢弃。</p><div class="levels">' +
    ROUTE.map(
      ({ pilot }, i) =>
        '<button data-test-stage="' +
        i +
        '">' +
        portrait(pilot) +
        '<span><b>' +
        String(i + 1).padStart(2, '0') +
        '　' +
        CLASS[pilot].name +
        '</b><small>' +
        mapFor(schoolMatch(rookie(), i)).name +
        '</small></span></button>',
    ).join('') +
    '</div><div class="labActions"><button class="paper" id="devBack">主菜单</button><button class="paper" data-demo="out">试射 · 击飞</button><button class="paper" data-demo="in">试射 · 内落</button><button class="paper" data-demo="twin">试射 · 断炮</button><button class="paper" data-demo="pen">试射 · 铅笔</button><button class="paper" data-demo="gum">试射 · 橡皮</button><button class="primary" id="devEnd">预览通关画</button></div>'
  panel.querySelectorAll('[data-test-stage]').forEach(
    (btn, i) =>
      (btn.onclick = () => {
        run = { ...rookie(), cleared: i, hull: campaign.hull, ammo: campaign.ammo }
        audio.play('key')
        show('club', 'developer')
      }),
  )
  panel.querySelector('#devEnd').onclick = () => show('ending', 'developer')
  panel.querySelector('#devBack').onclick = goHome
  panel.querySelectorAll('[data-demo]').forEach(
    (btn) =>
      (btn.onclick = () => {
        // Recorded inputs only. Both demonstrations use the real flight solver.
        const demo = btn.dataset.demo
        config = [0, demo === 'twin' ? 3 : 1]
        pilots = [0, 1]
        skins = []
        ammo = [0, 0]
        stage = null
        ground = demo === 'pen' ? 3 : demo === 'gum' ? 4 : 0
        cpu = false
        reset()
        resume()
        accept(g, propose(g, 'aim', { angle: (demo === 'twin' ? 14 : 23) * RAD - active(g).angle }))
        notice.classList.remove('show')
        shoot(demo === 'twin' ? 0.56 : demo === 'in' ? 0.69 : demo === 'out' ? 0.59 : 0.49)
      }),
  )
  panel.scrollTop = 0
}
if (__DEV__) ids.developer.onclick = openConsole
ids.homeLogo.append($('.logo').cloneNode(true))
ids.intro.onclick = resume
ids.arcade.onclick = () => show('club', 'home')
ids.solo.onclick = () => show('setup', 'home', true)
ids.duo.onclick = () => show('setup', 'home', false)
ids.online.onclick = () => show('online', 'home')
ids.rules.onclick = () => show('help', 'home')

ids.help.onclick = () => show('help')
ids.pause.onclick = () => show('pause')
ids.view.onclick = () => {
  if (controls.pointer || board.voyage) return
  board.top = !board.top
  if (reduce) board.high = +board.top
  ids.view.querySelector('span').textContent = board.top ? '斜视' : '俯视'
  dirty = true
  audio.play('key')
}
ids.homeSound.onclick = ids.sound.onclick = () => {
  audio.unlock()
  audio.toggle()
  ids.homeSound.innerHTML = ids.sound.innerHTML = icon(audio.enabled ? 'sound' : 'mute')
  ids.homeSound.ariaLabel = ids.sound.ariaLabel = audio.enabled ? '关闭声音' : '开启声音'
}
overlay.onclick = (e) => {
  if (e.target === overlay && menu !== 'over') back()
}
try {
  board = new Board(sea)
  controls = new Controls(
    ids,
    board,
    () => g,
    () => !!menu || !!held || adjusting || remote(),
    announce,
    () => {
      dirty = true
      if (!controls.pointer) refresh()
    },
  )
  controls.replicate = (a) => (a ? duel?.action(a) : duel?.undo())
  goHome()
  requestAnimationFrame(loop)
} catch (error) {
  panel.innerHTML = '<h2>无法启动 3D 场景</h2><p>请使用支持 WebGL 2 的浏览器，并开启图形加速。</p>'
  overlay.hidden = false
  console.error(error)
}
