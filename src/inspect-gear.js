import { t } from './i18n.js'
import { clamp } from './game.js'

// The equipment viewer borrows the thumbnail renderer while the menu is
// inert. No animation loop and no additional WebGL context are needed.
export function inspectGear(board, spec) {
  const { canvas, draw, dispose } = board.inspectCase(spec)
  const dialog = document.createElement('dialog')
  dialog.id = 'gearViewer'
  dialog.setAttribute('aria-labelledby', 'gearTitle')
  dialog.innerHTML = `<div><h2 id="gearTitle">${spec.name}</h2>
    <span>${t('country.' + spec.perk.country)}　/　${spec.perk.name}</span>
    <button aria-label="${t('international.close')}">×</button></div>
    <footer><small>${t('international.drag')}</small>
      <button id="spin">${t('international.rotate')}</button>
      <button id="centerGear">${t('international.reset')}</button>
    </footer>`
  dialog.querySelector('footer').before(canvas)
  let yaw, tilt, drag
  const reset = () => {
    yaw = -0.35
    tilt = 0.82
    draw(yaw, tilt)
  }
  dialog.querySelector('button').onclick = () => dialog.close()
  dialog.querySelector('#spin').onclick = () => {
    yaw += Math.PI / 4
    draw(yaw, tilt)
  }
  dialog.querySelector('#centerGear').onclick = reset
  canvas.onpointerdown = (e) => {
    if (!e.isPrimary) return
    canvas.setPointerCapture(e.pointerId)
    drag = { x: e.clientX, y: e.clientY, yaw, tilt }
  }
  canvas.onpointermove = (e) => {
    if (!drag || !canvas.hasPointerCapture(e.pointerId)) return
    yaw = drag.yaw - (e.clientX - drag.x) * 5 / canvas.clientWidth
    tilt = clamp(drag.tilt - (e.clientY - drag.y) * 2 / canvas.clientHeight, 0.06, 1.17)
    draw(yaw, tilt)
  }
  canvas.onlostpointercapture = () => { drag = null }
  dialog.onclose = () => {
    canvas.onpointerdown = canvas.onpointermove = canvas.onlostpointercapture = null
    canvas.remove()
    dispose()
    dialog.remove()
  }
  document.body.append(dialog)
  dialog.showModal()
  reset()
}
