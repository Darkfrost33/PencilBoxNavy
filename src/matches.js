import presets from '../data/matches.json' with { type: 'json' }
import { createLocalMatch, createMatchFromSpec, createMatchFromSeats } from './game.js'
import { schoolMatch } from './season.js'

// Only the setup UI and lobby need parallel choice arrays. Battle state always
// starts with complete seats, and restarting creates fresh state from the request.
export function startMatch(request, run) {
  switch (request.kind) {
    case 'home': {
      const g = createMatchFromSpec(presets.home)
      presets.home.seats.forEach(({ pose }, i) => Object.assign(g.boats[i], pose))
      return g
    }
    case 'campaign':
      return schoolMatch(run, request.stage, Math.random)
    case 'local':
      return createLocalMatch(request.spec)
    case 'lineup': {
      const { types, pilots, skins, ammo, cpu, map, arena } = request.lineup
      const seats = types.map((hull, i) => ({ hull, pilot: pilots[i], ammo: ammo[i] }))
      const g = createMatchFromSeats({ seats, map, cpu, arena })
      g.boats.forEach((boat, i) => { boat.skin = skins[i] ?? boat.skin })
      return g
    }
    case 'practice':
      return createMatchFromSpec(request.spec)
    case 'shot': {
      const [player, opponent] = presets.duel.seats
      const { hull, map } = request.shot
      return createMatchFromSpec({ cpu: false, map, seats: [player, { ...opponent, hull }] })
    }
    default:
      throw new Error('Unknown match type: ' + request.kind)
  }
}
