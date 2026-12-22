import { detected, observeFleet, homeChart, impactVisible } from './recon.js'
import { startMatch } from './matches.js'
import practice from '../data/practice.json' with { type: 'json' }
import { localSetup } from './local-setup.js'
import { saveRoom, matchSpec } from './local-room.js'
import { localOpening, localResults, localTurn, localLoss } from './local-match-ui.js'
import { seatLabel } from './formations.js'
import { localizePage, t } from './i18n.js'
import { renderGear, renderHud, statusPlate, positionLabels } from './hud.js'
import { period } from './guard.js'
import { traitBook } from './traits.js'
import { ready, coach, learn } from './training.js'
import { cpuPlan, cpuArc, cpuRuler } from './tactics.js'
import { lobby } from './network.js'
import { mapFor } from './grounds.js'
import {
  prizeAt, ROUTE, STAGES, campaignWon, stageNumber, rookie, previewSeason, readSeason, schoolMatch, graduate, saveSeason,
} from './season.js'
import { clubhouse, championAlbum, defeat } from './club.js'
import { lastRoster, saveRoster, copyRoster, roster } from './loadouts.js'
import { advance, HEAVY } from './effects.js'
import { CLASS, boatPortrait, portrait } from './roster.js'
import { notebook } from './notebook.js'
import { choose, opening } from './menus.js'
import { Board } from './scene.js'
import { icon } from './icons.js'
import { Controls } from './controls.js'
import { syncScope, renderSight, toggleScope } from './scope.js'
import { rangeCard } from './range-card.js'
import * as audio from './sound.js'
import { launch } from './physics.js'
import {
  seatNames as sides,
  seatColors,
  propose,
  accept,
  RAD,
  AP,
  AP_UNIT,
  clamp,
  active,
  target,
  isCPU,
  gauge,
  estimate,
  commitPosition,
  applyBounce,
  applyImpact,
  finishShot,
} from './game.js'

localizePage({ ap: AP })
const $ = (s) => document.querySelector(s)
const ids = Object.fromEntries([...document.querySelectorAll('[id]')].map((o) => [o.id, o]))
const { sea, overlay, panel, fire, notice, power, burst } = ids
const traits = traitBook(ids.traits)
const campaign = readSeason()
let run = campaign,
  testing = false,
  adjusting = false
let stage = null,
  request,
  reward = false,
  storedRun = true
let room = null,
  duel = null
const remote = () => !!duel && g.turn !== duel.side
let controls,
  healthTween = null
