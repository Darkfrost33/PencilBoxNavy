import { clamp } from '../core/state.js'
import { mapFor, seatBoat } from '../grounds.js'
import { moveSurvey } from '../recon.js'

// A move commits its destination once. The session visits the route in fixed
// samples even if the renderer is absent or presentation skips all motion.
export function startMovement(g, action, reduced) {
  const survey = moveSurvey(g, action)
  if (reduced || action.mode === 'ruler' || action.effort < 0.035) {
    survey?.()
    return null
  }
  const duration = action.mode === 'move'
    ? 0.76 + Math.min(0.58, action.effort * 0.128)
    : Math.min(0.63, 0.16 + action.effort * 0.14)
  return { ...action, age: 0, duration, survey }
}

function progress({ age, duration }) {
  const k = clamp((age / duration - 0.06) / 0.88, 0, 1)
  return k * k * (3 - 2 * k)
}

export function advanceMovement(move, dt) {
  move.age += dt
  const done = move.age >= move.duration
  move.survey?.(done ? 1 : progress(move))
  return done
}

// Interpolation is a pure view. Repeated draws cannot reveal any water.
export function displayState(g, move) {
  if (!move) return g
  const { side, from, pose } = move
  const u = progress(move)
  const display = { ...pose }
  for (const key of ['x', 'z', 'angle']) display[key] = from[key] + u * (pose[key] - from[key])
  if (move.orbit) {
    const { x, z, r, a, delta } = move.orbit
    display.x = x + r * Math.cos(a + delta * u)
    display.z = z + r * Math.sin(a + delta * u)
  }
  seatBoat(display, mapFor(g))
  return { ...g, boats: g.boats.map((b, i) => i === side ? display : b) }
}
