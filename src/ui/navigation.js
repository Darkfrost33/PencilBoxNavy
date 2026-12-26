import { seatNames as sides, active } from '../game.js'
import { seatLabel } from '../formations.js'
import { t } from '../i18n.js'
import { portrait, HERO } from '../roster.js'
import { icon } from '../icons.js'
import { mapFor } from '../grounds.js'
import { ROUTE, stageNumber, rookie } from '../season.js'
import { clubhouse } from '../club.js'
import { notebook } from '../notebook.js'
import { consolePanel, simulateVictory } from './developer.js'
import { renderResults } from './results.js'
import * as audio from '../sound.js'

export function bindNavigation(app) {
  const { ids, board, traits, view, reset, goHome, reduce } = app
  const { panel, overlay } = ids
  const { announce, skillPop } = view
  let dialogBack = ''

  // Battles are only replaced after the user starts a match in the selection screen.
  function resume() {
    const { g, menu } = app
    if (menu === 'intro') {
      for (const b of g.boats) {
        if (b.perk.skill === 'vip') skillPop(b.side, t('play.vip', { count: b.shield }), 'shield')
        else if (b.boss?.id === 'stay') skillPop(b.side, t('play.stay', { count: b.shield }), 'shield')
      }
    }
    if (menu === 'intro' && g.boats[1].boss)
      announce(g.boats[1].boss.name + ' · ' + g.boats[1].boss.desc, 3.6)
    else if (menu === 'intro' && g.boats.length > 2) announce(t('play.survive'), 2.75)
    else if (menu === 'intro' && !g.ground)
      announce(
        g.map ? mapFor(g).name + ' · ' + mapFor(g).hint : t('play.tip'),
        2.75,
      )
    app.menu = ''
    dialogBack = ''
    ids.intro.hidden = true
    ids.home.inert = false
    ids.game.inert = false
    overlay.hidden = true
    panel.innerHTML = ''
    app.previousMs = performance.now()
    app.dirty = true
    document.activeElement?.blur()
  }

  const showEnding = () => show('ending', 'club')
  function back() {
    const { menu, testing } = app
    const stage = app.g.stage ?? null
    const previous = panel.querySelector('#previousStep, .clubBack')
    if (previous) return previous.click()
    if (menu === 'over') {
      if (stage !== null) return show('club', testing ? 'developer' : 'home')
      if (!import.meta.release && testing) return openConsole()
      return goHome()
    }
    return closeMenu()
  }
  function closeMenu() {
    const { menu, testing } = app
    if (menu === 'developer') return goHome()
    if (!import.meta.release && dialogBack === 'developer') return openConsole()
    if (dialogBack === 'club') return show(dialogBack, testing ? 'developer' : 'home')
    if (dialogBack === 'home') goHome()
    else if (dialogBack) show(dialogBack)
    else resume()
  }

  function show(kind, origin = '') {
    const { g, run, testing, session } = app
    const stage = g.stage ?? null
    traits.close()
    app.input.cancel()
    app.menu = kind
    ids.home.inert = true
    panel.className = kind === 'club' ? 'club' : kind === 'over' ? 'finish' : ''
    dialogBack = origin
    ids.game.inert = true
    overlay.hidden = false
    panel.innerHTML = ''
    if (kind === 'club') {
      clubhouse(
        panel,
        board,
        run,
        (index) => {
          reset({ kind: 'campaign', stage: index })
        },
        !import.meta.release && testing ? openConsole : goHome,
        testing,
        showEnding,
      )
      return
    }
    if (!import.meta.release && kind === 'developer') {
      consolePanel(app, show, resume)
      return
    }
    if (kind === 'ending') {
      panel.className = 'graduation'
      panel.innerHTML = `<h2 id="panelTitle">${t('result.graduate')}</h2>
        <div class="print"></div><footer>${t('home.ribbon')} <strong>${ROUTE.length} / ${ROUTE.length}</strong></footer>
        <div class="albumActions">
          <button class="primary" id="albumBack">${!import.meta.release && origin === 'developer' ? t('dev.back') : t('result.club')}</button>
        </div>`
      panel.querySelector('.print').append(ids.graduation.content.cloneNode(true))
      panel.querySelector('#albumBack').onclick = back
      audio.play('ending')
      panel.scrollTop = 0
      return
    }
    const titles = {
      help: t('book.title'),
      pause: t('menu.pause'), over: t('menu.winner', { side: sides[active(g).teamSlot] }),
    }
    panel.innerHTML = '<h2 id="panelTitle">' + titles[kind] + '</h2>'
    function action(label, fn, primary = false) {
      const btn = document.createElement('button')
      btn.className = primary ? 'primary' : 'action paper'
      btn.textContent = label
      btn.onclick = () => {
        audio.play('key')
        fn()
      }
      panel.append(btn)
    }
    if (kind === 'help') {
      notebook(panel, back)
    }
    if (kind === 'pause') {
      panel.insertAdjacentHTML(
        'beforeend',
        '<p class="summary">' + [
          t('hud.round', { round: g.round }),
          stage !== null ? t('club.stage', { number: stageNumber(stage) }) : t('coach.practice'),
          t('hud.aim', { side: seatLabel(active(g)) }),
        ].join(' · ') + '</p>',
      )
      action(t('menu.resume'), resume, true)

      action(t('home.rules'), () => show('help', 'pause'))
      if (!reduce) {
        action(t('menu.closeups', { state: app.closeups ? t('menu.on') : t('menu.off') }), () => {
          app.setCloseups(!app.closeups)
          show('pause')
        })
      }
      action(t('menu.music', { state: audio.musicEnabled ? t('menu.on') : t('menu.off') }), () => {
        audio.toggleMusic()
        show('pause')
      })
      if (window.chrome?.webview) action(t('menu.fullscreen'), () => window.chrome.webview.postMessage('fullscreen'))
      action(t('menu.restart'), reset)
      if (!import.meta.release && testing) {
        if (stage !== null)
          action(t('dev.win'), () => {
            simulateVictory(session)
            app.complete(t('dev.mock'))
          })
        action(t('home.developer'), openConsole)
      }
      action(t('menu.home'), goHome)
    }
    if (kind === 'over') {
      renderResults(app, action, { show, showEnding, openConsole })
    } else {
      const close = document.createElement('button')
      close.id = 'close'
      close.className = 'square'
      close.innerHTML = icon('cross')
      close.ariaLabel = t('menu.close')
      panel.append(close)
      close.onclick = back
    }
    panel.scrollTop = 0
    panel.querySelector('.primary')?.focus({ preventScroll: true })
  }

  function openConsole() {
    app.testing = true
    app.run = rookie()
    show('developer', 'home')
  }
  if (!import.meta.release) ids.developer.onclick = openConsole
  ids.homeLogo.querySelector('.callout').insertAdjacentHTML('afterbegin', portrait(HERO))
  ids.intro.onclick = resume
  ids.arcade.onclick = () => show('club', 'home')
  ids.rules.onclick = () => show('help', 'home')

  ids.help.onclick = () => show('help')
  ids.pause.onclick = () => show('pause')
  ids.homeSound.onclick = ids.sound.onclick = () => {
    audio.unlock()
    audio.toggle()
    ids.homeSound.innerHTML = ids.sound.innerHTML = icon(audio.enabled ? 'sound' : 'mute')
    ids.homeSound.ariaLabel = ids.sound.ariaLabel = audio.enabled ? t('home.mute') : t('home.unmute')
  }
  overlay.onclick = (e) => {
    if (e.target === overlay && app.menu !== 'over') back()
  }
  return { show, back, resume, openConsole }
}
