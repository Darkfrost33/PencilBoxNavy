import { seatLabel } from './formations.js'
import { t } from './i18n.js'
import { mapFor, wind } from './grounds.js'
import { AMMO, springStep, shieldGain } from './roster.js'
import { preview } from './menus.js'
import { boatVisible } from './effects.js'
import { ready } from './training.js'
import {
  active, combat, isCPU, seatNames, seatColors, lever, velocity, RAD,
  distance, rangeClass, repairAmount, clamp,
} from './game.js'

export function renderGear(g, board, ids, remote) {
  const b = active(g),
    j = g.gun,
    idx = b.loads[j]
  ids.arc.disabled = remote || g.phase !== 'aim' || isCPU(g) || !!board.voyage
  const shim = b.shims[j]
  const arm = lever(b, j)
  const v = velocity(0.65, b, j)
  const deg = Math.round(Math.atan2(v.up, v.flat) / RAD)
  const msg =
    shim > 0
      ? t('hud.pivot', { height: Math.round(arm.pad * 50) })
      : shim < 0
        ? t('hud.tail', { height: Math.round(arm.wedge * 50) })
        : t('hud.defaultPivot')
  ids.arc.value = Math.round(shim * 100)
  ids.arc.ariaValueText = t('hud.angleHint', { shim: msg, angle: deg })
  ids.rig.dataset.position = shim > 0 ? 'high' : shim < 0 ? 'low' : 'mid'
  ids.rig.title = ids.arc.ariaValueText
  if (!board.home && ids.ammo.dataset.type !== String(idx)) {
    ids.ammo.dataset.type = idx
    ids.ammo.title = t('hud.lockedAmmo', { ammo: AMMO[idx].name + ' · ' + AMMO[idx].desc })
    ids.ammo.ariaLabel = t('hud.lockedAmmo', { ammo: AMMO[idx].name })
    ids.ammo.querySelector('img').src = preview(board, idx)
  }
}

export function renderHud(g, ids, labels, { board, duel, remote, stage, testing, healthTween, flight, skillPop }) {
  const { fire } = ids
  const b = active(g),
    side = g.phase === 'over' ? seatNames[b.teamSlot] : seatLabel(b),
    robot = isCPU(g) || remote
  document.documentElement.style.setProperty('--team', seatColors[b.teamSlot])
  ids.round.textContent = String(g.round).padStart(2, '0')
  ids.controls.dataset.map = mapFor(g).name
  ids.round.parentElement.title = mapFor(g).name
  ids.wind.hidden = !wind(g)
  ids.wind.textContent = wind(g) > 0 ? t('hud.windFront') : t('hud.windBack')
  if (__DEV__ && testing)
    ids.round.parentElement.dataset.test = g.ground?.arena ? t(b.member ? 'dev.worldSquads' : 'dev.world')
      : b.member ? t('dev.squads') : stage === null ? t('coach.practice') : t('hud.test', { stage: stage + 1 })
  else delete ids.round.parentElement.dataset.test
  const action = g.phase === 'charge' ? t('hud.charging', { side })
    : g.phase === 'aim' ? t('hud.aim', { side })
    : g.phase === 'over' ? t('hud.won', { side }) : t('hud.firing', { side })
  const gun = b.disabled.length ? t('hud.single') : b.guns.length > 1 ? (g.gun + 1) + '/' + b.guns.length : ''
  ids.turnText.textContent = gun ? action + ' ' + gun : action
  if (g.phase === 'aim' && b.perk.skill === 'spring') {
    const { springCount, springEnd } = springStep(b, g.gun)
    ids.turnText.textContent +=
      ' · ' +
      (springCount
        ? t('hud.spring', { count: springCount })
        : springEnd
          ? springEnd > 0
            ? t('hud.long')
            : t('hud.short')
          : b.springEnd === 1
            ? t('hud.slideIn')
            : b.springEnd === -1
              ? t('hud.slideOut')
              : t('hud.slide'))
  }
  if (g.phase === 'aim' && b.stuck) ids.turnText.textContent += ' · ' + t('hud.sticky')
  fire.disabled = !ready(g) || !!board.voyage || robot || !['aim', 'charge'].includes(g.phase)
  fire.classList.toggle('charging', g.phase === 'charge' && !robot)
  fire.querySelector('strong').textContent = board.voyage
    ? board.voyage.mode === 'aim'
      ? t('hud.turning')
      : t('hud.moving')
    : robot
      ? remote
        ? t('hud.remote')
        : t('hud.cpu')
      : g.phase === 'charge'
        ? t('hud.release')
        : g.phase === 'aim'
          ? t('hud.charge')
          : t('hud.firingNow')
  if (!ready(g)) fire.querySelector('strong').textContent = t('hud.leaveDock')
  if ((duel && !g.boats[duel.side].hp) || (g.cpu && !g.boats[0].hp)) fire.querySelector('strong').textContent = t('hud.spectate')
  renderGear(g, board, ids, remote)
  updateRange(g, fire)
  for (let i = 0; i < g.boats.length; i++) {
    const o = labels[i],
      a = g.boats[i]
    if (a.sprinted && !o.dataset.sprinted) skillPop(i, t('hud.sprint'), 'heal')
    o.dataset.sprinted = a.sprinted ? 'yes' : ''
    o.hidden = !boatVisible(a, g.phase === 'flight' ? flight : null)
    o.classList.toggle('mine', duel?.side === i || (!!a.member && g.cpu && i === 0))
    o.querySelector('span').textContent =
      g.boats.length > 2
        ? (duel?.side === i ? t('hud.me') : seatLabel(a)) + (a.disabled.length ? '·' + t('hud.single') : '')
        : a.disabled.length
          ? t('hud.twin')
          : a.name
    o.querySelector('b').innerHTML = a.hp + '<small> /' + a.max + '</small>'
    o.querySelector('.hp div').style.width = (a.hp / a.max) * 100 + '%'
    if (healthTween?.index !== i) o.querySelector('.hp em').style.width = (a.hp / a.max) * 100 + '%'

    o.title = [
      a.boss?.desc,
      a.name,
      a.shield ? t('hud.shields', { count: a.shield }) : '',
      a.stuck ? t('hud.stuck', combat) : '',
      a.perk.trait,
      a.perk.desc,
      a.spent ? t('hud.used') : '',
      a.detained ? t('move.detained') : '',
    ]
      .filter(Boolean)
      .join(' · ')
    o.classList.toggle('danger', a.hp > 0 && a.hp <= a.max * 0.28)
  }
}

