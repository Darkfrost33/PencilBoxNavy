import { detected } from './recon.js'
import { seatLabel } from './formations.js'
import palettes from '../data/palettes.json' with { type: 'json' }
import { t } from './i18n.js'
import { mapFor, wind } from './grounds.js'
import { AMMO, boatPortrait, springStep, shieldGain } from './roster.js'
import { preview } from './menus.js'
import { boatVisible } from './effects.js'
import { stageNumber } from './season.js'
import {
  active, combat, isCPU, isLocalPlayer, seatNames, seatColors, lever, velocity, RAD,
  distance, rangeClass, repairAmount, clamp, ready,
} from './game.js'

const player = (b) => t('local.player', { number: b.side + 1 })
const controller = (b) => t(b.controller === 'cpu' ? 'local.cpu' : 'local.human')
export const seatCaption = (g, b) =>
  g.naval ? [t('country.' + b.perk.country), t('naval.role.' + b.ship.role)].join(' · ') :
    g.local ? [seatLabel(b), player(b), controller(b)].join(' · ') : seatLabel(b)

export function initPlate(g, b, label) {
  const side = seatCaption(g, b)
  label.className = 'label team' + b.teamSlot + (b.teamSlot === 1 ? ' red' : '')
  label.classList.toggle('cpu', !!g.local && b.controller === 'cpu')
  label.dataset.team = b.teamSlot
  label.dataset.pilot = b.pilot
  label.dataset.hull = b.art
  label.dataset.conditions = ''
  label.dataset.sprinted = ''
  label.style.setProperty('--team', seatColors[b.teamSlot])
  label.style.setProperty('--trim', palettes[b.teamSlot].trim)
  label.querySelector('.skillPop').hidden = true
  const button = label.querySelector('.pilot')
  button.innerHTML = boatPortrait(b)
  button.ariaLabel = t('hud.pilot', { side, pilot: b.perk.name })
  const meter = label.querySelector('.hp')
  meter.ariaLabel = side + ' · ' + t('stat.hp')
  meter.setAttribute('aria-valuemax', b.max)
  // Capacity sets the tick spacing. Damage and repairs use the exact fraction,
  // including partial cells on upgraded hulls.
  meter.style.setProperty('--segments', Math.max(1, Math.round(b.max / 10)))
}

export function spectating(g, duel) {
  if (g.local) return !g.boats.some((b) => isLocalPlayer(g, b) && b.hp > 0)
  return duel ? !g.boats[duel.side].hp : g.cpu && !g.boats[0].hp
}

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
    side = g.phase === 'over' ? seatNames[b.teamSlot] : seatCaption(g, b),
    robot = isCPU(g) || remote
  document.documentElement.style.setProperty('--team', seatColors[b.teamSlot])
  ids.round.textContent = String(g.round).padStart(2, '0')
  ids.controls.dataset.map = mapFor(g).name
  ids.round.parentElement.title = mapFor(g).name
  ids.wind.hidden = !wind(g)
  ids.wind.textContent = wind(g) > 0 ? t('hud.windFront') : t('hud.windBack')
  if (!import.meta.release && testing)
    ids.round.parentElement.dataset.test = stage !== null ? t('hud.test', { stage: stageNumber(stage) })
      : g.ground?.arena ? t(b.member ? 'dev.worldSquads' : 'dev.world')
      : b.member ? t('dev.squads') : t('coach.practice')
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
  const watching = spectating(g, duel)
  fire.classList.toggle('spectating', !!g.local && watching)
  if (watching) fire.querySelector('strong').textContent = t(g.local ? 'local.spectate' : 'hud.spectate')
  renderGear(g, board, ids, remote)
  updateRange(g, fire)
  fire.ariaLabel = t('hud.fireKey')
  if (g.local && robot) fire.ariaLabel = fire.title = fire.querySelector('strong').textContent
  for (let i = 0; i < g.boats.length; i++) {
    const o = labels[i],
      a = g.boats[i]
    if (a.sprinted && !o.dataset.sprinted) skillPop(i, t('hud.sprint'), 'heal')
    o.dataset.sprinted = a.sprinted ? 'yes' : ''
    o.hidden = !detected(g, a) || !boatVisible(a, g.phase === 'flight' ? flight : null)
    o.classList.toggle('current', !!g.local && i === g.turn && g.phase !== 'over')
    o.classList.toggle('mine', !g.local && (duel?.side === i || (!!a.member && g.cpu && i === 0)))
    const meter = o.querySelector('.hp')
    const width = (a.hp / a.max) * 100 + '%'
    meter.setAttribute('aria-valuenow', a.hp)
    meter.querySelector('div').style.width = width
    if (healthTween?.index !== i) meter.querySelector('em').style.width = width
    o.classList.toggle('danger', a.hp > 0 && a.hp <= a.max * 0.28)
  }
}

