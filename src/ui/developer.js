import practice from '../../data/practice.json' with { type: 'json' }
import { active, propose, RAD } from '../game.js'
import { t } from '../i18n.js'
import { CLASS, portrait } from '../roster.js'
import { mapFor } from '../grounds.js'
import { ROUTE, stageNumber, previewSeason, schoolMatch } from '../season.js'
import * as audio from '../sound.js'

export function simulateVictory(session) {
  const g = session.state
  g.turn = 0
  g.gun = 0
  g.phase = 'over'
  g.foe = 1
  g.boats.filter((b) => b.team !== g.boats[0].team).forEach((b) => (b.hp = 0))
  session.flight = null
}

export function consolePanel(app, show, resume) {
  const { ids: { panel, notice }, reset, goHome, campaign } = app
  panel.className = 'lab'
  panel.innerHTML =
    '<h2 id="panelTitle">' + t('home.developer') + '</h2><p>' + t('dev.pick') + '</p><div class="levels">' +
    ROUTE.map(
      ({ pilot }, i) =>
        '<button data-test-stage="' +
        i +
        '">' +
        portrait(pilot) +
        '<span><b>' +
        String(stageNumber(i)).padStart(2, '0') +
        '　' +
        CLASS[pilot].name +
        '</b><small>' +
        mapFor(schoolMatch(previewSeason(i), i)).name +
        '</small></span></button>',
    ).join('') +
    `</div><div class="labActions">
      <button class="paper" id="devBack">${t('dev.home')}</button>
      ${practice.shots.map(({ id: demo }) =>
        `<button class="paper" data-demo="${demo}">${t('dev.' + demo)}</button>`).join('')}
      <button class="primary" id="devEnd">${t('dev.photo')}</button>
    </div>`
  panel.querySelectorAll('[data-test-stage]').forEach(
    (btn, i) =>
      (btn.onclick = () => {
        app.run = { ...previewSeason(i), hull: campaign.hull, ammo: campaign.ammo }
        audio.play('key')
        show('club', 'developer')
      }),
  )
  panel.querySelector('#devEnd').onclick = () => show('ending', 'developer')
  panel.querySelector('#devBack').onclick = goHome
  panel.querySelectorAll('[data-demo]').forEach(
    (btn) =>
      (btn.onclick = () => {
        // Recorded inputs use the same flight solver as live play.
        const shot = practice.shots.find((row) => row.id === btn.dataset.demo)
        reset({ kind: 'shot', shot })
        resume()
        app.session.apply(propose(app.g, 'aim', { angle: shot.angle * RAD - active(app.g).angle }))
        notice.classList.remove('show')
        app.session.shoot(shot.power)
      }),
  )
  panel.scrollTop = 0
}
