import { localizePage, t } from './i18n.js'
import { AP } from './core/state.js'
import { startMatch } from './matches.js'
import { BattleSession } from './runtime/battle-session.js'
import { startLoop } from './runtime/game-loop.js'
import { ROUTE, cupUnlocked, graduate, readSeason, saveSeason } from './season.js'
import { Board } from './scene.js'
import { icon } from './icons.js'
import { opening } from './menus.js'
import { localOpening } from './local-match-ui.js'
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
  const app = {
    ids, board, campaign, run: campaign, traits: traitBook(ids.traits),
    reduce: board.reduced, closeups: board.followShots,
    testing: false, menu: '', room: null, cpuRate: 1, dirty: true,
    get g() { return this.session?.state },
    reset, goHome, complete, setCloseups,
  }

  function setCloseups(enabled) {
    app.closeups = board.followShots = enabled
    app.session.setCloseups(enabled)
  }

  function reset(request = app.request, duel = null) {
    const home = request.kind === 'home'
    app.traits.close()
    app.input.reset()
    const g = startMatch(request, app.run)
    app.request = request
    app.session = new BattleSession(g, {
      duel, reduced: app.reduce, closeups: app.closeups, events: { ...app.view.events, handoff },
    })
    if (home) {
      app.cpuRate = 1
      const locked = !cupUnlocked(campaign)
      ids.worldCup.disabled = locked
      ids.worldCup.title = locked ? t('international.locked') : t('international.title')
      ids.worldCup.querySelector('small').innerHTML = locked
        ? icon('lock') + campaign.cleared + '/' + ROUTE.length
        : t('local.preset.3v3')
    }
    app.view.reset(g, home)
    app.nav.resume()
    app.view.refresh()
    document.body.classList.toggle('titleScreen', home)
    ids.home.hidden = !home
    app.menu = home ? 'home' : 'intro'
    ids.game.inert = true
    if (request.kind === 'practice') {
      app.menu = ''
      ids.game.inert = false
      app.view.announce(t(g.ground?.arena ? 'arena.brief' : 'play.teams'), 4, true)
    } else if (!home && request.kind !== 'shot') {
      ids.intro.innerHTML = g.local ? localOpening(g) : opening(g)
      ids.intro.hidden = false
      audio.unlock()
      audio.play('opening')
      app.introEnd = performance.now() / 1000 + (g.local ? 2 : 1.46)
    }
  }

  function goHome() {
    app.room?.close()
    app.room = null
    app.testing = false
    app.run = campaign
    reset({ kind: 'home' })
  }

  function handoff(flight) {
    if (__DEV__ && app.request.kind === 'shot' && flight.relay) {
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
  startLoop(app)
}

try {
  boot(new Board(ids.sea))
} catch (error) {
  ids.panel.innerHTML = '<h2>' + t('error.scene') + '</h2><p>' + t('error.webgl') + '</p>'
  ids.overlay.hidden = false
  console.error(error)
}
