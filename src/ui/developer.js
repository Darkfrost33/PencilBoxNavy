import practice from '../../data/practice.json' with { type: 'json' }
import { active, propose, RAD } from '../game.js'
import { t } from '../i18n.js'
import { CLASS, portrait } from '../roster.js'
import { mapFor } from '../grounds.js'
import { ROUTE, STAGES, stageNumber, previewSeason, schoolMatch } from '../season.js'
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

export function consolePanel(app, show, chapter, resume) {
  const { ids: { panel, notice }, reset, goHome, campaign } = app
  panel.className = 'lab'
  panel.innerHTML =
    '<h2 id="panelTitle">' + t('home.developer') + '</h2><p>' + t('dev.pick') + '</p><div class="levels">' +
    STAGES.map(
      ({ pilot }, i) =>
        '<button data-test-stage="' +
        i +
        '">' +
        portrait(pilot) +
        '<span><b>' +
        (i >= ROUTE.length ? CLASS[pilot].country + ' ' : '') + String(stageNumber(i)).padStart(2, '0') +
        '　' +
        CLASS[pilot].name +
        '</b><small>' +
        mapFor(schoolMatch(previewSeason(i), i)).name +
        '</small></span></button>',
    ).join('') +
    `</div><div class="labActions">
      <button class="paper" id="devBack">${t('dev.home')}</button>
      <button class="paper" id="squadTrial">${t('dev.squads')}</button>
      <button class="paper" id="worldTrial">${t('dev.world')}</button>
      <button class="paper" id="worldSquadTrial">${t('dev.worldSquads')}</button>
      ${practice.shots.map(({ id: demo }) =>
        `<button class="paper" data-demo="${demo}">${t('dev.' + demo)}</button>`).join('')}
      <button class="primary" id="devEnd">${t('dev.photo')}</button>
    </div>`
  panel.querySelectorAll('[data-test-stage]').forEach(
    (btn, i) =>
      (btn.onclick = () => {
        app.run = { ...previewSeason(i), hull: campaign.hull, ammo: campaign.ammo }
        audio.play('key')
        show(chapter(i), 'developer')
      }),
  )
  panel.querySelector('#squadTrial').onclick = () => reset({ kind: 'practice', spec: practice.squads })
  panel.querySelector('#worldTrial').onclick = () => reset({ kind: 'practice', spec: practice.world })
  panel.querySelector('#worldSquadTrial').onclick = () => reset({ kind: 'practice', spec: practice.worldSquads })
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