export function statusPlate(g, i, o, pickup) {
  const b = g.boats[i],
    preview = i === g.turn ? pickup : null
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
  if (b.shield) tag('guard', t('hud.shields', { count: b.shield }))
  if (preview === 'shield') tag('trial', t('hud.shieldPreview', { count: shieldGain(b) }))
  if (heal) tag('mend', t('hud.repairPreview', { amount: heal }))
  if (b.painted) tag('paint', t('hud.detonate', combat))
  if (b.stuck) tag('goo', t('hud.goo', combat))
  if (b.boss)
    tag(
      'chief',
      b.bossUsed ? t('hud.spareUsed') : b.boss.id === 'doubleCheck' && b.disabled.length ? t('hud.checkStopped') : b.boss.name,
    )
  if (b.detained) tag('lock', b.punished ? t('hud.detained', combat) : t('hud.lock'))
  if (b.springCount) tag('spring', t('hud.springBonus', { bonus: Math.round(100 * combat.springBonus * b.springCount) }))
  const rack = o.querySelector('.condition')
  rack.innerHTML = states.join('')
  o.setAttribute('aria-label', t('hud.health', {
    side: seatLabel(b), boat: b.name, hp: b.hp, max: b.max, status: rack.innerText,
  }))
}

function updateRange(g, fire) {
  fire.title = g.boats.length > 2 ? t('hud.freeRange') : t('hud.' + rangeClass(distance(g)))
}

export function positionLabels(g, board, ids, labels, anchors) {
  const w = innerWidth,
    h = innerHeight,
    small = w < 690,
    flat = h < 520
  const offset = flat ? 9 : small ? 17 : 21
  const sample = labels.find((o) => !o.hidden)
  const width = sample.offsetWidth,
    ht = sample.offsetHeight
  const controlsLeft = ids.pause.parentNode.getBoundingClientRect().left
  const topMargin = small ? 149 : 100
  const centerMargin = g.ground?.arena ? Math.max(topMargin, ids.wind.getBoundingClientRect().bottom + 8) : topMargin
  const pts = anchors.map(({ x, y, bottom, leftEdge, rightEdge }, i) => {
    let left = clamp(x, width * 0.5 + 8, w - width * 0.5 - 8)
    let top = y - offset
    if (top < ht + (flat ? 52 : 82) && left + width / 2 > controlsLeft - 12)
      left = controlsLeft - width / 2 - 15
    const hidden = (board.zoom > 0.05 && g.turn === i) || x < 0 || x > w
    labels[i].style.opacity = hidden ? '0' : '1'
    labels[i].style.visibility = hidden ? 'hidden' : 'visible'
    // In tight columns, a label above one boat can cover the next boat's lid.
    // Prefer the open margin outside the tray in the six-seat formation.
    const edge = x < w / 2 ? leftEdge : w - rightEdge
    const beside = g.boats[i].member && edge > width + 27 && y > 80 && bottom < h - 72
    labels[i].classList.toggle('west', !!beside && x < w / 2)
    labels[i].classList.toggle('east', !!beside && x >= w / 2)
    if (beside) {
      labels[i].classList.remove('below')
      return [x < w / 2 ? leftEdge - width / 2 - 18 : rightEdge + width / 2 + 18, (y + bottom + ht) / 2]
    }
    const portrait = w / h < 1.18
    if (
      top < ht + 8 ||
      (Math.abs(left - w / 2) < width * 0.5 + 85 && top < ht + centerMargin) ||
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
