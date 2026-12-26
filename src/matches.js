import practice from '../data/practice.json' with { type: 'json' }
import { createMatchFromSpec } from './game.js'
import { schoolMatch } from './season.js'

// Restart from the original request so no mutable battle state carries over.
export function startMatch(request, run) {
  if (request.kind === 'campaign') return schoolMatch(run, request.stage, Math.random)
  if (!import.meta.release && request.kind === 'shot') {
    const [player, opponent] = practice.seats
    const { hull, map } = request.shot
    return createMatchFromSpec({ cpu: false, map, seats: [player, { ...opponent, hull }] })
  }
  throw new Error('Unknown match type: ' + request.kind)
}
