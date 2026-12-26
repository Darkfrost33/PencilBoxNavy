import { localizePage, t } from './i18n.js'
import { AP } from './core/state.js'
import { startMatch } from './matches.js'
import { BattleSession } from './runtime/battle-session.js'
import { startLoop } from './runtime/game-loop.js'
import { graduate, readSeason, saveSeason } from './season.js'
import { Board } from './scene.js'
import { icon } from './icons.js'
import { opening } from './menus.js'
import { traitBook } from './traits.js'
import { createBattleView } from './ui/battle-view.js'
import { bindInput } from './ui/input.js'
import { bindNavigation } from './ui/navigation.js'
import * as audio from './sound.js'

localizePage({ ap: AP })
const ids = Object.fromEntries([...document.querySelectorAll('[id]')].map((o) => [o.id, o]))
for (const o of document.querySelectorAll('[data-icon]')) o.innerHTML = icon(o.dataset.icon)
ids.sound.innerHTML = icon('sound')

// Browser composition root. Menus and input survive restarts, a session never does.
function boot(board) {
  const campaign = readSeason()
  let stopLoop
  const app = {
    ids, board, campaign, run: campaign, traits: traitBook(ids.traits),
    reduce: board.reduced, closeups: board.followShots,
    testing: false, menu: '', cpuRate: 1, dirty: true,
    get g() { return this.session?.state },
    reset, goHome, complete, setCloseups,
  }

  function setCloseups(enabled) {
    app.closeups = board.followShots = enabled
    app.session.setCloseups(enabled)
  }

  function leaveMatch() {
    stopLoop?.()
    stopLoop = null
    app.traits.close()
    app.input.reset()
    app.nav.closeOverlay()
    app.session = app.request = app.result = null
    ids.game.inert = true
  }

  function reset(request = app.request) {
    leaveMatch()
    const g = startMatch(request, app.run)
    app.request = request
    app.session = new BattleSession(g, {
      reduced: app.reduce, closeups: app.closeups, events: { ...app.view.events, handoff },
    })
    ids.game.hidden = false
    ids.home.hidden = true
    app.view.reset(g)
    app.view.refresh()
    app.menu = 'intro'
    stopLoop = startLoop(app)
    if (request.kind === 'campaign') {
      ids.intro.innerHTML = opening(g)
      ids.intro.hidden = false
      audio.unlock()
      audio.play('opening')
      app.introEnd = performance.now() / 1000 + 1.46
    }
  }

  function goHome() {
    leaveMatch()
    app.testing = false
    app.run = campaign
    app.cpuRate = 1
    app.menu = 'home'
    ids.game.hidden = true
    ids.home.hidden = false
  }

  function handoff(flight) {
    if (!import.meta.release && app.request.kind === 'shot' && flight.relay) {
      ids.burst.hidden = true
      app.nav.openConsole()
      return
    }
    app.view.handoff()
    if (app.g.phase === 'over') complete(app.view.summary)
  }

  function complete(summary) {
    const reward = app.g.stage != null && graduate(app.run, app.g)
    const storedRun = reward && !app.testing && saveSeason(app.run)
    app.result = { reward, storedRun, summary }
    app.nav.show('over')
  }

  app.view = createBattleView(app)
  app.input = bindInput(app)
  app.nav = bindNavigation(app)
  goHome()
}

try {
  boot(new Board(ids.sea))
} catch (error) {
  ids.panel.innerHTML = '<h2>' + t('error.scene') + '</h2><p>' + t('error.webgl') + '</p>'
  ids.overlay.hidden = false
  console.error(error)
}
