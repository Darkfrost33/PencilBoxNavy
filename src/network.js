import { t } from './i18n.js'
import { Duel } from './match-sync.js'
import { Peer } from 'peerjs'
import { FLEET, sides } from './game.js'
import { CLASS, AMMO } from './roster.js'
import { MAPS } from './grounds.js'
import { savedId, savedSlot } from './catalog.js'
import { editions } from './editions.js'
import { choose } from './menus.js'
import { roster, copyRoster, validSkin } from './loadouts.js'

export { Duel }

// Every guest has one ordered data channel to the host. Only the host
// relays actions and publishes authoritative post-flight checkpoints.
// A different catalog order or simulation build gets a distinct room namespace.
const prefix = 'pencilbox-navy-' + __MATCH_VERSION__ + '-'
const valid = (n, max) => Number.isInteger(n) && n >= 0 && n < max
const choiceOk = (c) =>
  c &&
  valid(c.pilot, CLASS.length) &&
  valid(c.hull, FLEET.length) &&
  validSkin(c.skin) &&
  valid(c.ammo, AMMO.length) &&
  valid(c.map, MAPS.length)
const savedKey = 'pencilbox.online.v1'
const choicesByField = { pilot: CLASS, hull: FLEET, ammo: AMMO, skin: editions, map: MAPS }
function choiceRefs(choice, convert) {
  return Object.fromEntries(Object.entries(choicesByField).map(([field, items]) => [field, convert(items, choice[field])]))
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
      <strong id="leaveTitle">${t('room.confirm')}</strong>
      <p id="leaveNote">${side ? (connected ? t('room.cancelGame') : t('room.rejoin')) : t('room.close')}</p>
      <footer>
        <button class="paper" value="stay" autofocus>${t('room.stay')}</button>
        <button class="primary" value="leave">${t('room.leave')}</button>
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
      '<h2 id="panelTitle">' + t('home.online') + '</h2>' + html + '<button class="paper" id="roomExit">' + t('menu.home') + '</button>'
    const exit = el('#roomExit')
    if (!closed && (connected || el('#roomNumber'))) {
      exit.textContent = t('room.exit')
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
  function fail(reason = t('room.mismatch')) {
    if (closed) return false
    close()
    if (duel) leave(reason)
    else {
      page('<p role="alert"></p><button id="roomRetry" class="primary">' + t('room.retry') + '</button>')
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
    if (!channel?.open) return fail(t('room.offline'))
    try {
      channel.send(m)
    } catch {
      fail(t('room.offline'))
    }
  }
  function home() {
    page(`<button id="host" class="primary">${t('room.host')}</button><div class="divider">${t('room.or')}</div>
    <form id="joinRoom"><input id="roomInput" aria-label="${t('room.code')}" placeholder="${t('room.code')}" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required autocomplete="off"><button id="join" class="paper">${t('room.join')}</button></form>
    <p>${t('room.rules', { max: sides.length })}<br>${t('room.privacy')}</p>`)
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
    if (choices[0]) el('#roomStatus').textContent = t('room.ready', { ready, total })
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
      const savedChoice = JSON.parse(localStorage.getItem(savedKey))
      const prior = savedChoice?.ids ? choiceRefs(savedChoice.ids, savedSlot) : savedChoice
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
          localStorage.setItem(savedKey, JSON.stringify({ ...local, ids: choiceRefs(local, savedId) }))
        } catch {}
        waiting(t('room.sideReady', { side: sides[side] }) + (side ? '' : ' · ' + MAPS[local.map].name), t('room.gear'))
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
      t('room.count', {
        joined, total,
        status: joined === 1 ? t('room.wait') : joined === total ? t('room.full') : t('room.invite'),
      })
    button.disabled = joined < 2
    button.textContent =
      joined < 2 ? t('room.minimum') : t(joined === 2 ? 'room.duel' : 'room.free', { count: joined })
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
      fail(side ? t('room.hostLeft') : t('room.left'))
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
        if (m?.type === 'full') return fail(t('room.closed'))
        if (
          m?.type === 'seats' &&
          valid(m.total, sides.length + 1) && m.total >= 2 &&
          valid(m.side, m.total) &&
          m.side &&
          valid(m.joined, m.total + 1)
        ) {
          total = m.total
          side = m.side
          clearTimeout(timer)
          return waiting(t('room.side', { side: sides[side] }),
            t('room.count', { joined: m.joined, total, status: t('room.waitHost') }))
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
    if (!/^[0-9]{6}$/.test(id)) return fail(t('room.invalid'))
    side = seat
    number = id
    waiting(side ? t('room.joining') : t('room.creating'), t('room.connecting'))
    try {
      const p = (peer = new Peer(side ? undefined : prefix + id))
      timer = setTimeout(() => fail(t('room.timeout')), 24000)
      p.on('open', () => {
        if (closed || peer !== p) return
        if (side) bind(p.connect(prefix + id, { reliable: true, serialization: 'json' }))
        else {
          clearTimeout(timer)
          waiting(t('room.blueCode'), t('room.wait'))
          const copy = document.createElement('button')
          copy.className = 'paper'
          copy.textContent = t('room.copy')
          copy.onclick = async () => {
            try {
              await navigator.clipboard.writeText(id)
              copy.textContent = t('room.copied')
            } catch {
              copy.textContent = t('room.manual')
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
            ? t('room.missing')
            : e.type === 'unavailable-id'
              ? t('room.taken')
              : t('room.service'),
        )
      })
      p.on('disconnected', () => {
        if (peer === p && !closed && !connected) fail(t('room.disconnected'))
      })
    } catch {
      fail(t('room.browser'))
    }
  }
  home()
  return { close }
}