export function statusPlate(g, i, o, pickup, pendingBreaks) {
  const b = g.boats[i],
    preview = i === g.turn ? pickup : null
  // A pellet can shatter a shield before the rest of its volley lands.
  // The simulation deducts all broken plates together at impact.
  let shields = b.shield
  if (pendingBreaks) for (const hit of pendingBreaks) if (hit.victim === b.side) shields--
  if (!b.hp) shields = 0
  const heal = preview === 'repair' ? repairAmount(b) : 0
  const key = [
    b.hp,
    b.intercepts,
    b.max,
    b.side,
    shields,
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
  o.classList.toggle('preRepair', heal > 0)
  o.classList.toggle('shielded', shields > 0)
  const buff = o.querySelector('.shieldBuff')
  buff.hidden = shields <= 0
  buff.querySelector('b').textContent = shields > 0 ? '×' + shields : ''
  o.classList.toggle('painted', !!b.painted)
  o.classList.toggle('sticky', !!b.stuck)
  const patch = o.querySelector('.patch')
  patch.style.left = (100 * b.hp) / b.max + '%'
  patch.style.width = (100 * heal) / b.max + '%'
  // Keep status details available to screen readers without a second row.
  const states = []
  if (b.intercepts) states.push(t('world.charges', { count: b.intercepts }))
  if (b.disabled.length) states.push(t('hud.single'))
  if (shields > 0) states.push(t('hud.shields', { count: shields }))
  if (preview === 'shield') states.push(t('hud.shieldPreview', { count: shieldGain(b) }))
  if (heal) states.push(t('hud.repairPreview', { amount: heal }))
  if (b.painted) states.push(t('hud.detonate', combat))
  if (b.stuck) states.push(t('hud.goo', combat))
  if (b.boss)
    states.push(
      b.bossUsed ? t('hud.spareUsed') : b.boss.id === 'doubleCheck' && b.disabled.length ? t('hud.checkStopped') : b.boss.name,
    )
  if (b.detained) states.push(b.punished ? t('hud.detained', combat) : t('hud.lock'))
  if (b.springCount) states.push(t('hud.springBonus', { bonus: Math.round(100 * combat.springBonus * b.springCount) }))
  o.setAttribute('aria-label', t('hud.health', {
    side: seatCaption(g, b), boat: b.name, hp: b.hp, max: b.max, status: states.join(' · '),
  }).trim())
}

function updateRange(g, fire) {
  fire.title = g.recon || g.boats.length > 2 ? t('hud.freeRange') : t('hud.' + rangeClass(distance(g)))
}

// Custom formations can have up to five boats along one flank. Reserve space
// for each visible tray, including those still to be placed.
export function localLayout(plates, panels, w, h, turn, { overview = false, preferRim = overview } = {}) {
  const placed = [], result = []
  const visible = plates.filter(Boolean)
  const horizontal = overview ? w / h >= 1.18 : w > h
  const inwardPenalty = overview ? 24 : 80
  const boats = visible.map(({ leftEdge: left, rightEdge: right, y: top, bottom }) => ({ left, right, top, bottom }))
  const gap = visible.length > 2 && Math.min(w, h) <= 440 ? 3 : w < 350 ? 5 : 9
  function overlap(a, b) {
    const dx = Math.min(a.right, b.right) - Math.max(a.left, b.left) + gap
    const dy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) + gap
    return dx > 0 && dy > 0 ? dx * dy : 0
  }
  // Build short chart columns from the dock upwards, so the upper plates
  // can yield space. Elsewhere give the active seat first choice.
  if (overview && horizontal && visible.length > 2) visible.sort((a, b) => b.bottom - a.bottom)
  else visible.sort((a, b) => Number(b.i === turn) - Number(a.i === turn) || b.height - a.height)
  for (const a of visible) {
    const { x, width, height } = a
    const centerY = a.centerY ?? (a.y + a.bottom) / 2
    const cx = x - width / 2, cy = centerY - height / 2
    let best, cost = Infinity, blocked = true
    function candidate(l, t) {
      const left = Math.round(clamp(l, 6, w - width - 6))
      const top = Math.round(clamp(t, 6, h - height - 6))
      const r = { left, top, right: left + width, bottom: top + height }
      const flank = (visible.length > 2 || overview) && horizontal &&
        (x < w / 2 ? r.right < a.leftEdge : r.left > a.rightEdge)
      const penalty = boats.reduce((n, b) => n + overlap(r, b), 0) * 10
        + panels.reduce((n, b) => n + overlap(r, b), 0) * 100
        + placed.reduce((n, b) => n + overlap(r, b), 0) * 1000
      // On small screens, prefer the outside of the formation so the
      // approach to the islands stays open. Collisions still take priority.
      const inward = preferRim && (horizontal
        ? (x < w / 2 ? left > a.rightEdge : r.right < a.leftEdge)
        : (a.y + a.bottom < h ? top > a.bottom : r.bottom < a.y))
      // Above each boat is the natural reading order in a head-to-head duel.
      const above = !preferRim && visible.length <= 2 && r.bottom < a.y
      // On the chart, a diagonal callout can appear to label the next boat.
      // Favour a clear horizontal or vertical line to the intended hull.
      const skew = overview && !flank ? Math.min(Math.abs(left - cx), Math.abs(top - cy)) : 0
      const score = Math.hypot((left - cx) * (flank ? 0.32 : 1), top - cy) + penalty
        + (inward ? inwardPenalty : 0) - (above ? 60 : 0) + skew
      if (score < cost) {
        best = r
        cost = score
        blocked = penalty > 0 || inward
      }
    }
    candidate(cx, a.y - height - 15)
    candidate(cx, a.bottom + 15)
    candidate(a.leftEdge - width - 15, cy)
    candidate(a.rightEdge + 15, cy)
    // Slide along the same edge before giving up the gap for the pointer.
    if (overview && horizontal) {
      const outsideX = x < w / 2 ? a.leftEdge - width - 15 : a.rightEdge + 15
      for (const p of placed) {
        candidate(outsideX, p.top - height - gap)
        candidate(outsideX, p.bottom + gap)
      }
    }
    if (blocked) {
      const xs = [cx, 6, w - width - 6], ys = [cy, 6, h - height - 6]
      for (const b of [...boats, ...panels, ...placed]) {
        xs.push(b.left - width - gap - 1, b.right + gap + 1)
        ys.push(b.top - height - gap - 1, b.bottom + gap + 1)
      }
      for (const x of xs) for (const y of ys) candidate(x, y)
    }
    placed.push(best)
    result[a.i] = best
  }
  return result
}

