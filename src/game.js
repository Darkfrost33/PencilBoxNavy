// Public rules API for tools, modes and simulations. Core modules depend on
// each other directly and never load the browser runtime or a renderer.
import { seatNames } from './formations.js'
export { seatNames, seatColors } from './formations.js'
export { FLEET, RW, workingGuns } from './fleet.js'
export { active, AP, AP_UNIT, clamp, combat, distance, ended, FIRST_SUPPLY_ROUND, isCPU,
  isLocalPlayer, LIFT, mobility, RAD, rivals, target, winningTeam } from './core/state.js'
export * from './core/setup.js'
export * from './core/actions.js'
export * from './core/geometry.js'
export * from './core/turns.js'
export * from './core/combat.js'
export * from './core/aim.js'

// The current online lobby offers at most four seats. Simulation formats live in formations.json.
export const sides = seatNames.slice(0, 4)
