import { period } from './guard.js'
import { Peer } from 'peerjs'
import { AP, FLEET, sides, ended, active, accept, propose, restore, prepareTurn } from './game.js'
import { CLASS, AMMO, MAX_SHIELDS, SHIELD_PAIR } from './roster.js'
import { MAPS } from './grounds.js'
import { choose } from './menus.js'
import { roster, copyRoster, validSkin } from './loadouts.js'

// Every guest has one ordered data channel to the host. Only the host
// relays actions and publishes authoritative post-flight checkpoints.
// Clients replay shield collisions locally and must agree on the orbit and pickup rules.
const prefix = 'pencilbox-navy-v82-'
const valid = (n, max) => Number.isInteger(n) && n >= 0 && n < max
const bounded = (n, max = 1) => Number.isFinite(n) && Math.abs(n) <= max
const unit = (n) => bounded(n) && n >= 0
const choiceOk = (c) =>
  c &&
  valid(c.pilot, CLASS.length) &&
  valid(c.hull, FLEET.length) &&
  validSkin(c.skin) &&
  valid(c.ammo, AMMO.length) &&
  valid(c.map, MAPS.length)
const savedKey = 'pencilbox.online.v1'
const parts = ['painted', 'spent', 'stuck', 'detained', 'sprinted', 'evaded']
const checkpoint = (b) => ({
  hp: b.hp,
  shield: b.shield,
  offset: b.offset,
  flags: parts.map((k) => !!b[k]),
  disabled: b.disabled,
  extensions: b.extensions,
  shims: b.shims,
  springEnd: b.springEnd || 0,
  springCount: b.springCount || 0,
  resupply: b.resupply || 0,
  lastPickup: b.lastPickup || null,
})
function restoreBoat(b, state) {
  if (
    !state ||
    !valid(state.hp, b.max + 1) ||
    !valid(state.shield, MAX_SHIELDS + 1) ||
    state.shield > b.shield + SHIELD_PAIR ||
    !unit(state.offset) ||
    !valid(state.springCount, 4) ||
    ![-1, 0, 1].includes(state.springEnd) ||
    !valid(state.resupply, 1e6) ||
    ![null, 'shield', 'repair'].includes(state.lastPickup)
  )
    return false
  const check = (a, n, f) => Array.isArray(a) && a.length === n && a.every(f)
  if (
    !check(state.extensions, b.guns.length, unit) ||
    !check(state.shims, b.guns.length, (n) => bounded(n)) ||
    !check(state.flags, parts.length, (x) => typeof x === 'boolean') ||
    !Array.isArray(state.disabled) ||
    state.disabled.length >= b.guns.length ||
    !state.disabled.every((j) => valid(j, b.guns.length))
  )
    return false
  for (const k of [
    'hp',
    'shield',
    'offset',
    'extensions',
    'shims',
    'disabled',
    'springEnd',
    'springCount',
    'resupply',
    'lastPickup',
  ])
    b[k] = state[k]
  parts.forEach((k, i) => (b[k] = state.flags[i]))
  return true
}

