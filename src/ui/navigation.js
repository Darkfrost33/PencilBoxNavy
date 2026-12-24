import { seatNames as sides, active, AP } from '../game.js'
import { seatLabel } from '../formations.js'
import { localSetup } from '../local-setup.js'
import { saveRoom, matchSpec } from '../local-room.js'
import { localTurn } from '../local-match-ui.js'
import { t } from '../i18n.js'
import { icon } from '../icons.js'
import { lobby } from '../network.js'
import { mapFor } from '../grounds.js'
import { ROUTE, stageNumber, rookie, cupUnlocked } from '../season.js'
import { clubhouse, championAlbum } from '../club.js'
import { lastRoster, saveRoster, copyRoster, roster } from '../loadouts.js'
import { notebook } from '../notebook.js'
import { choose } from '../menus.js'
import { consolePanel, simulateVictory } from './developer.js'
import { renderResults } from './results.js'
import * as audio from '../sound.js'

export function bindNavigation(app) {
  const { ids, board, traits, campaign, view, reset, goHome, reduce } = app
  const { panel, overlay } = ids
  const { announce, skillPop } = view
  let dialogBack = ''

  // Battles are only replaced after the user starts a match in the selection screen.
  function resume() {
    const { g, menu, session: { duel } } = app
    if (menu === 'intro') {
      for (const b of g.boats) {
        if (b.perk.skill === 'vip') skillPop(b.side, t('play.vip', { count: b.shield }), 'shield')
        else if (b.boss?.id === 'stay') skillPop(b.side, t('play.stay', { count: b.shield }), 'shield')
      }
    }
    if (menu === 'intro' && duel)
      announce(t('play.network', { side: sides[duel.side], map: mapFor(g).name }), 2.8)
    else if (menu === 'intro' && g.naval) announce(t('world.brief'), 4)
    else if (menu === 'intro' && g.local) announce(localTurn(g), 2.75)
    else if (menu === 'intro' && g.boats[1].boss)
      announce(g.boats[1].boss.name + ' · ' + g.boats[1].boss.desc, 3.6)
    else if (menu === 'intro' && g.ground?.arena) announce(t('arena.brief'), 4)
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

  const chapter = (index) => !import.meta.schoolOnly && index >= ROUTE.length ? 'international' : 'club'
  const showEnding = (cup) => !import.meta.schoolOnly && cup ? show('champion', 'international') : show('ending', 'club')
  function back() {
    const { menu, testing } = app
    const stage = app.g.stage ?? null
    const { duel } = app.session
    // Reuse the visible step's cancel action, including the room exit confirmation.
    const previous =
      panel.querySelector('.atlases .clubBack') || panel.querySelector('#previousStep, .clubBack, #roomExit')
    if (previous) return previous.click()
    if (menu === 'over') {
      if (stage !== null) return show(chapter(stage), testing ? 'developer' : 'home')
      if (duel) return returnToLobby()
      if (!import.meta.release && testing) return openConsole()
      return goHome()
    }
    return closeMenu()
  }
  function returnToLobby() {
    goHome()
    show('online', 'home')
  }
  function closeMenu() {
    const { menu, testing } = app
    if (menu === 'developer') return goHome()
    if (!import.meta.release && dialogBack === 'developer') return openConsole()
    if (dialogBack === 'club' || dialogBack === 'international') return show(dialogBack, testing ? 'developer' : 'home')
    if (dialogBack === 'home') goHome()
    else if (dialogBack) show(dialogBack)
    else resume()
  }

  function online() {
    app.room = lobby(
      panel,
      board,
      (setup, match) => {
        app.testing = false
        reset({ kind: 'lineup', lineup: setup }, match)
      },
      (reason) => {
        const { g, session: { duel } } = app
        if (
          reason &&
          duel &&
          (g.phase === 'over' ||
            (duel.side &&
              duel.queue.some(
                (m) =>
                  m.type === 'state' &&
                  Array.isArray(m.boats) &&
                  m.boats.filter((b) => b?.hp > 0).length === 1,
              )))
        )
          return
        goHome()
        if (typeof reason === 'string') {
          show('online', 'home')
          const reasonText = document.createElement('p')
          reasonText.setAttribute('role', 'alert')
          reasonText.textContent = reason
          panel.querySelector('h2').after(reasonText)
        }
      },
    )
  }

  function show(kind, origin = '', mode = app.g.cpu) {
    if (import.meta.schoolOnly && (kind === 'international' || kind === 'champion')) return
    const { g, request, run, testing, session } = app
    const { duel, stats } = session
    const stage = g.stage ?? null
    traits.close()
    app.input.cancel()
    app.menu = kind
    ids.home.inert = true
    panel.className = kind === 'setup' ? 'assembly' : kind === 'club' ? 'club' : kind === 'over' ? 'finish' : ''
    dialogBack = origin
    ids.game.inert = true
    overlay.hidden = false
    panel.innerHTML = ''
    if (kind === 'local') {
      localSetup(panel, board, {
        replacing: origin === 'pause',
        current: g.local ? request.spec : null,
        cancel: closeMenu,
        start: (draft) => {
          const spec = matchSpec(draft)
          const stored = saveRoom(draft)
          app.testing = false
          reset({ kind: 'local', spec })
          if (!stored) announce(t('menu.session'), 2.4)
        },
      })
      return
    }
    if (kind === 'online') return online()
    if (kind === 'club' || kind === 'international') {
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
        kind === 'international',
      )
      return
    }
    if (!import.meta.release && kind === 'developer') {
      consolePanel(app, show, chapter, resume)
      return
    }
    if (kind === 'ending' || kind === 'champion') {
      if (!import.meta.schoolOnly && kind === 'champion') {
        panel.className = 'graduation champion'
        panel.innerHTML = championAlbum()
      } else {
        panel.className = 'graduation'
        const unlocked = !import.meta.schoolOnly && cupUnlocked(run)
        panel.innerHTML = `<h2 id="panelTitle">${t('result.graduate')}</h2>
          <div class="print"></div><footer>${t('home.ribbon')} <strong>${ROUTE.length} / ${ROUTE.length}</strong></footer>
          <div class="albumActions">
            <button class="${unlocked ? 'paper' : 'primary'}" id="albumBack">${!import.meta.release && origin === 'developer' ? t('dev.back') : t('result.club')}</button>
            ${!import.meta.schoolOnly && unlocked ? `<button class="primary" id="enterCup">${t('international.title')}　›</button>` : ''}
          </div>`
        panel.querySelector('.print').append(ids.graduation.content.cloneNode(true))
        if (!import.meta.schoolOnly && unlocked) panel.querySelector('#enterCup').onclick = () => show('international', testing ? 'developer' : 'home')
      }
      panel.querySelector('#albumBack').onclick = back
      audio.play('ending')
      panel.scrollTop = 0
      return
    }
    const titles = {
      setup: t('pick.pilot'), help: t('book.title'),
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
    if (kind === 'setup') {
      const saved = lastRoster(mode)
      const pending = saved ? copyRoster(saved) : roster(mode)
      choose(panel, board, pending, {
        saved,
        warn: origin !== 'home' && origin !== 'over' && !!(stats[0].shots || g.ap < AP),
        cancel: closeMenu,
        start: () => {
          const stored = saveRoster(pending)
          reset({ kind: 'lineup', lineup: pending })
          if (!stored) announce(t('menu.session'), 2.4)
        },
      })
      return
    }
    if (kind === 'pause') {
      panel.insertAdjacentHTML(
        'beforeend',
        '<p class="summary">' + [
          t('hud.round', { round: g.round }),
          stage !== null
            ? t(stage >= ROUTE.length ? 'international.stage' : 'club.stage', { number: stageNumber(stage) })
            : g.local ? mapFor(g).name
            : g.ground?.arena ? g.ground.name
            : !import.meta.release && request.kind === 'practice' ? t('dev.squads')
            : duel ? t('menu.online', { side: sides[duel.side] }) : g.cpu ? t('home.solo') : t('home.duo'),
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
      if (g.local && !g.naval) action(t('local.adjust'), () => show('local', 'pause'))
      if (!duel) action(t('menu.restart'), reset)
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
      renderResults(app, action, { show, showEnding, chapter, returnToLobby, openConsole })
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
  function refreshHome() {
    if (import.meta.schoolOnly) return
    const locked = !cupUnlocked(campaign)
    ids.worldCup.disabled = locked
    ids.worldCup.title = locked ? t('international.locked') : t('international.title')
    ids.worldCup.querySelector('small').innerHTML = locked
      ? icon('lock') + campaign.cleared + '/' + ROUTE.length
      : t('local.preset.3v3')
  }
  if (!import.meta.release) ids.developer.onclick = openConsole
  ids.homeLogo.append(document.querySelector('.logo').cloneNode(true))
  ids.intro.onclick = resume
  ids.arcade.onclick = () => show('club', 'home')
  if (!import.meta.schoolOnly) {
    ids.worldCup.onclick = () => {
      if (cupUnlocked(campaign)) show('international', 'home')
    }
  }
  ids.custom.onclick = () => show('local', 'home')
  ids.solo.onclick = () => show('setup', 'home', true)
  ids.duo.onclick = () => show('setup', 'home', false)
  ids.online.onclick = () => show('online', 'home')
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
  return { show, back, resume, openConsole, refreshHome }
}
