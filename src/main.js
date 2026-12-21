import { cpuPlan, cpuArc } from './tactics.js'
import { ARCS, mapFor } from './grounds.js'
import { ROUTE, readSeason, schoolMatch, graduate, saveSeason } from './season.js'
import { clubhouse, defeat } from './club.js'
import { lastRoster, saveRoster, copyRoster, roster } from './loadouts.js'
import { advance, HEAVY } from './effects.js'
import { AMMO, CLASS, portrait } from './roster.js'
import { choose, opening, rules, preview } from './menus.js'
import { Board } from './scene.js'
import { icon } from './icons.js'
import { Controls } from './controls.js'
import * as audio from './sound.js'
import { launch } from './physics.js'
import {
  propose,
  accept,
  RAD,
  AP,
  clamp,
  createMatch,
  active,
  target,
  isCPU,
  distance,
  rangeClass,
  gauge,
  estimate,
  finishShot,
} from './game.js'

const $ = (s) => document.querySelector(s)
const ids = Object.fromEntries([...document.querySelectorAll('[id]')].map((o) => [o.id, o]))
const { sea, overlay, panel, fire, notice, power, burst } = ids
const sides = ['蓝方', '红方']
const run = readSeason()
let stage = null,
  ground = 0,
  reward = false,
  storedRun = true
let controls,
  healthTween = null
