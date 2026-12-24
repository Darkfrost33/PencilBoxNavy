import { active, target } from '../game.js'
import { CLASS } from '../roster.js'
import { t } from '../i18n.js'
import { campaignWon, prizeAt, ROUTE, STAGES, INTERNATIONAL, stageNumber } from '../season.js'
import { defeat } from '../club.js'
import { localResults } from '../local-match-ui.js'

export function renderResults(app, action, { show, showEnding, chapter, returnToLobby, openConsole }) {
  const { g, run, testing, reset, goHome, result } = app
  const { panel } = app.ids
  const { stats, duel } = app.session
  const { reward, storedRun, summary } = result
  const stage = g.stage ?? null
  if (!import.meta.schoolOnly && g.naval) {
    const won = campaignWon(g)
    const finale = run.international === INTERNATIONAL.length && (reward || stage === STAGES.length - 1)
    panel.className = 'finish localFinish cupReport'
    panel.innerHTML = localResults(g, stats)
    if (won && finale) panel.querySelector('h2').textContent = t('international.won')
    if (reward) {
      const unlock = t('result.unlock', { trait: CLASS[STAGES[stage].pilot].trait })
      panel.insertAdjacentHTML('beforeend', '<div class="reward">' + unlock +
        (storedRun ? '' : ' · ' + t('result.temp')) + '</div>')
    }
    const backToCup = () => show('international', testing ? 'developer' : 'home')
    if (won) {
      if (finale) action(t('international.album'), () => showEnding(true), true)
      else action(t(reward ? 'result.next' : 'result.club'), backToCup, true)
      action(t('result.replay'), reset)
    } else {
      action(t('result.replay'), reset, true)
      action(t('result.gear'), backToCup)
    }
    action(t('menu.home'), goHome)
  } else if (g.local) {
    panel.className = 'finish localFinish'
    panel.innerHTML = localResults(g, stats)
    action(t('result.again'), reset, true)
    action(t('local.adjust'), () => show('local', 'over'))
    action(t('menu.home'), goHome)
  } else {
    const loser = target(g),
      winner = active(g),
      finale = run.cleared === ROUTE.length && (reward || stage === ROUTE.length - 1)
    if (stage !== null)
      panel.querySelector('h2').textContent = g.turn
        ? t('result.retry')
        : finale
          ? t('result.graduate')
          : t('result.cleared', { stage: stageNumber(stage) })
    const line = reward
      ? '<div class="reward">' +
        t('result.unlock', { trait: CLASS[STAGES[stage].pilot].trait }) +
        (!import.meta.schoolOnly && finale ? '<br>' + t('international.unlock') : '') +
        (!testing && prizeAt(run.cleared) ? '<br>' + t('result.prize', { item: prizeAt(run.cleared) }) : '') +
        (storedRun ? '' : ' · ' + t('result.temp')) +
        '</div>'
      : ''
    panel.insertAdjacentHTML(
      'beforeend',
      defeat(loser) +
        line +
        '<div class="summary">' +
        winner.perk.name +
        ' · ' +
        t('hud.round', { round: g.round }) + ' · ' +
        summary +
        '</div>',
    )
    if (stage !== null) {
      if (g.turn) action(t('result.replay'), reset, true)
      action(
        g.turn
          ? !testing && !run.cleared
            ? t('result.back')
            : t('result.gear')
          : finale
            ? t('result.photo')
            : reward
              ? t('result.next')
              : t('result.club'),
        () => (!g.turn && finale ? showEnding(false) : show(chapter(stage), testing ? 'developer' : 'home')),
        !g.turn,
      )
    } else if (duel) {
      action(t('result.room'), returnToLobby, true)
    } else if (!import.meta.release && testing) {
      action(t('dev.back'), openConsole, true)
    } else {
      action(t('result.again'), reset, true)
      action(t('result.pilot'), () => show('setup', 'over'))
    }
    action(t('menu.home'), goHome)
  }
}