let introEnd = 0,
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
const labels = sides.map((_, i) => {
  const node = document.createElement('div')
  node.className = 'label'
  node.innerHTML =
    '<button class="pilot" aria-haspopup="dialog"></button><div class="nameplate">' +
    '<span></span><b></b></div><div class="hp"><em></em><div></div><i class="patch"></i><i class="barrier"></i></div><aside class="condition"></aside><aside class="skillPop" hidden></aside>'
  node.querySelector('.pilot').onclick = () => {
    if (menu || held || controls.pointer || !g.boats[i]?.hp || !detected(g, g.boats[i])) return
    traits.open(g, i)
    audio.play('key')
  }
  ids.labels.append(node)
  return node
})
ids.maxAp.textContent = '/' + AP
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
function reset(next = request) {
  request = next
  const home = request.kind === 'home'
  const shot = request.kind === 'shot'
  traits.close()
  controls?.cancel()
  healthTween = null
  reward = false
  board.home = home
  board.scope = false
  g = startMatch(request, run)
  stage = g.stage ?? null
  if (home) {
    const locked = campaign.cleared < ROUTE.length
    ids.worldCup.disabled = locked
    ids.worldCup.title = locked ? t('international.locked') : t('international.title')
    ids.worldCup.querySelector('small').innerHTML = locked
      ? icon('lock') + campaign.cleared + '/' + ROUTE.length
      : t('local.preset.3v3')
    board.top = false
    board.high = 0
    ids.view.querySelector('span').textContent = t('hud.top')
  }
  board.reset(g)
  ids.game.classList.toggle('localMatch', !!g.local)
  ids.game.classList.toggle('naval', !!g.naval)
  ids.game.classList.toggle('worldArena', !!g.ground?.arena)
  controls.reset()
  ids.labels.classList.toggle('melee', g.boats.length > 2)
  ids.labels.classList.toggle('squads', g.local ? g.boats.length > 2 : !!g.boats[0].member)
  labels.forEach((o, i) => {
    o.hidden = !g.boats[i]
    if (o.hidden) return
    const { teamSlot } = g.boats[i]
    o.className = 'label team' + teamSlot + (teamSlot === 1 ? ' red' : '')
    o.dataset.team = teamSlot
    o.dataset.pilot = g.boats[i].pilot
    o.dataset.hull = g.boats[i].art
    o.style.setProperty('--team', seatColors[g.boats[i].teamSlot])
    o.querySelector('.skillPop').hidden = true
    o.dataset.conditions = ''
    o.querySelector('.pilot').innerHTML = boatPortrait(g.boats[i])
    const btn = o.querySelector('.pilot')
    btn.title = btn.ariaLabel = t('hud.pilot', { side: seatLabel(g.boats[i]), pilot: g.boats[i].perk.name })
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
  if (request.kind === 'practice') {
    menu = ''
    ids.game.inert = false
    announce(t(g.ground?.arena ? 'arena.brief' : 'play.teams'), 4)
  } else if (!home && !shot) {
    ids.intro.innerHTML = g.local ? localOpening(g) : opening(g)
    ids.intro.hidden = false
    audio.unlock()
    audio.play('opening')
    introEnd = now() + (g.local ? 2 : 1.46)
  }
}
function goHome() {
  room?.close()
  room = duel = null
  testing = false
  run = campaign
  reset({ kind: 'home' })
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
  if (rigLocked()) return renderGear(g, board, ids, remote())
  const b = active(g),
    v = Number(ids.arc.value) / 100
  const next = Math.abs(v) <= 0.035 ? 0 : v
  if (Math.round(next * 5) !== Math.round(b.shims[g.gun] * 5)) audio.play('slide')
  b.shims[g.gun] = next
  board.shadows()
  dirty = true
  renderGear(g, board, ids, remote())
  announce(ids.arc.ariaValueText, 1.2)
}
function refresh() {
  if (g.recon && g.phase === 'aim' && !board.voyage) observeFleet(g)
  renderHud(g, ids, labels, { board, duel, remote: remote(), stage, testing, healthTween, flight, skillPop })
  syncScope(g, ids, board)
  controls?.sync()
  traits.update(g)
  updateAP()
}
function skillPop(i, text, type = 'skill') {
  if (!detected(g, g.boats[i])) return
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
function updateAP() {
  const n = g.ap
  if (n === apLabel) return
  ids.ap.textContent = n
  bars.forEach((v, i) => (v.style.width = clamp(g.ap / AP_UNIT - i, 0, 1) * 100 + '%'))
  apLabel = n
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
  const b = active(g)
  if (g.ground?.arena) ids.powerNote.textContent = Math.round(p * 100) + '%'
  const memory =
    b.perk.skill === 'memory' && Number.isFinite(b.lastPower) && Math.abs(p - b.lastPower) < 0.00001
  if (memory && !power.classList.contains('memory')) skillPop(g.turn, t('pop.memory'))
  power.classList.toggle('memory', memory)
  ids.fill.style.clipPath = 'inset(' + (100 - p * 100) + '% 0 0 0)'
  ids.tip.style.bottom = p * 100 + '%'
}
function shoot(p, seed = Math.random()) {
  board.scope = false
  if (
    remote() &&
    active(g).perk.skill === 'memory' &&
    Number.isFinite(active(g).lastPower) &&
    p === active(g).lastPower
  )
    skillPop(g.turn, t('pop.memory'))
  g.shotSeed = seed
  if (duel && !remote()) duel.fire(g, p)
  active(g).lastPower = p
  const before = active(g).shield
  const pickup = commitPosition(g)
  if (pickup) {
    announce(pickup, 1.5)
    const gained = active(g).shield - before
    skillPop(g.turn, gained ? t('pop.shield', { count: gained }) : pickup, gained ? 'shield' : 'heal')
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
    else if (board.scope) switchScope()
    else show('pause')
    return
  }
  if (e.ctrlKey || e.metaKey || e.altKey || menu || ids.traits.open) return
  if (g.ground?.arena && e.code === 'KeyZ') {
    e.preventDefault()
    if (!e.repeat) switchScope()
    return
  }
  if (board.scope && (e.code === 'ArrowLeft' || e.code === 'ArrowRight') && e.target !== ids.arc) {
    e.preventDefault()
    if (!e.repeat) controls.nudge('aim', e.code === 'ArrowLeft' ? 1 : -1)
    return
  }
  if (e.code !== 'Space') return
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
      const v = cpuRuler(g)
      b.shims[g.gun] = cpuArc(g)
      const old = b.extensions[g.gun]
      a.action = propose(g, 'ruler', { value: clamp(v, old - g.ap / AP_UNIT, old + g.ap / AP_UNIT) })
    }
    if (a.action.mode !== 'aim' && !a.action.issue && a.action.effort > 0.015) {
      if (!g.recon || b.teamSlot === 0) board.ghost = a.action
      a.wait = 0.31
      dirty = true
      return
    }
  }
  if (accept(g, a.action)) {
    board.travel(a.action, g)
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
  if (first.detonated && !first.events?.length) skillPop(side, t('pop.paint', { damage: first.extra }), 'paint')
  audio.play('ping')
  burst.hidden = false
  burst.className = first.damage >= HEAVY ? 'strong' : 'normal'
  burst.innerHTML = '<span>' + t('pop.first') + '</span><b>−' + first.damage + '</b>'
  refresh()
}
function onImpact(result) {
  hit = true
  learn(g, result)
  result.scoreSide = board.screen(g.recon ? result.hit : g.boats[result.victim]).x > innerWidth / 2 ? -1 : 1
  g.foe = result.victim
  const victim = target(g)
  if (result.damage) {
    healthTween = { index: victim.side, before: victim.hp }
    const label = labels[victim.side]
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
            ? t('pop.paint', { damage: contact.extra })
            : t('pop.ink')
          : event.text
      skillPop(event.side, text, type)
    }
  if (result.detonated && active(g).perk.skill !== 'paint')
    skillPop(victim.side, t('pop.paint', { damage: result.extra }), 'paint')
  for (const side of new Set(result.breaks?.map((o) => o.victim)))
    skillPop(side, t('pop.block'), 'shield')
  for (const other of result.others || []) {
    const v = g.boats[other.victim]
    skillPop(
      v.side,
      other.blocked ? t('pop.broken') : !v.hp ? t('pop.sunk') : other.text + ' −' + other.damage,
      other.blocked ? 'shield' : 'skill',
    )
    if (other.damage) labels[v.side].classList.add('damaged')
  }
  if (result.rescued) audio.play('key')
  if (result.breaks?.length) audio.play('wood')
  if (result.lost) audio.play('heavy')
  if (victim.hp <= 0) {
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
    ? t('pop.ko')
    : result.others?.length
      ? t('pop.multi', { count: result.others.length + 1 })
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
      ? '<small>' + t('pop.first') + ' −' +
        result.opening.damage +
        (result.damage && result.opening.victim === result.victim
          ? ' · ' + t('pop.total', { damage: result.opening.damage + result.damage })
          : '') +
        '</small>'
      : '') +
    (result.detonated && result.extra ? `<small>${t('pop.bonus', { damage: result.extra })}</small>` : '') +
    (result.lost ? '<small>' + t('pop.oneLeft') + '</small>' : result.damage ? '<b>−' + result.damage + '</b>' : '') +
    (!result.hits && direct && result.damage > 12 && !result.fall && result.part !== 'relay'
      ? '<small>' + result.range + ' · ' + Math.round(result.boost * 100) + '%' + '</small>'
      : '')
  if (result.fall) {
    burst.dataset.fall = result.fall
    burst.innerHTML =
      '<div class="finisher">' +
      boatPortrait(active(g)) +
      '<div><small>' +
      (result.fall === 'in' ? t('pop.in') : t('pop.out')) +
      '</small><span>' + t('pop.ko') + '</span></div><b>−' +
      result.damage +
      '</b></div>'
    ids.koLines.hidden = !closeups || !!g.naval
    if (closeups && !g.naval) flight.stop = 0.17
  }
  burst.hidden = !impactVisible(g, result)
  summary = result.fall
    ? t('pop.decisive', { result: result.text })
    : t('pop.zero', { result: result.text, boat: victim.name })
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
    if (!noticeTime) announce(t('play.wait'), 1)
    return
  }
  if (flight.relay) g.props[flight.relay.id].spent = true
  if (__DEV__ && request.kind === 'shot' && flight.relay) {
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
    const lost = g.local ? localLoss(g) : (g.cpu && active(g).team !== g.boats[0].team) || remote()
    audio.play(lost ? 'loss' : 'win')
    refresh()
    show('over')
  } else {
    flight = null
    audio.play('turn')
    if (active(g).punished) announce(t('play.punished', { ap: g.ap }), 2)
    else if (active(g).stuck) announce(t('play.stuck', { ap: g.ap }), 1.8)
    else if (active(g).detained) announce(t('play.locked', { side: seatLabel(active(g)) }), 1.9)
    else if (g.followUp && active(g).boss?.id === 'doubleCheck') {
      const bonus = Math.round((active(g).boss.secondShot - 1) * 100)
      skillPop(g.turn, t('play.recheck', { bonus }))
      announce(t('play.second', { bonus }), 1.65)
    } else if (g.followUp) announce(t('play.again'))
    else if (duel) announce(remote() ? t('play.waitFriend') : t('play.yourTurn', { side: seatLabel(active(g)) }), 1.4)
    else if (g.local && !isCPU(g)) announce(localTurn(g), 2)
    else if (!g.cpu) announce(t('play.switch', { side: seatLabel(active(g)) }), 1.25)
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
        board.voyage.survey?.()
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
        flight = launch(g, force, closeups && !g.recon)
        if (flight.pierce) {
          skillPop(g.turn, t('play.pierce'))
          announce(t('play.pierceOn'), 1.5)
        }
      }
      board.shadows()
    } else if (g.phase === 'flight') {
      const before = flight.result
      const contacts = homeChart(g)?.visible
      const result = advance(flight, dt, !closeups || g.naval, contacts ? (f) => observeFleet(g, f) : null)
      if (contacts && g.boats.some((b) => detected(g, b) !== contacts.has(b.side))) refresh()
      g.shieldTime = (flight.startClock + flight.elapsed) % period
      if (flight.rabbit && !flight.bounceFX) {
        flight.bounceFX = true
        audio.play('ricochet')
        scoreBounce(flight.rabbit.first)
        if (!flight.rabbit.first.damage) announce(t('play.hop'), 0.72)
      }
      if (flight.rabbit?.first.damage && !result) {
        const p = board.screen(flight.rabbit.first.hit)
        burst.style.left = clamp(p.x, 94, innerWidth - 94) + 'px'
        burst.style.top =
          clamp(p.y - 48 - 50 * (flight.elapsed - flight.rabbit.time), 116, innerHeight - 146) + 'px'
      }
      if (flight.skipped && !flight.bounceFX) {
        audio.play('ricochet')
        skillPop(g.turn, t('play.skip'))
        announce(t('play.bounce'), 1.1)
        flight.bounceFX = true
      }
      if (flight.relay && !flight.ricochet) {
        flight.ricochet = true
        audio.play('ricochet')
        announce(t('play.rebound'), 0.75)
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
  // Observe the water being crossed, never a hidden CPU ship's destination.
  const prior = board.voyage?.survey && homeChart(g).visible
  const display = board.displayState(g)
  if (prior && g.boats.some((b) => detected(g, b) !== prior.has(b.side))) refresh()
  const anchors = board.frame(display, dt, age, flight, kick, impact)
  for (let i = 0; i < g.boats.length; i++) statusPlate(g, i, labels[i], board.pickup)
  coach(g, ids, board)
  if (!board.scope) positionLabels(g, board, ids, labels, anchors)
  if (g.ground?.arena) renderSight(g, ids, board)
  const drop = ids.supply
  drop.hidden = board.scope || !g.supply || !!board.home || !!g.followUp || !['aim', 'charge'].includes(g.phase)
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
    drop.querySelector('b').textContent = collecting ? t('play.collect') : g.supply.label
  }
  dirty = false
}

// Battles are only replaced after the user starts a match in the selection screen.
function resume() {
  if (menu === 'intro') {
    for (const b of g.boats) {
      if (b.perk.skill === 'vip') skillPop(b.side, t('play.vip', { count: b.shield }), 'shield')
      else if (b.boss?.id === 'stay') skillPop(b.side, t('play.stay', { count: b.shield }), 'shield')
    }
  }
  if (menu === 'intro' && duel)
    announce(t('play.network', { side: sides[duel.side], map: mapFor(g).name }), 2.8)
  else if (menu === 'intro' && g.naval) announce(t('world.brief'), 4)
  else if (menu === 'intro' && g.local) announce(localTurn(g), 2.75)
  else if (menu === 'intro' && g.boats[1].boss)
    announce(g.boats[1].boss.name + ' · ' + g.boats[1].boss.desc, 3.6)
  else if (menu === 'intro' && g.ground?.arena) announce(t('arena.brief'), 4)
  else if (menu === 'intro' && g.boats.length > 2) announce(t('play.survive'), 2.75)
  else if (menu === 'intro' && !g.ground)
    announce(
      g.map ? mapFor(g).name + ' · ' + mapFor(g).hint : t('play.tip'),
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
const chapter = (index) => index >= ROUTE.length ? 'international' : 'club'
const showEnding = (cup) => cup ? show('champion', 'international') : show('ending', 'club')
function back() {
  // Reuse the visible step's cancel action, including the room exit confirmation.
  const previous =
    panel.querySelector('.atlases .clubBack') || panel.querySelector('#previousStep, .clubBack, #roomExit')
  if (previous) return previous.click()
  if (menu === 'over') {
    if (stage !== null) return show(chapter(stage), testing ? 'developer' : 'home')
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
  if (dialogBack === 'club' || dialogBack === 'international') return show(dialogBack, testing ? 'developer' : 'home')
  if (dialogBack === 'home') goHome()
  else if (dialogBack) show(dialogBack)
  else resume()
}
function show(kind, origin = '', mode = g.cpu) {
  traits.close()
  cancelInput()
  menu = kind
  ids.home.inert = true
  panel.className = kind === 'setup' ? 'assembly' : kind === 'club' ? 'club' : kind === 'over' ? 'finish' : ''
  dialogBack = origin
  ids.game.inert = true
  overlay.hidden = false
  panel.innerHTML = ''
  if (kind === 'local') {
    localSetup(panel, board, {
      replacing: origin === 'pause',
      current: g.local ? request.spec : null,
      cancel: closeMenu,
      start: (draft) => {
        const spec = matchSpec(draft)
        const stored = saveRoom(draft)
        testing = false
        reset({ kind: 'local', spec })
        if (!stored) announce(t('menu.session'), 2.4)
      },
    })
    return
  }
  if (kind === 'online') {
    room = lobby(
      panel,
      board,
      (setup, match) => {
        duel = match
        testing = false
        reset({ kind: 'lineup', lineup: setup })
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
  if (kind === 'club' || kind === 'international') {
    clubhouse(
      panel,
      board,
      run,
      (index) => {
        reset({ kind: 'campaign', stage: index })
      },
      __DEV__ && testing ? openConsole : goHome,
      testing,
      showEnding,
      kind === 'international',
    )
    return
  }
  if (__DEV__ && kind === 'developer') {
    consolePanel()
    return
  }
  if (kind === 'ending' || kind === 'champion') {
    if (kind === 'champion') {
      panel.className = 'graduation champion'
      panel.innerHTML = championAlbum()
    } else {
      panel.className = 'graduation'
      const unlocked = run.cleared === ROUTE.length
      panel.innerHTML = `<h2 id="panelTitle">${t('result.graduate')}</h2>
        <div class="print"></div><footer>${t('home.ribbon')} <strong>${ROUTE.length} / ${ROUTE.length}</strong></footer>
        <div class="albumActions">
          <button class="${unlocked ? 'paper' : 'primary'}" id="albumBack">${__DEV__ && origin === 'developer' ? t('dev.back') : t('result.club')}</button>
          ${unlocked ? `<button class="primary" id="enterCup">${t('international.title')}　›</button>` : ''}
        </div>`
      panel.querySelector('.print').append(ids.graduation.content.cloneNode(true))
      if (unlocked) panel.querySelector('#enterCup').onclick = () => show('international', testing ? 'developer' : 'home')
    }
    panel.querySelector('#albumBack').onclick = back
    audio.play('ending')
    panel.scrollTop = 0
    return
  }
  const titles = {
    setup: t('pick.pilot'), help: t('book.title'), chart: t('chart.title'),
    pause: t('menu.pause'), over: t('menu.winner', { side: sides[active(g).teamSlot] }),
  }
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
  if (kind === 'chart') {
    panel.className = 'rangeCard'
    panel.insertAdjacentHTML('beforeend', rangeCard(g))
    action(t('menu.resume'), resume, true)
  }
  if (kind === 'setup') {
    const saved = lastRoster(mode)
    const pending = saved ? copyRoster(saved) : roster(mode)
    choose(panel, board, pending, {
      saved,
      warn: origin !== 'home' && origin !== 'over' && !!(stats[0].shots || g.ap < AP),
      cancel: closeMenu,
      start: () => {
        const stored = saveRoster(pending)
        reset({ kind: 'lineup', lineup: pending })
        if (!stored) announce(t('menu.session'), 2.4)
      },
    })
    return
  }
  if (kind === 'pause') {
    panel.insertAdjacentHTML(
      'beforeend',
      '<p class="summary">' + [
        t('hud.round', { round: g.round }),
        stage !== null
          ? t(stage >= ROUTE.length ? 'international.stage' : 'club.stage', { number: stageNumber(stage) })
          : g.local ? mapFor(g).name
          : g.ground?.arena ? (g.boats.length > 2 ? t('dev.worldSquads') : g.ground.name)
          : request.kind === 'practice' ? t('dev.squads')
          : duel ? t('menu.online', { side: sides[duel.side] }) : g.cpu ? t('home.solo') : t('home.duo'),
        t('hud.aim', { side: seatLabel(active(g)) }),
      ].join(' · ') + '</p>',
    )
    action(t('menu.resume'), resume, true)

    action(t('home.rules'), () => show('help', 'pause'))
    if (!reduce && !g.naval) {
      action(t('menu.closeups', { state: closeups ? t('menu.on') : t('menu.off') }), () => {
        closeups = !closeups
        if (!closeups && flight) {
          flight.fxAge = undefined
          flight.cinema = null
        }
        show('pause')
      })
    }
    action(t('menu.music', { state: audio.musicEnabled ? t('menu.on') : t('menu.off') }), () => {
      audio.toggleMusic()
      show('pause')
    })
    if (window.chrome?.webview) action(t('menu.fullscreen'), () => window.chrome.webview.postMessage('fullscreen'))
    if (g.local && !g.naval) action(t('local.adjust'), () => show('local', 'pause'))
    if (!duel) action(t('menu.restart'), reset)
    if (__DEV__ && testing) {
      if (stage !== null)
        action(t('dev.win'), () => {
          g.turn = 0
          g.gun = 0
          g.phase = 'over'
          g.foe = 1
          g.boats.filter((b) => b.team !== g.boats[0].team).forEach((b) => (b.hp = 0))
          flight = null
          summary = t('dev.mock')
          reward = graduate(run, g)
          storedRun = false
          show('over')
        })
      action(t('home.developer'), openConsole)
    }
    action(t('menu.home'), goHome)
  }
  if (kind === 'over' && g.naval) {
    const won = campaignWon(g), finale = stage === STAGES.length - 1
    panel.className = 'finish localFinish cupReport'
    panel.innerHTML = localResults(g, stats)
    if (won && finale) panel.querySelector('h2').textContent = t('international.won')
    if (reward) {
      const unlock = t('result.unlock', { trait: CLASS[STAGES[stage].pilot].trait })
      panel.insertAdjacentHTML('beforeend', '<div class="reward">' + unlock +
        (storedRun ? '' : ' · ' + t('result.temp')) + '</div>')
    }
    const backToCup = () => show('international', testing ? 'developer' : 'home')
    if (won) {
      if (finale) action(t('international.album'), () => showEnding(true), true)
      else action(t(reward ? 'result.next' : 'result.club'), backToCup, true)
      action(t('result.replay'), reset)
    } else {
      action(t('result.replay'), reset, true)
      action(t('result.gear'), backToCup)
    }
    action(t('menu.home'), goHome)
  } else if (kind === 'over' && g.local) {
    panel.className = 'finish localFinish'
    panel.innerHTML = localResults(g, stats)
    action(t('result.again'), reset, true)
    action(t('local.adjust'), () => show('local', 'over'))
    action(t('menu.home'), goHome)
  } else if (kind === 'over') {
    const loser = target(g),
      winner = active(g),
      finale = stage === ROUTE.length - 1
    if (stage !== null)
      panel.querySelector('h2').textContent = g.turn
        ? t('result.retry')
        : finale
          ? t('result.graduate')
          : t('result.cleared', { stage: stageNumber(stage) })
    const line = reward
      ? '<div class="reward">' +
        t('result.unlock', { trait: CLASS[STAGES[stage].pilot].trait }) +
        (finale ? '<br>' + t('international.unlock') : '') +
        (!testing && prizeAt(run.cleared) ? '<br>' + t('result.prize', { item: prizeAt(run.cleared) }) : '') +
        (storedRun ? '' : ' · ' + t('result.temp')) +
        '</div>'
      : ''
    panel.insertAdjacentHTML(
      'beforeend',
      defeat(loser) +
        line +
        '<div class="summary">' +
        winner.perk.name +
        ' · ' +
        t('hud.round', { round: g.round }) + ' · ' +
        summary +
        '</div>',
    )
    if (stage !== null) {
      if (g.turn) action(t('result.replay'), reset, true)
      action(
        g.turn
          ? !testing && !run.cleared
            ? t('result.back')
            : t('result.gear')
          : finale
            ? t('result.photo')
            : reward
              ? t('result.next')
              : t('result.club'),
        () => (!g.turn && finale ? showEnding(false) : show(chapter(stage), testing ? 'developer' : 'home')),
        !g.turn,
      )
    } else if (duel) {
      action(t('result.room'), returnToLobby, true)
    } else if (__DEV__ && testing) {
      action(t('dev.back'), openConsole, true)
    } else {
      action(t('result.again'), reset, true)
      action(t('result.pilot'), () => show('setup', 'over'))
    }
    action(t('menu.home'), goHome)
  } else {
    const close = document.createElement('button')
    close.id = 'close'
    close.className = 'square'
    close.innerHTML = icon('cross')
    close.ariaLabel = t('menu.close')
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
    '<h2 id="panelTitle">' + t('home.developer') + '</h2><p>' + t('dev.pick') + '</p><div class="levels">' +
    STAGES.map(
      ({ pilot }, i) =>
        '<button data-test-stage="' +
        i +
        '">' +
        portrait(pilot) +
        '<span><b>' +
        (i >= ROUTE.length ? CLASS[pilot].country + ' ' : '') + String(stageNumber(i)).padStart(2, '0') +
        '　' +
        CLASS[pilot].name +
        '</b><small>' +
        mapFor(schoolMatch(previewSeason(i), i)).name +
        '</small></span></button>',
    ).join('') +
    `</div><div class="labActions">
      <button class="paper" id="devBack">${t('dev.home')}</button>
      <button class="paper" id="squadTrial">${t('dev.squads')}</button>
      <button class="paper" id="worldTrial">${t('dev.world')}</button>
      <button class="paper" id="worldSquadTrial">${t('dev.worldSquads')}</button>
      ${practice.shots.map(({ id: demo }) =>
        `<button class="paper" data-demo="${demo}">${t('dev.' + demo)}</button>`).join('')}
      <button class="primary" id="devEnd">${t('dev.photo')}</button>
    </div>`
  panel.querySelectorAll('[data-test-stage]').forEach(
    (btn, i) =>
      (btn.onclick = () => {
        run = { ...previewSeason(i), hull: campaign.hull, ammo: campaign.ammo }
        audio.play('key')
        show(chapter(i), 'developer')
      }),
  )
  panel.querySelector('#squadTrial').onclick = () => reset({ kind: 'practice', spec: practice.squads })
  panel.querySelector('#worldTrial').onclick = () => reset({ kind: 'practice', spec: practice.world })
  panel.querySelector('#worldSquadTrial').onclick = () => reset({ kind: 'practice', spec: practice.worldSquads })
  panel.querySelector('#devEnd').onclick = () => show('ending', 'developer')
  panel.querySelector('#devBack').onclick = goHome
  panel.querySelectorAll('[data-demo]').forEach(
    (btn) =>
      (btn.onclick = () => {
        // Recorded inputs use the same flight solver as live play.
        const shot = practice.shots.find((row) => row.id === btn.dataset.demo)
        reset({ kind: 'shot', shot })
        resume()
        accept(g, propose(g, 'aim', { angle: shot.angle * RAD - active(g).angle }))
        notice.classList.remove('show')
        shoot(shot.power)
      }),
  )
  panel.scrollTop = 0
}
if (__DEV__) ids.developer.onclick = openConsole
ids.homeLogo.append($('.logo').cloneNode(true))
ids.intro.onclick = resume
ids.arcade.onclick = () => show('club', 'home')
ids.worldCup.onclick = () => {
  if (campaign.cleared === ROUTE.length) show('international', 'home')
}
ids.custom.onclick = () => show('local', 'home')
ids.solo.onclick = () => show('setup', 'home', true)
ids.duo.onclick = () => show('setup', 'home', false)
ids.online.onclick = () => show('online', 'home')
ids.rules.onclick = () => show('help', 'home')

ids.help.onclick = () => show('help')
ids.pause.onclick = () => show('pause')
function switchScope() {
  if (menu || ids.traits.open || !controls.canAct() || controls.pointer || !g.ground?.arena) return
  toggleScope(board, ids)
  refresh()
  dirty = true
  audio.play('key')
}
ids.scopeBtn.onclick = switchScope
ids.chartBtn.onclick = () => show('chart')
ids.pullRuler.onclick = () => controls.nudge('ruler', -1)
ids.pushRuler.onclick = () => controls.nudge('ruler', 1)
ids.view.onclick = () => {
  if (controls.pointer || board.voyage) return
  if (board.scope) return switchScope()
  board.top = !board.top
  if (reduce) board.high = +board.top
  ids.view.querySelector('span').textContent = board.top ? t('hud.angle') : t('hud.top')
  dirty = true
  audio.play('key')
}
ids.homeSound.onclick = ids.sound.onclick = () => {
  audio.unlock()
  audio.toggle()
  ids.homeSound.innerHTML = ids.sound.innerHTML = icon(audio.enabled ? 'sound' : 'mute')
  ids.homeSound.ariaLabel = ids.sound.ariaLabel = audio.enabled ? t('home.mute') : t('home.unmute')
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
  panel.innerHTML = '<h2>' + t('error.scene') + '</h2><p>' + t('error.webgl') + '</p>'
  overlay.hidden = false
  console.error(error)
}