function positionMeter(power, boat, w, h) {
  // The projected hull can cross the centre during the camera transition.
  // Keep the same side through that interval instead of chasing the midpoint.
  const trigger = power.parentElement
  const rect = trigger.getBoundingClientRect()
  const scale = rect.height / trigger.offsetHeight
  const left = boat.x > w * .56 || (power.dataset.edge === 'left' && boat.x > w * .44)
  const width = power.offsetWidth * scale
  const space = left ? boat.leftEdge : w - boat.rightEdge
  const gutter = clamp(w * .025, 8, 52)
  // On desktop, sit above the trigger or its mirror image. Leave clearance
  // for the ruler if the ship has moved towards that side of the screen.
  const inset = w >= 950 && w > h
    ? Math.max(gutter, Math.min(w * .30 - width / 2, space - width - w * .055))
    : gutter
  power.dataset.edge = left ? 'left' : 'right'
  power.classList.toggle('inset', inset >= 158)
  power.style.left = ((left ? inset : w - inset) - rect.left) / scale + 'px'
}

export function positionLabels(g, board, ids, labels, anchors) {
  const w = innerWidth, h = innerHeight
  const boat = anchors[g.turn]
  if (!ids.power.hidden && boat) positionMeter(ids.power, boat, w, h)
  const notice = ids.notice.classList.contains('show')
  const panels = [
    ids.pause.parentElement, ids.turnText.parentElement,
    ids.fire.closest('.dock'), ids.view, ids.rangeTools, ids.power, ids.chargeHint, ids.memoryPower, ids.supply,
    ...(ids.gestureHint.hidden ? [] : [ids.gestureHint]),
    ids.game.querySelector('.logo'), ids.harbor, ids.coachPoint,
    ...(notice ? [ids.notice] : [ids.coach]),
  ]
    .map((o) => o.getBoundingClientRect()).filter((r) => r.width && r.height)
  const compact = w <= 690 || h <= 500
  const port = !compact && !ids.harbor.hidden ? ids.harbor.getBoundingClientRect() : null
  const overview = board.top && !!g.ground?.arena
  const stacked = g.boats.length > 2
    ? w <= 440 || (!overview && h <= 420 && w <= 760)
    : g.ground?.arena && w <= 440 && h <= 680
  ids.labels.classList.toggle('stacked', !!stacked)
  const plates = anchors.map((a, i) => {
    const o = labels[i]
    if (!a || o.hidden || (board.zoom > 0.05 && g.turn === i) || a.x < 0 || a.x > w || a.centerY < 0 || a.centerY > h)
      return null
    // In the departure lesson, keep the friendly portrait above the exit.
    const y = i === 0 && port ? Math.min(a.y, port.top) : a.y
    return { ...a, i, y, width: o.offsetWidth, height: o.offsetHeight }
  })
  const preferRim = overview || ((!g.local || g.naval || g.boats.length > 2) && compact && !board.zoom)
  const points = localLayout(plates, panels, w, h, g.turn, { preferRim, overview })
  for (const [i, a] of plates.entries()) {
    const o = labels[i]
    o.style.opacity = a ? '1' : '0'
    o.style.visibility = a ? 'visible' : 'hidden'
    if (!a) continue
    const { left, right, top, bottom } = points[i]
    o.style.setProperty('--plate-x', (left + right) / 2 + 'px')
    o.style.setProperty('--plate-y', bottom + 'px')
    const dx = Math.max(a.leftEdge - right, left - a.rightEdge)
    const dy = Math.max(a.y - bottom, top - a.bottom)
    const west = dx > dy && right < a.leftEdge, east = dx > dy && left > a.rightEdge
    o.classList.toggle('west', west)
    o.classList.toggle('east', east)
    o.classList.toggle('below', !west && !east && top >= a.bottom)
    o.style.setProperty('--tip-x', clamp(a.x - left, 12, a.width - 12) + 'px')
    o.style.setProperty('--tip-y', a.centerY - top + 'px')
  }
}