export class Duel {
  constructor(side, send, fail) {
    this.side = side
    this.send = send
    this.fail = fail
    this.queue = []
    this.serial = 0
  }
  receive(m) {
    if (
      !m ||
      !['act', 'undo', 'fire', 'state'].includes(m.type) ||
      (m.type === 'state' && !this.side) ||
      this.queue.length >= 160
    )
      return this.fail()
    this.queue.push(m)
  }
  action(a) {
    const { pose, from, gun, mode } = a
    this.send({
      type: 'act',
      serial: this.serial,
      mode,
      gun,
      value: pose.extensions[gun],
      angle: pose.angle - from.angle,
      dx: pose.x - from.x,
      dz: pose.z - from.z,
    })
  }
  undo() {
    this.send({ type: 'undo', serial: this.serial })
  }
  fire(g, p) {
    this.send({
      type: 'fire',
      serial: this.serial,
      p,
      seed: g.shotSeed,
      clock: g.shieldTime,
      shim: active(g).shims[g.gun],
    })
  }
  // Replay only committed steps, in order, after any earlier animation.
  pump(g, controls, board, shoot, refresh) {
    if (g.phase !== 'aim' || board.voyage || !this.queue.length) return
    const m = this.queue.shift()
    if (g.turn === this.side || m.from !== g.turn || m.serial !== this.serial) return this.fail()
    if (m.type === 'act') {
      if (
        !['move', 'aim', 'ruler'].includes(m.mode) ||
        !valid(m.gun, active(g).guns.length) ||
        !unit(m.value) ||
        // A light hull can afford a continuous turn beyond half a circle.
        // propose() still checks the full sweep against stamina and obstacles.
        !bounded(m.angle, 2 * Math.PI) ||
        !bounded(m.dx, 10) ||
        !bounded(m.dz, 10)
      )
        return this.fail()
      const a = propose(g, m.mode, m)
      if (a.cost <= 0 || !accept(g, a)) return this.fail()
      controls.history.push(a.from)
      if (a.mode !== 'aim') board.travel(a)
    } else if (m.type === 'undo' && controls.history.length) {
      restore(g, controls.history.pop())
    } else if (
      m.type === 'fire' &&
      unit(m.p) &&
      unit(m.seed) &&
      bounded(m.shim) &&
      bounded(m.clock, period) &&
      m.clock >= 0
    ) {
      active(g).shims[g.gun] = m.shim
      g.shieldTime = m.clock
      shoot(m.p, m.seed)
    } else return this.fail()
    if (!this.side) this.send(m, m.from)
    board.shadows()
    refresh()
  }
  // The guest waits at the end of the animation for a host checkpoint.
  // Frame rates, hit stops and optional close-ups can differ on each device.
  settle(g) {
    if (!this.side) {
      this.out = new Set(g.boats.filter((b) => !b.hp).map((b) => b.side))
      this.send({
        type: 'state',
        serial: this.serial,
        turn: g.turn,
        foe: g.foe,
        lastHit: g.lastHit ?? null,
        gun: g.gun,
        round: g.round,
        follow: !!g.followUp,
        ap: g.ap,
        boats: g.boats.map(checkpoint),
        props: g.props.map((o) => !!o.spent),
      })
    } else {
      const m = this.queue.shift()
      if (
        m?.type !== 'state' ||
        m.serial !== this.serial ||
        !valid(m.turn, g.boats.length) ||
        !valid(m.foe, g.boats.length) ||
        (m.lastHit !== null && !valid(m.lastHit, g.boats.length)) ||
        !valid(m.gun, g.boats[m.turn].guns.length) ||
        !valid(m.round, 1e6) ||
        !valid(m.ap, AP + 1) ||
        typeof m.follow !== 'boolean' ||
        !Array.isArray(m.boats) ||
        m.boats.length !== g.boats.length ||
        !Array.isArray(m.props) ||
        m.props.length !== g.props.length ||
        !g.boats.every((b, i) => restoreBoat(b, m.boats[i]))
      )
        return this.fail()
      g.props.forEach((o, i) => (o.spent = !!m.props[i]))
      Object.assign(g, {
        turn: m.turn,
        foe: m.foe,
        lastHit: m.lastHit,
        gun: m.gun,
        round: m.round,
        ap: m.ap,
        followUp: m.follow,
      })
      g.phase = ended(g) ? 'over' : 'aim'
      if (g.phase === 'aim' && !g.followUp) prepareTurn(g)
    }
    this.serial++
    return true
  }
}