let config = [0, 1],
  pilots = [0, 1],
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
  node.className = 'label' + (i ? ' red' : '')
  node.innerHTML =
    '<i class="pilot"></i><div class="nameplate">' +
    '<span></span><b></b></div><div class="hp"><em></em><div></div></div>'
  ids.labels.append(node)
  return node
})
const bars = Array.from({ length: AP }, () => {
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
  labels.forEach((o, i) => {
    o.classList.remove('damaged', 'danger')
    o.querySelector('.pilot').innerHTML = portrait(g.boats[i].pilot)
    o.querySelector('.pilot').title = g.boats[i].perk.name
  })
  ai = flight = held = null
  elapsed = 0
  hit = false
  dirty = true
  stats = g.boats.map(() => ({ shots: 0, hits: 0 }))
  summary = ''
  burst.hidden = power.hidden = true
  notice.classList.remove('show')
  noticeTime = 0
  resume()
  refresh()
  document.body.classList.toggle('titleScreen', home)
  ids.home.hidden = !home
  menu = home ? 'home' : 'intro'
  ids.game.inert = true
  if (!home) {
    ids.intro.innerHTML = opening(g)
    ids.intro.hidden = false
    audio.unlock()
    audio.play('bell')
    introEnd = now() + 1.46
  }
}
function goHome() {
  reset(true)
}
ids.arc.onclick = () => {
  if (menu || controls.pointer || board.voyage || held || isCPU(g) || g.phase !== 'aim') return
  const b = active(g)
  b.arc = (b.arc + 1) % ARCS.length
  audio.play('key')
  announce(ARCS[b.arc].name + ' · ' + ARCS[b.arc].desc)
  refresh()
}
function updateGear() {
  const b = active(g),
    j = g.gun,
    idx = b.loads[j]
  ids.arc.disabled = g.phase !== 'aim' || isCPU(g) || !!board.voyage
  ids.arc.querySelector('span').textContent = ARCS[b.arc].name
  ids.arc.dataset.arc = b.arc
  ids.arc.title = '切换弹道 · ' + ARCS[b.arc].desc
  ids.arc
    .querySelector('path')
    .setAttribute('d', ['M3 25 Q18 -10 36 25', 'M4 25 Q18 -21 36 25', 'M3 25 Q18 4 36 25'][b.arc])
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
    robot = isCPU(g)
  document.documentElement.style.setProperty('--team', g.turn ? 'var(--red)' : 'var(--blue)')
  ids.round.textContent = String(g.round).padStart(2, '0')
  ids.arc.parentElement.dataset.map = mapFor(g).name
  ids.round.parentElement.title = mapFor(g).name
  let action =
    g.phase === 'charge' ? '蓄力' : g.phase === 'aim' ? '行动' : g.phase === 'over' ? '获胜' : '开炮'
  ids.turnText.textContent = side + action + (b.guns.length > 1 ? ' ' + (g.gun + 1) + '/2' : '')
  fire.disabled = !!board.voyage || robot || !['aim', 'charge'].includes(g.phase)
  fire.classList.toggle('charging', g.phase === 'charge' && !robot)
  fire.querySelector('strong').textContent = board.voyage
    ? board.voyage.mode === 'aim'
      ? '转向中'
      : '航行中'
    : robot
      ? '电脑回合'
      : g.phase === 'charge'
        ? '松开发射'
        : g.phase === 'aim'
          ? '按住蓄力'
          : '发射中'
  updateGear()
  controls?.sync()
  updateRange()
  for (let i = 0; i < 2; i++) {
    const o = labels[i],
      a = g.boats[i]
    o.querySelector('span').textContent = a.name
    o.querySelector('b').innerHTML = a.hp + '<small> /' + a.max + '</small>'
    o.querySelector('.hp div').style.width = (a.hp / a.max) * 100 + '%'
    if (healthTween?.index !== i) o.querySelector('.hp em').style.width = (a.hp / a.max) * 100 + '%'
    o.classList.toggle('danger', a.hp > 0 && a.hp <= a.max * 0.28)
    o.setAttribute('aria-label', sides[i] + a.name + ' 耐久 ' + a.hp + ' / ' + a.max)
  }
  updateAP()
}
function updateRange() {
  const name = rangeClass(distance(g))
  const text = name + { 远距: ' · 直击增伤', 近距: ' · 易命中', 中距: ' · 均衡' }[name]
  fire.title = text + '，按住空格蓄力'
}
function updateAP() {
  const n = Math.round(g.ap * 100) / 100
  if (n === apLabel) return
  ids.ap.textContent = n
  bars.forEach((v, i) => (v.style.width = clamp(g.ap - i, 0, 1) * 100 + '%'))
  apLabel = n
}
function positionLabels(anchors) {
  const w = innerWidth,
    h = innerHeight,
    small = w < 690,
    flat = h < 520
  const offset = flat ? 9 : small ? 17 : 21
  const width = labels[0].offsetWidth,
    ht = labels[0].offsetHeight
  const pts = anchors.map(({ x, y, bottom }, i) => {
    let left = clamp(x, width * 0.5 + 8, w - width * 0.5 - 8)
    let top = y - offset
    const controlsLeft = ids.pause.parentNode.getBoundingClientRect().left
    if (top < ht + (flat ? 52 : 82) && left + width / 2 > controlsLeft - 12)
      left = controlsLeft - width / 2 - 15
    labels[i].style.opacity = (board.zoom > 0.05 && g.turn === i) || x < 0 || x > w ? '0' : '1'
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
    return [left, top]
  })
  if (Math.abs(pts[0][0] - pts[1][0]) < width + 8 && Math.abs(pts[0][1] - pts[1][1]) < ht + 6) {
    const j = pts[0][0] < pts[1][0] ? 0 : 1
    const middle = clamp((pts[0][0] + pts[1][0]) * 0.5, width + 12, w - width - 12)
    pts[j][0] = middle - width / 2 - 4
    pts[1 - j][0] = middle + width / 2 + 4
  }
  for (let i = 0; i < 2; i++) {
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
  ids.pct.textContent = Math.round(p * 100) + '%'
  ids.fill.style.clipPath = 'inset(' + (100 - p * 100) + '% 0 0 0)'
  ids.tip.style.bottom = p * 100 + '%'
}
function shoot(p) {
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
  if (menu || held || isCPU(g) || g.phase !== 'aim') return
  if (controls.pointer || board.voyage) return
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
  if (e.code !== 'Space' || e.ctrlKey || e.metaKey || e.altKey || menu) return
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
  if (document.hidden && g && !menu && g.phase !== 'over') show('pause')
})
window.addEventListener('resize', () => {
  controls?.cancel()
  board?.resize()
  dirty = true
})
window.addEventListener('contextmenu', (e) => e.preventDefault())
window.addEventListener('pointerdown', () => audio.unlock())
function aiStep(dt) {
  if (!ai) ai = { ...cpuPlan(g), wait: 0.48, stage: g.gun ? 2 : 0, clock: 0 }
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
      const limit = b.turn * RAD * g.ap,
        turn = clamp(a.angle, -limit, limit)
      a.action = propose(g, 'aim', { angle: turn })
    } else {
      const v = clamp(0.98 - distance(g) * 0.032 + Math.random() * 0.22, 0.08, 0.94)
      b.arc = cpuArc(g)
      const old = b.extensions[g.gun]
      a.action = propose(g, 'ruler', { value: clamp(v, old - g.ap, old + g.ap) })
    }
    if (!a.action.issue && a.action.cost > 0.015) {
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
function onImpact(result) {
  hit = true
  result.scoreSide = g.turn === 0 ? -1 : 1
  const t = target(g)
  if (result.damage) {
    healthTween = { index: 1 - g.turn, before: t.hp }
    const label = labels[1 - g.turn]
    if (result.damage >= 26 || result.fall) label.classList.add('damaged')
    if (closeups && (result.damage >= HEAVY || result.fall))
      ids.hitLight.animate([{ opacity: 0.62 }, { opacity: 0 }], { duration: 340, easing: 'ease-out' })
    if (result.damage > 12 || result.fall)
      audio.play(result.fall ? 'sink' : result.damage >= HEAVY ? 'heavy' : 'ping')
  }
  t.hp -= result.damage
  if (t.hp <= 0) {
    flight.sinking = true
    flight.sinkAge = 0
    if (!result.fall) audio.play('sink')
  }
  if (result.damage) stats[g.turn].hits++
  const direct = result.part !== 'desk'
  const title = result.fall ? '一击击沉！' : result.text
  burst.className = result.fall
    ? 'critical'
    : result.damage >= HEAVY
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
    (result.damage ? '<b>−' + result.damage + '</b>' : '') +
    (direct && result.damage > 12 && !result.fall
      ? '<small>' + result.range + ' ×' + result.boost.toFixed(2) + '</small>'
      : '')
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
  finishShot(g)
  healthTween = null
  controls.reset()
  labels.forEach((o) => o.classList.remove('damaged'))
  hit = false
  ai = null
  burst.hidden = true
  dirty = true
  board.shadows()
  if (g.phase === 'over') {
    if (stage !== null && graduate(run, g)) {
      reward = true
      storedRun = saveSeason(run)
    }
    audio.play(cpu && g.turn ? 'loss' : 'win')
    refresh()
    show('over')
  } else {
    flight = null
    audio.play('turn')
    if (g.gun) announce('第二把尺子就位，再来一炮！')
    else if (!cpu) announce('轮到' + sides[g.turn] + '，请交换操作', 1.25)
    refresh()
  }
}
function loop() {
  const stamp = now(),
    dt = Math.min(stamp - prevTime, 0.108)
  prevTime = stamp
  requestAnimationFrame(loop)
  if (menu === 'intro' && stamp >= introEnd) resume()
  if (menu && !dirty) return
  let kick = 0,
    impact = 0
  if (!menu) {
    age += dt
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
      }
      board.shadows()
    } else if (g.phase === 'flight') {
      const before = flight.result
      const result = advance(flight, dt, !closeups)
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
        const large = result.damage > 12 || result.fall
        const p = board.screen(large ? target(g) : result.hit)
        const side = result.scoreSide
        const x = large ? p.x + side * Math.min(innerWidth * 0.265, 320) : p.x
        burst.style.left = clamp(x, 90, innerWidth - 90) + 'px'
        burst.style.top = clamp(p.y + (large ? 26 : -18) - t * 44, 170, innerHeight - 135) + 'px'
        if (t > (flight.sinking && !reduce ? 1.97 : result.damage > 12 ? 0.98 : 0.88)) onEnd()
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
    stamp - currentTime < (reduce ? 0.5 : 0.05)
  )
    return
  currentTime = stamp
  const anchors = board.frame(g, dt, age, flight, kick, impact)
  positionLabels(anchors)
  dirty = false
}

// Battles are only replaced after the user starts a match in the selection screen.
function resume() {
  if (menu === 'intro')
    announce(g.map ? mapFor(g).name + ' · ' + mapFor(g).hint : '拖盒移动 · 推拉尺子 · 点桌面转向', 2.75)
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
  if (dialogBack === 'home') goHome()
  else if (dialogBack) show(dialogBack)
  else resume()
}
function show(kind, origin = '', mode = cpu) {
  cancelInput()
  menu = kind
  ids.home.inert = true
  panel.className = kind === 'setup' ? 'assembly' : kind === 'club' ? 'club' : kind === 'over' ? 'finish' : ''
  dialogBack = origin
  ids.game.inert = true
  overlay.hidden = false
  panel.innerHTML = ''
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
      goHome,
    )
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
    panel.insertAdjacentHTML('beforeend', rules)
    action('知道了', back, true)
  }
  if (kind === 'setup') {
    const saved = lastRoster(mode)
    const pending = saved ? copyRoster(saved) : roster(mode)
    choose(panel, board, pending, {
      saved,
      warn: origin !== 'home' && origin !== 'over' && !!(stats[0].shots || g.ap < AP),
      cancel: back,
      start: () => {
        stage = null
        ground = pending.map || 0
        config = pending.types
        cpu = pending.cpu
        pilots = pending.pilots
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
        (cpu ? '人机对战' : '同屏双人') +
        '　·　' +
        sides[g.turn] +
        '行动</p>',
    )
    action('继续对战', resume, true)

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
    action('重新开始本局', reset)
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
        CLASS[loser.pilot].trait +
        '」' +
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
          ? '调整搭配'
          : reward
            ? run.cleared === ROUTE.length
              ? '查看通关纪念册'
              : '加点与下一关'
            : '返回挑战赛',
        () => show('club', 'home'),
        !g.turn,
      )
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
  panel.querySelector('.primary').focus({ preventScroll: true })
}
ids.homeLogo.append($('.logo').cloneNode(true))
ids.intro.onclick = resume
ids.arcade.onclick = () => show('club', 'home')
ids.solo.onclick = () => show('setup', 'home', true)
ids.duo.onclick = () => show('setup', 'home', false)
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
    () => !!menu || !!held,
    announce,
    () => {
      dirty = true
      if (!controls.pointer) refresh()
    },
  )
  goHome()
  requestAnimationFrame(loop)
} catch (error) {
  panel.innerHTML = '<h2>无法启动 3D 场景</h2><p>请使用支持 WebGL 2 的浏览器，并开启图形加速。</p>'
  overlay.hidden = false
  console.error(error)
}
