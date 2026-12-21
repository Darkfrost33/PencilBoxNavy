import { Peer } from 'peerjs'
import { FLEET, active, accept, propose, restore, prepareTurn } from './game.js'
import { CLASS, AMMO } from './roster.js'
import { MAPS } from './grounds.js'
import { choose } from './menus.js'
import { roster, copyRoster } from './loadouts.js'

// The PeerServer only introduces the two browsers. Game messages use one
// ordered, reliable DataChannel. A versioned namespace keeps old tabs apart.
const prefix = 'pencilbox-navy-v6-'
const valid = (n, max) => Number.isInteger(n) && n >= 0 && n < max
const bounded = (n, max = 1) => Number.isFinite(n) && Math.abs(n) <= max
const unit = (n) => bounded(n) && n >= 0
const choiceOk = (c) =>
  c &&
  valid(c.pilot, CLASS.length) &&
  valid(c.hull, FLEET.length) &&
  valid(c.ammo, AMMO.length) &&
  valid(c.map, MAPS.length)
const savedKey = 'pencilbox.online.v1'
const parts = ['shield', 'painted', 'spent', 'stuck', 'detained', 'sprinted', 'evaded']
const checkpoint = (b) => ({
  hp: b.hp,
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
    this.send({ type: 'fire', serial: this.serial, p, seed: g.shotSeed, shim: active(g).shims[g.gun] })
  }
  // Replay only committed steps, in order, after any earlier animation.
  pump(g, controls, board, shoot, refresh) {
    if (g.phase !== 'aim' || board.voyage || !this.queue.length) return
    const m = this.queue.shift()
    if (g.turn === this.side || m.serial !== this.serial) return this.fail()
    if (m.type === 'act') {
      if (
        !['move', 'aim', 'ruler'].includes(m.mode) ||
        !valid(m.gun, active(g).guns.length) ||
        !unit(m.value) ||
        !bounded(m.angle, Math.PI + 0.0001) ||
        !bounded(m.dx, 10) ||
        !bounded(m.dz, 10)
      )
        return this.fail()
      const a = propose(g, m.mode, m)
      if (a.cost <= 0 || !accept(g, a)) return this.fail()
      controls.history.push(a.from)
      board.travel(a)
    } else if (m.type === 'undo' && controls.history.length) {
      restore(g, controls.history.pop())
    } else if (m.type === 'fire' && unit(m.p) && unit(m.seed) && bounded(m.shim)) {
      active(g).shims[g.gun] = m.shim
      shoot(m.p, m.seed)
    } else return this.fail()
    board.shadows()
    refresh()
  }
  // The guest waits at the end of the animation for a host checkpoint.
  // Frame rates, hit stops and optional close-ups can differ on each device.
  settle(g) {
    if (!this.side) {
      this.send({
        type: 'state',
        serial: this.serial,
        turn: g.turn,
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
        !valid(m.turn, 2) ||
        !valid(m.gun, g.boats[m.turn].guns.length) ||
        !valid(m.round, 1e6) ||
        !bounded(m.ap, 6) ||
        m.ap < 0 ||
        typeof m.follow !== 'boolean' ||
        !Array.isArray(m.boats) ||
        !Array.isArray(m.props) ||
        m.props.length !== g.props.length ||
        !g.boats.every((b, i) => restoreBoat(b, m.boats[i]))
      )
        return this.fail()
      g.props.forEach((o, i) => (o.spent = !!m.props[i]))
      Object.assign(g, { turn: m.turn, gun: m.gun, round: m.round, ap: m.ap, followUp: m.follow })
      g.phase = g.boats.some((b) => !b.hp) ? 'over' : 'aim'
      if (g.phase === 'aim' && !g.followUp) prepareTurn(g)
    }
    this.serial++
    return true
  }
}

export function lobby(panel, board, start, leave) {
  let peer,
    channel,
    timer,
    closed = false,
    side,
    number,
    duel,
    local,
    other,
    connected = false
  const el = (s) => panel.querySelector(s)
  function page(html) {
    panel.className = 'room'
    panel.innerHTML =
      '<h2 id="panelTitle">好友联机</h2>' + html + '<button class="paper" id="roomExit">返回主菜单</button>'
    el('#roomExit').onclick = leave
  }
  function close() {
    closed = true
    clearTimeout(timer)
    channel?.close()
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
        peer = channel = duel = local = other = null
        connected = false
        home()
      }
    }
    return false
  }
  function send(m) {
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
    <p>两人打开同一网页，输入房间号直连。<br>房间无密码，只分享给好友。</p>`)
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
  function launch() {
    if (closed || !local || !other || duel) return
    const crew = side ? [other, local] : [local, other]
    const setup = {
      cpu: false,
      map: crew[0].map,
      pilots: crew.map((c) => c.pilot),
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
    let saved
    try {
      const prior = JSON.parse(localStorage.getItem(savedKey))
      if (choiceOk(prior)) {
        initial.pilots[side] = prior.pilot
        initial.types[side] = prior.hull
        initial.ammo[side] = prior.ammo
        initial.map = prior.map
        saved = copyRoster(initial)
      }
    } catch {}
    panel.className = 'assembly'
    choose(panel, board, initial, {
      saved,
      seat: side,
      cancel: leave,
      start: () => {
        local = {
          pilot: initial.pilots[side],
          hull: initial.types[side],
          ammo: initial.ammo[side],
          map: initial.map,
        }
        try {
          localStorage.setItem(savedKey, JSON.stringify(local))
        } catch {}
        waiting(side ? '红方已准备' : '蓝方已准备 · ' + MAPS[local.map].name, '等好友选好搭配…')
        send({ type: 'ready', choice: local })
        launch()
      },
    })
  }
  function bind(c) {
    if (channel) {
      c.on('open', () => {
        c.send({ type: 'full' })
        setTimeout(() => c.close(), 450)
      })
      return
    }
    channel = c
    if (!side) timer = setTimeout(() => fail('好友未能建立连接，请换一个网络后重试。'), 24000)
    c.on('open', () => {
      if (!closed && !side && c === channel) {
        send({ type: 'welcome' })
        gear()
      }
    })
    c.on('data', (m) => {
      if (closed || channel !== c) return
      if (duel) return duel.receive(m)
      if (side && !connected && m?.type === 'full') return fail('房间已经坐满了。')
      if (side && !connected && m?.type === 'welcome') return gear()
      if (connected && !other && m?.type === 'ready' && choiceOk(m.choice)) {
        other = m.choice
        return launch()
      }
      fail()
    })
    c.on('close', () => {
      if (c === channel) fail('好友已离开房间。')
    })
    c.on('error', () => {
      if (c === channel) fail('直连失败，试试换一个网络。')
    })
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
          waiting('蓝方房间号', '把这六位数字告诉好友，等对方加入。')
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
        }
      })
      if (!side)
        p.on('connection', (c) => {
          if (peer === p && !closed) bind(c)
        })
      p.on('error', (e) => {
        if (closed || peer !== p || channel?.open) return
        fail(
          e.type === 'peer-unavailable'
            ? '没找到这个房间，请核对六位数字。'
            : e.type === 'unavailable-id'
              ? '房间号已占用，请重新创建。'
              : '联机服务暂时不可用，请检查网络。',
        )
      })
      p.on('disconnected', () => {
        if (peer === p && !closed && !channel?.open) fail('联机服务已断开，请重新连接。')
      })
    } catch {
      fail('当前浏览器不支持直连，请使用新版浏览器。')
    }
  }
  home()
  return { close }
}