export function lobby(panel, board, start, leave) {
  let peer,
    total,
    timer,
    closed = false,
    side,
    number,
    duel,
    connected = false
  // Keep channel identity stable while waiting. Seats can change when a guest leaves.
  const links = new Map(),
    choices = []
  const el = (s) => panel.querySelector(s)
  function confirmExit() {
    if (closed || duel || el('#leaveRoom')) return
    const dialog = document.createElement('dialog')
    dialog.id = 'leaveRoom'
    dialog.setAttribute('aria-labelledby', 'leaveTitle')
    dialog.setAttribute('aria-describedby', 'leaveNote')
    dialog.innerHTML = `<form method="dialog">
      <strong id="leaveTitle">确定退出房间？</strong>
      <p id="leaveNote">${side ? '退出后，本次对局会取消。' : '你是房主，退出后将解散房间。'}</p>
      <footer>
        <button class="paper" value="stay" autofocus>留在房间</button>
        <button class="primary" value="leave">确认退出</button>
      </footer>
    </form>`
    dialog.onclick = (e) => {
      if (e.target === dialog) dialog.close()
    }
    dialog.onclose = () => {
      if (!dialog.isConnected) return
      dialog.remove()
      if (dialog.returnValue === 'leave' && !closed && !duel) leave()
    }
    panel.append(dialog)
    dialog.showModal()
  }
  function page(html) {
    panel.className = 'room'
    panel.innerHTML =
      '<h2 id="panelTitle">好友联机</h2>' + html + '<button class="paper" id="roomExit">返回主菜单</button>'
    const exit = el('#roomExit')
    if (connected && !closed) {
      exit.textContent = '退出房间'
      exit.onclick = confirmExit
    } else exit.onclick = () => leave()
  }
  function close() {
    closed = true
    clearTimeout(timer)
    for (const c of links.keys()) c.close()
    links.clear()
    choices.length = 0
    peer?.destroy()
  }
  function fail(reason = '对战数据不一致，请重新开房。') {
    if (closed) return false
    close()
    if (duel) leave(reason)
    else {
      page('<p role="alert"></p><button id="roomRetry" class="primary">再试一次</button>')
      el('p').textContent = reason
      el('#roomRetry').onclick = () => {
        closed = false
        peer = duel = null
        connected = false
        home()
      }
    }
    return false
  }
  function send(m, except) {
    for (const [c, id] of links) if (id !== except) post(c, { from: side, ...m })
  }
  function post(channel, m) {
    if (closed) return
    if (!channel?.open) return fail('连接已断开，请重新开房。')
    try {
      channel.send(m)
    } catch {
      fail('连接已断开，请重新开房。')
    }
  }
  function home() {
    page(`<button id="host" class="primary">创建房间</button><div class="divider">或</div>
    <form id="joinRoom"><input id="roomInput" aria-label="六位房间号" placeholder="六位房间号" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required autocomplete="off"><button id="join" class="paper">加入</button></form>
    <p>支持 2 至 4 人，房主点开始时确定人数。<br>房间号只分享给好友，房主要留到最后。</p>`)
    el('#host').onclick = () =>
      connect(0, String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000)))
    el('input').oninput = (e) => (e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6))
    el('form').onsubmit = (e) => {
      e.preventDefault()
      connect(1, el('input').value)
    }
  }
  function waiting(title, note) {
    page(
      '<p>' +
        title +
        '</p><strong id="roomNumber">' +
        number +
        '</strong><p id="roomStatus" role="status">' +
        note +
        '</p>',
    )
  }
  function checkCrew() {
    const ready = choices.filter(Boolean).length
    if (choices[0]) el('#roomStatus').textContent = '准备就绪 ' + ready + ' / ' + total + ' 人'
    if (ready !== total || closed || duel) return
    send({ type: 'start', crew: choices })
    launch(choices)
  }
  function launch(crew) {
    const setup = {
      cpu: false,
      map: crew[0].map,
      pilots: crew.map((c) => c.pilot),
      skins: crew.map((c) => c.skin ?? null),
      types: crew.map((c) => c.hull),
      ammo: crew.map((c) => c.ammo),
    }
    duel = new Duel(side, send, fail)
    start(setup, duel)
  }
  function gear() {
    if (closed || connected) return
    connected = true
    clearTimeout(timer)
    const initial = roster(false)
    while (initial.types.length < total) {
      initial.pilots.push(initial.types.length)
      initial.types.push(0)
      initial.skins.push(null)
      initial.ammo.push(0)
    }
    let saved
    try {
      const prior = JSON.parse(localStorage.getItem(savedKey))
      if (choiceOk(prior)) {
        initial.pilots[side] = prior.pilot
        initial.types[side] = prior.hull
        initial.skins[side] = prior.skin ?? null
        initial.ammo[side] = prior.ammo
        initial.map = prior.map
        saved = copyRoster(initial)
      }
    } catch {}
    panel.className = 'assembly'
    choose(panel, board, initial, {
      saved,
      seat: side,
      cancel: confirmExit,
      start: () => {
        const local = (choices[side] = {
          pilot: initial.pilots[side],
          hull: initial.types[side],
          skin: initial.skins[side],
          ammo: initial.ammo[side],
          map: initial.map,
        })
        try {
          localStorage.setItem(savedKey, JSON.stringify(local))
        } catch {}
        waiting(sides[side] + '已准备' + (side ? '' : ' · ' + MAPS[local.map].name), '等好友选好搭配…')
        if (side) send({ type: 'ready', choice: local })
        else checkCrew()
      },
    })
  }
  function readyRoom(begin = false) {
    if (side || closed || connected) return
    const button = el('#roomStart')
    if (!button) return
    const guests = [...links.keys()].filter((c) => c.open)
    const joined = guests.length + 1
    const lock = begin && joined >= 2
    // Send consecutive seats again just before welcome, even if someone left
    // between the last lobby update and the host clicking Start.
    total = lock ? joined : sides.length
    guests.forEach((c, index) => {
      const seat = index + 1
      links.set(c, seat)
      post(c, { type: 'seats', joined, total, side: seat })
    })
    if (closed) return
    if (lock) {
      for (const c of links.keys()) {
        if (c.open) continue
        links.delete(c)
        c.close()
      }
      send({ type: 'welcome' })
      gear()
      return
    }
    el('#roomStatus').textContent =
      '已到 ' +
      joined +
      ' / ' +
      total +
      ' 人 · ' +
      (joined === 1 ? '等待好友加入' : joined === total ? '房间已满' : '可继续邀请好友')
    button.disabled = joined < 2
    button.textContent =
      joined < 2 ? '至少 2 人开始' : '开始游戏 · ' + joined + (joined === 2 ? ' 人对决' : ' 人混战')
  }
  function bind(c) {
    if (connected || links.size >= sides.length - 1) {
      c.on('open', () => {
        c.send({ type: 'full' })
        setTimeout(() => c.close(), 450)
      })
      return
    }
    links.set(c, side ? 0 : null)
    const stale = () => closed || !links.has(c)
    function disconnected() {
      if (stale()) return
      if (!side && !connected) {
        links.delete(c)
        readyRoom()
        return
      }
      // A knocked-out guest can leave without interrupting the remaining turns.
      if (!side && duel?.out?.has(links.get(c))) {
        links.delete(c)
        return
      }
      fail(side ? '房主已离开房间。' : '好友已离开房间。')
    }
    const timeout = setTimeout(() => {
      if (!stale() && !c.open) {
        disconnected()
        c.close()
      }
    }, 24000)
    c.on('open', () => {
      clearTimeout(timeout)
      if (!stale()) readyRoom()
    })
    c.on('data', (m) => {
      if (stale()) return
      const id = links.get(c)
      if (duel) {
        if (side) return duel.receive(m)
        // The host takes the sender from the connection and relays committed
        // actions only when it has replayed them. Clients cannot send state.
        return duel.receive({ ...m, from: id })
      }
      if (side && !connected) {
        if (m?.type === 'full') return fail('房间已满或已开始游戏。')
        if (
          m?.type === 'seats' &&
          [2, 3, 4].includes(m.total) &&
          valid(m.side, m.total) &&
          m.side &&
          valid(m.joined, m.total + 1)
        ) {
          total = m.total
          side = m.side
          clearTimeout(timer)
          return waiting('你是' + sides[side], '已到 ' + m.joined + ' / ' + total + ' 人 · 等房主开始')
        }
        if (m?.type === 'welcome') return gear()
      }
      if (connected && !side && !choices[id] && m?.type === 'ready' && choiceOk(m.choice)) {
        choices[id] = m.choice
        return checkCrew()
      }
      if (
        connected &&
        side &&
        choices[side] &&
        m?.type === 'start' &&
        Array.isArray(m.crew) &&
        m.crew.length === total &&
        m.crew.every(choiceOk)
      )
        return launch(m.crew)
      fail()
    })
    c.on('close', disconnected)
    c.on('error', disconnected)
  }
  function connect(seat, id) {
    if (!/^[0-9]{6}$/.test(id)) return fail('请填写六位数字房间号。')
    side = seat
    number = id
    waiting(side ? '正在加入房间' : '正在创建房间', '正在连接…')
    try {
      const p = (peer = new Peer(side ? undefined : prefix + id))
      timer = setTimeout(() => fail('连接超时，请确认房间号，或换一个网络。'), 24000)
      p.on('open', () => {
        if (closed || peer !== p) return
        if (side) bind(p.connect(prefix + id, { reliable: true, serialization: 'json' }))
        else {
          clearTimeout(timer)
          waiting('蓝方房间号', '等待好友加入')
          const copy = document.createElement('button')
          copy.className = 'paper'
          copy.textContent = '复制房间号'
          copy.onclick = async () => {
            try {
              await navigator.clipboard.writeText(id)
              copy.textContent = '已复制'
            } catch {
              copy.textContent = '请选中数字复制'
            }
          }
          el('#roomNumber').after(copy)
          const begin = document.createElement('button')
          begin.id = 'roomStart'
          begin.className = 'primary'
          begin.onclick = () => readyRoom(true)
          el('#roomStatus').after(begin)
          readyRoom()
        }
      })
      if (!side)
        p.on('connection', (c) => {
          if (peer === p && !closed) bind(c)
        })
      p.on('error', (e) => {
        if (closed || peer !== p || connected) return
        fail(
          e.type === 'peer-unavailable'
            ? '没找到这个房间，请核对房间号并确认双方已刷新到同一版本。'
            : e.type === 'unavailable-id'
              ? '房间号已占用，请重新创建。'
              : '联机服务暂时不可用，请检查网络。',
        )
      })
      p.on('disconnected', () => {
        if (peer === p && !closed && !connected) fail('联机服务已断开，请重新连接。')
      })
    } catch {
      fail('当前浏览器不支持直连，请使用新版浏览器。')
    }
  }
  home()
  function back() {
    const previous = el('.atlases .clubBack') || el('#previousStep, #roomExit')
    previous?.click()
  }
  return { close, back }
}
