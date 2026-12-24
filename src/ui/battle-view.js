import { seatNames as sides, AP, AP_UNIT, SUPPLY_RADIUS, clamp, active, isCPU } from '../game.js'
import { seatLabel } from '../formations.js'
import { localTurn, localLoss } from '../local-match-ui.js'
import { detected, isHomeTeam } from '../recon.js'
import { t } from '../i18n.js'
import { coach } from '../training.js'
import { prepareMeter, renderPower } from '../charge.js'
import { renderHud, spectating, initPlate, statusPlate, positionLabels } from '../hud.js'
import { syncScope, renderSight } from '../scope.js'
import { icon } from '../icons.js'
import { shieldGain } from '../roster.js'
import { shotFeedback } from './shot-feedback.js'
import * as audio from '../sound.js'

export function createBattleView(app) {
  const { board, ids, traits, reduce } = app
  const { fire, notice, power, burst } = ids
  let noticeTime = 0, apLabel
  const labels = sides.map((_, i) => {
    const node = document.createElement('div')
    node.className = 'label'
    node.setAttribute('role', 'group')
    node.innerHTML =
      '<button class="pilot" aria-haspopup="dialog"></button>' +
      '<div class="hp" role="meter" aria-valuemin="0"><em></em><div></div><i class="patch"></i></div>' +
      '<span class="shieldBuff" aria-hidden="true" hidden>' + icon('shield') + '<b></b></span>' +
      '<aside class="skillPop" hidden></aside>'
    node.querySelector('.pilot').onclick = () => {
      const { menu, g, input } = app
      if (menu || input.held || input.controls.pointer || !g.boats[i]?.hp || !detected(g, g.boats[i])) return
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
  const feedback = shotFeedback(app, labels, { skillPop, announce, refresh })

  function announce(text, seconds = 1.5, opening = app.menu === 'intro') {
    notice.textContent = text
    notice.classList.toggle('opening', opening)
    notice.classList.add('show')
    noticeTime = seconds
  }
  function setOverview(on) {
    board.top = on
    if (reduce) board.high = +on
    ids.game.classList.toggle('overview', on)
    // The opening hint would cover the southern ships on a short chart.
    if (on && app.g?.ground?.arena && notice.classList.contains('opening')) {
      noticeTime = 0
      notice.classList.remove('show')
    }
    ids.view.setAttribute('aria-pressed', String(on))
    ids.view.querySelector('span').textContent = t(on ? 'hud.angle' : 'hud.top')
    app.dirty = true
  }

  function reset(g, home) {
    feedback.reset()
    board.home = home
    board.scope = false
    setOverview(false)
    board.high = 0
    board.reset(g)
    ids.game.classList.toggle('localMatch', !!g.local)
    ids.game.classList.toggle('naval', !!g.naval)
    ids.game.classList.toggle('worldArena', !!g.ground?.arena)
    app.input.controls.reset()
    ids.labels.classList.toggle('melee', g.boats.length > 2)
    ids.labels.classList.toggle('squads', g.local ? g.boats.length > 2 : !!g.boats[0].member)
    labels.forEach((o, i) => {
      o.hidden = !g.boats[i]
      if (o.hidden) return
      initPlate(g, g.boats[i], o)
    })
    power.hidden = true
    notice.classList.remove('show')
    noticeTime = 0
  }

  function renderSpeed() {
    const { g, cpuRate } = app
    const { duel } = app.session
    const button = ids.cpuSpeed
    button.hidden = !app.session.cpuTurn
    if (button.hidden) {
      fire.removeAttribute('aria-hidden')
      return
    }
    fire.setAttribute('aria-hidden', 'true')
    button.setAttribute('aria-pressed', String(cpuRate === 3))
    button.querySelector('strong').textContent = t(spectating(g, duel) ? 'local.spectate' : 'hud.cpu')
    button.querySelector('b').textContent = cpuRate + '×'
    button.querySelector('small').textContent = t('local.switchSpeed', { speed: cpuRate === 1 ? 3 : 1 })
  }
  ids.cpuSpeed.onclick = () => {
    if (app.menu || !app.session.cpuTurn) return
    app.cpuRate = app.cpuRate === 1 ? 3 : 1
    renderSpeed()
  }
  function refresh() {
    const { g, testing, session } = app
    const { duel, remote, flight } = session
    renderHud(g, ids, labels, { board, duel, remote, stage: g.stage ?? null, testing, healthTween: feedback.healthTween, flight, skillPop })
    renderSpeed()
    ids.view.disabled = g.phase !== 'aim'
    syncScope(g, ids, board)
    app.input.controls.sync()
    traits.update(g)
    updateAP()
  }
  function skillPop(i, text, type = 'skill') {
    const { g, menu } = app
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
    // A sixth portrait can sit directly above the controls. Keep the flash on
    // the pilot and use the existing message area for in-play effects.
    if (g.boats.length > 2 && (innerWidth <= 690 || innerHeight <= 500)) {
      node.hidden = true
      if (menu !== 'intro') announce(text, 1.35)
      return
    }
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
    const { g } = app
    const n = g.ap
    if (n === apLabel) return
    ids.ap.textContent = n
    bars.forEach((v, i) => (v.style.width = clamp(g.ap / AP_UNIT - i, 0, 1) * 100 + '%'))
    apLabel = n
  }

  function charge() {
    const { g } = app
    board.scope = false
    setOverview(false)
    notice.classList.remove('show')
    if (!isCPU(g)) {
      prepareMeter(g, ids)
      power.hidden = false
      meter(0)
    }
    audio.play('load')
    refresh()
  }
  function meter(p) {
    const { g } = app
    const b = active(g)
    renderPower(ids, p)
    const memory =
      b.perk.skill === 'memory' && Number.isFinite(b.lastPower) && Math.abs(p - b.lastPower) < 0.00001
    if (memory && !power.classList.contains('memory')) skillPop(g.turn, t('pop.memory'))
    power.classList.toggle('memory', memory)
    ids.fill.style.clipPath = 'inset(' + (100 - p * 100) + '% 0 0 0)'
    ids.tip.style.bottom = p * 100 + '%'
  }

  function shot({ previous, power: p, pickup, gained }) {
    const { g } = app
    // Remote shots arrive without a local charging phase.
    if (board.top) setOverview(false)
    board.scope = false
    if (
      app.session.remote &&
      active(g).perk.skill === 'memory' &&
      Number.isFinite(previous) &&
      p === previous
    )
      skillPop(g.turn, t('pop.memory'))
    if (pickup) {
      announce(pickup, 1.5)
      skillPop(g.turn, gained ? t('pop.shield', { count: gained }) : pickup, gained ? 'shield' : 'heal')
    }
    power.hidden = true
    app.dirty = true
    audio.play('snap')
    refresh()
  }

  function handoff() {
    const { g } = app
    const { duel, remote } = app.session
    feedback.clearTween()
    app.input.controls.reset()
    labels.forEach((o) => o.classList.remove('damaged'))
    ids.koLines.hidden = burst.hidden = true
    app.dirty = true
    board.shadows()
    if (g.phase === 'over') {
      const lost = g.local ? localLoss(g) : (g.cpu && active(g).team !== g.boats[0].team) || remote
      audio.play(lost ? 'loss' : 'win')
    } else {
      audio.play('turn')
      if (active(g).punished) announce(t('play.punished', { ap: g.ap }), 2)
      else if (active(g).stuck) announce(t('play.stuck', { ap: g.ap }), 1.8)
      else if (active(g).detained) announce(t('play.locked', { side: seatLabel(active(g)) }), 1.9)
      else if (g.followUp && active(g).boss?.id === 'doubleCheck') {
        const bonus = Math.round((active(g).boss.secondShot - 1) * 100)
        skillPop(g.turn, t('play.recheck', { bonus }))
        announce(t('play.second', { bonus }), 1.65)
      } else if (g.followUp) announce(t('play.again'))
      else if (duel) announce(remote ? t('play.waitFriend') : t('play.yourTurn', { side: seatLabel(active(g)) }), 1.4)
      else if (g.local && !isCPU(g)) announce(localTurn(g), 2)
      else if (!g.cpu) announce(t('play.switch', { side: seatLabel(active(g)) }), 1.25)
    }
    refresh()
  }

  function draw(renderTime, age) {
    const { g, session } = app
    const { flight, scored } = session
    let impact = 0, kick = g.phase === 'snap' ? session.kick : 0
    if (flight) {
      kick = Math.exp(-flight.elapsed * 7) * Math.abs(Math.cos(flight.elapsed * 14))
      if (flight.result) {
        const t = flight.elapsed - flight.impactTime
        impact = Math.exp(-t * 6) * Math.sin(t * 30) * Math.min(1, flight.result.damage / 48)
      }
    }
    const anchors = board.frame(session.display, renderTime, age, flight, kick, impact)
    const pendingBreaks = g.phase === 'flight' && !scored ? flight.breaks : null
    for (let i = 0; i < g.boats.length; i++) statusPlate(g, i, labels[i], board.pickup, pendingBreaks)
    coach(g, ids, board, feedback.hint)
    if (!board.scope) positionLabels(g, board, ids, labels, anchors)
    if (g.ground?.arena) renderSight(g, ids, board)
    drawGuide(g, board, ids.guide)
    drawSupply(g, board, ids)
  }

  function tick(dt, stamp) {
    const { g } = app
    if (noticeTime > 0 && (noticeTime -= dt) <= 0) notice.classList.remove('show')
    if (g.phase === 'charge' && !isCPU(g)) meter(app.input.chargePower(stamp))
  }

  return {
    reset, refresh, announce, setOverview, skillPop, handoff, tick, draw,
    get summary() { return feedback.summary },
    events: {
      charge, shot,
      launch(flight) {
        feedback.launch()
        if (flight.pierce) {
          skillPop(app.g.turn, t('play.pierce'))
          announce(t('play.pierceOn'), 1.5)
        }
      },
      flight: feedback.flight, impact: feedback.impact, score: feedback.score,
      preview(action) {
        board.ghost = action
        app.dirty = true
      },
      travel(voyage, action) {
        board.voyage = voyage
        if (app.session.cpuTurn && action) {
          if (voyage?.mode === 'move') audio.play('sail')
          if (action.mode === 'ruler') audio.play('slide')
        }
        app.dirty = true
      },
      change: refresh,
      wait() { if (!noticeTime) announce(t('play.wait'), 1) },
    },
  }
}

function drawGuide(g, board, guide) {
  const a = board.ghost
  const move = a?.mode === 'move' && a.effort > 0.08 && detected(g, active(g))
  guide.style.display = move ? 'block' : 'none'
  guide.classList.toggle('denied', !!a?.issue)
  if (move) {
    const from = board.screen({ ...a.from, y: a.from.y + 1.15 })
    const to = board.screen({ ...a.pose, y: a.pose.y + 1.15 })
    guide.querySelector('path').setAttribute('d', 'M' + from.x + ',' + from.y + ' L' + to.x + ',' + to.y)
  }
}

function drawSupply(g, board, ids) {
  const drop = ids.supply
  drop.hidden = board.scope || !isHomeTeam(g) || !g.supply || !!board.home || !!g.followUp || !['aim', 'charge'].includes(g.phase)
  if (!drop.hidden) {
    const p = board.screen(g.supply)
    const collecting = board.pickup
    // Only the pickup previews a gain. The badge counts shields already in play.
    const gainingShield = collecting === 'shield'
    const margin = gainingShield ? 68 : 45
    const size = Math.abs(board.screen({ ...g.supply, x: g.supply.x + SUPPLY_RADIUS }).x - p.x) * 2
    const bar = ids.controls.getBoundingClientRect()
    const below = p.y + size * 0.4
    const crowded = below + 30 >= bar.top && p.x > bar.left - 45 && p.x < bar.right + 45
    const shift = (p.x < innerWidth / 2 ? -1 : 1) * (size * 0.54 + 36)
    drop.style.left = clamp(p.x + (crowded ? shift : 0), margin, innerWidth - margin) + 'px'
    drop.style.top = (crowded ? p.y - 16 : below) + 'px'
    drop.style.width = Math.max(40, size) + 'px'
    drop.dataset.kind = g.supply.kind
    drop.classList.toggle('picked', collecting)
    drop.querySelector('b').textContent = gainingShield
      ? t('play.collectShield', { count: shieldGain(active(g)) })
      : collecting ? t('play.collect') : g.supply.label
  }
}
