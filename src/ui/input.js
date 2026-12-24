import { Controls } from '../controls.js'
import { active, isCPU, gauge, ready } from '../game.js'
import { renderGear } from '../hud.js'
import { t } from '../i18n.js'
import { toggleScope } from '../scope.js'
import * as audio from '../sound.js'

const now = () => performance.now() / 1000

export function bindInput(app) {
  const { ids, board, view } = app
  const { fire, power } = ids
  const { refresh, announce, setOverview } = view
  let held = null, adjusting = null, chargeAt = 0
  const chargePower = stamp => gauge(stamp - chargeAt, active(app.g))
  const controls = new Controls(ids, board, () => app.session,
    () => !!app.menu || !!held || adjusting !== null || app.session.remote,
    announce,
    () => {
      app.dirty = true
      if (!controls.pointer) refresh()
    },
  )

  function rigLocked() {
    return (
      !!(app.menu && app.menu !== 'intro') ||
      controls.pointer ||
      board.voyage ||
      held ||
      app.session.remote ||
      isCPU(app.g) ||
      app.g.phase !== 'aim'
    )
  }
  ids.arc.onpointerdown = (e) => {
    if (e.button || !e.isPrimary || adjusting !== null || rigLocked()) return e.preventDefault()
    adjusting = e.pointerId
  }
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'])
    window.addEventListener(event, (e) => {
      if (adjusting === e.pointerId) adjusting = null
    })
  ids.arc.oninput = () => {
    if (rigLocked()) return renderGear(app.g, board, ids, app.session.remote)
    const b = active(app.g),
      v = Number(ids.arc.value) / 100
    // Only snap a pointer drag. Arrow keys must be able to cross zero in 1% steps.
    const next = adjusting !== null && Math.abs(v) <= 0.035 ? 0 : v
    const previous = b.shims[app.g.gun]
    if (!app.session.setShim(next)) return
    if (Math.round(next * 5) !== Math.round(previous * 5)) audio.play('slide')
    board.shadows()
    app.dirty = true
    renderGear(app.g, board, ids, app.session.remote)
    announce(ids.arc.ariaValueText, 1.2)
  }
  function down(source) {
    audio.unlock()
    if (app.menu || held || app.session.remote || isCPU(app.g) || app.g.phase !== 'aim') return
    if (controls.pointer || board.voyage || adjusting !== null || !ready(app.g)) return
    held = { source, scope: board.scope, overview: board.top }
    chargeAt = now()
    app.session.startCharge()
  }
  function releaseCharge() {
    const source = held?.source
    held = null
    if (typeof source !== 'number') return
    if (fire.hasPointerCapture(source)) fire.releasePointerCapture(source)
    fire.style.width = ''
    fire.classList.remove('canceling')
    ids.chargeHint.textContent = ''
  }
  function up(source) {
    if (!held || source !== held.source) return
    releaseCharge()
    if (app.menu) return
    if (app.g.phase === 'charge') app.session.shoot(chargePower(now()))
  }
  function cancelInput() {
    adjusting = null
    controls?.cancel()
    const previous = held
    releaseCharge()
    if (app.session?.cancelCharge()) {
      power.hidden = true
      if (previous) {
        board.scope = previous.scope
        setOverview(previous.overview)
      }
      refresh()
    }
  }
  fire.onpointerdown = (e) => {
    if (e.button || !e.isPrimary || held || fire.disabled) return
    e.preventDefault()
    // Keep the hit area stable as the label changes, including in English.
    const bounds = fire.getBoundingClientRect()
    // Landscape scales the dock. Only pointer coordinates use the scaled bounds.
    const width = getComputedStyle(fire).width
    down(e.pointerId)
    if (held?.source !== e.pointerId) return
    held.bounds = bounds
    fire.style.width = width
    ids.chargeHint.textContent = t('hud.slideCancel')
    fire.setPointerCapture(e.pointerId)
  }
  fire.onpointermove = fire.onpointerup = (e) => {
    if (held?.source !== e.pointerId) return
    // A chorded right click arrives as pointermove in Chromium.
    if (e.buttons & 2 || e.button === 2) return cancelInput()
    const { left, top, right, bottom } = held.bounds
    const margin = e.pointerType === 'touch' ? 18 : 10
    const outside = e.clientX < left - margin || e.clientX > right + margin ||
      e.clientY < top - margin || e.clientY > bottom + margin
    if (e.type === 'pointerup') return outside ? cancelInput() : up(e.pointerId)
    if (outside === fire.classList.contains('canceling')) return
    fire.classList.toggle('canceling', outside)
    ids.chargeHint.textContent = t(outside ? 'hud.cancelCharge' : 'hud.slideCancel')
    fire.querySelector('strong').textContent = t(outside ? 'hud.cancelCharge' : 'hud.release')
  }
  fire.onpointercancel = fire.onlostpointercapture = (e) => {
    if (held?.source === e.pointerId) cancelInput()
  }
  // Pointer clicks leave Space available for shooting. Tab navigation keeps
  // the native Space activation of the focused button.
  ids.game.addEventListener('click', (e) => {
    if (e.detail && e.target.closest('button') === document.activeElement) document.activeElement.blur()
  }, true)
  window.addEventListener('keydown', (e) => {
    if (!app.g || e.isComposing || e.defaultPrevented) return
    if (e.key === 'Escape') {
      // Let native dialogs handle their own cancel without also leaving the menu behind them.
      if (e.repeat) return e.preventDefault()
      if (document.querySelector('dialog[open]') || app.menu === 'home') return
      e.preventDefault()
      if (app.menu) app.nav.back()
      else if (controls.pointer || held) cancelInput()
      else if (board.scope) switchScope()
      else app.nav.show('pause')
      return
    }
    if (e.ctrlKey || e.metaKey || e.altKey || app.menu || ids.traits.open) return
    if (e.key === 'Tab' && held) cancelInput()
    if (app.g.ground?.arena && e.code === 'KeyZ') {
      e.preventDefault()
      if (!e.repeat) switchScope()
      return
    }
    if (board.scope && (e.code === 'ArrowLeft' || e.code === 'ArrowRight') && e.target !== ids.arc) {
      e.preventDefault()
      if (!e.repeat) controls.nudge('aim', e.code === 'ArrowLeft' ? 1 : -1)
      return
    }
    if (e.target !== fire && e.target instanceof HTMLButtonElement) {
      if (e.repeat && e.key === 'Enter') e.preventDefault()
      return
    }
    if (e.code !== 'Space' && !(e.key === 'Enter' && e.target === fire)) return
    e.preventDefault()
    if (!e.repeat) down(e.code)
  })
  window.addEventListener('keyup', (e) => {
    up(e.code)
  })
  window.addEventListener('blur', () => {
    if (app.g) cancelInput()
  })
  document.addEventListener('visibilitychange', () => {
    audio.visibility(document.hidden)
    if (document.hidden && app.g && !app.session.duel && !app.menu && app.g.phase !== 'over') app.nav.show('pause')
  })
  window.addEventListener('resize', () => {
    if (app.g) cancelInput()
    board?.resize()
    app.dirty = true
  })
  window.addEventListener('contextmenu', (e) => e.preventDefault())
  window.addEventListener('pointerdown', (e) => {
    audio.unlock()
    if (held && e.button === 2) cancelInput()
  })
  function switchScope() {
    if (app.menu || ids.traits.open || !controls.canAct() || controls.pointer || !app.g.ground?.arena) return
    if (board.top) setOverview(false)
    toggleScope(board, ids)
    refresh()
    app.dirty = true
    audio.play('key')
  }
  ids.scopeBtn.onclick = switchScope
  ids.pullRuler.onclick = () => controls.nudge('ruler', -1)
  ids.pushRuler.onclick = () => controls.nudge('ruler', 1)
  ids.view.onclick = () => {
    if (controls.pointer || board.voyage || app.g.phase !== 'aim') return
    if (board.scope) return switchScope()
    setOverview(!board.top)
    audio.play('key')
  }

  return {
    controls, cancel: cancelInput, chargePower,
    get held() { return held },
    reset() {
      adjusting = null
      releaseCharge()
      controls.cancel()
    },
  }
}
