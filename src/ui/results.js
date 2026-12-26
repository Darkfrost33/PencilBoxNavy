import { active, target } from '../game.js'
import { CLASS } from '../roster.js'
import { t } from '../i18n.js'
import { prizeAt, ROUTE, stageNumber } from '../season.js'
import { defeat } from '../club.js'

export function renderResults(app, action, { show, showEnding, openConsole }) {
  const { g, run, testing, reset, goHome, result } = app
  const { panel } = app.ids
  const { reward, storedRun, summary } = result
  const stage = g.stage ?? null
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
      t('result.unlock', { trait: CLASS[ROUTE[stage].pilot].trait }) +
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
      () => (!g.turn && finale ? showEnding() : show('club', testing ? 'developer' : 'home')),
      !g.turn,
    )
  } else if (!import.meta.release && testing) {
    action(t('dev.back'), openConsole, true)
  }
  action(t('menu.home'), goHome)
}
