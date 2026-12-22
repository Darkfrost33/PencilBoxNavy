import { descendingArc } from './ballistics.js'
import { active, muzzle, velocity } from './game.js'
import { NAVAL_CELL, wind } from './grounds.js'
import { t } from './i18n.js'
import { loadAt } from './roster.js'

// Open water, measured from the centre of the case. Rotation of the projectile
// and the height of an actual target make this a reference, not an aim assist.
export function waterRange(boat, gun, extension, power, windForce) {
  const pose = { ...boat, extensions: [...boat.extensions] }
  pose.extensions[gun] = extension
  const release = muzzle(pose, gun)
  const forward = (release.x - pose.x) * Math.cos(pose.angle) - (release.z - pose.z) * Math.sin(pose.angle)
  const height = loadAt(pose, gun).size[1] / 2 - release.y
  const arc = descendingArc(velocity(power, pose, gun), height)
  return { cells: (forward + arc.range) / NAVAL_CELL, drift: arc.drift * Math.abs(windForce) / NAVAL_CELL }
}

export function rangeCard(g) {
  const b = active(g), gun = g.gun
  const powers = [50, 60, 70, 80, 90, 100]
  const current = Math.round(b.extensions[gun] * 100)
  const slides = [...new Set([0, 10, 20, 40, 60, 80, 100, current])].sort((a, b) => a - b)
  const row = (slide) => powers.map((power) =>
    waterRange(b, gun, slide === current ? b.extensions[gun] : slide / 100, power / 100, wind(g)))
  const shim = Math.round(b.shims[gun] * 100)
  const pitch = shim ? t(shim > 0 ? 'hud.high' : 'hud.low') + ' ' + Math.abs(shim) + '%' : t('hud.standard')
  return `
    <div class="chartStrip"><span>${b.ship.name}</span><span>${pitch}</span>
      <span>${t('cup.grid', { meters: NAVAL_CELL * .05 })}</span></div>
    <table>
      <caption>${t('chart.axes')}</caption>
      <thead><tr><th scope="col">${t('chart.ruler')}</th>${powers.map((p) => `<th scope="col">${p}%</th>`).join('')}</tr></thead>
      <tbody>${slides.map((slide) => `
        <tr class="${slide === current ? 'selected' : ''}">
          <th scope="row">${slide}%</th>${row(slide).map((v) => `<td>${v.cells.toFixed(1)}</td>`).join('')}
        </tr>`).join('')}</tbody>
      <tfoot><tr><th scope="row">${t('chart.drift')}</th>
        ${row(current).map((v) => `<td>${v.drift.toFixed(2)}</td>`).join('')}</tr></tfoot>
    </table>
    <p>${t('chart.read')}</p>
    <div class="chartNotes">
      <p><b aria-hidden="true">◎</b>${t('chart.echo')}</p>
      <p><b aria-hidden="true">⊗</b>${t('chart.memory')}</p>
      <p><b aria-hidden="true">⚑</b>${t('chart.move')}</p>
    </div>`
}
