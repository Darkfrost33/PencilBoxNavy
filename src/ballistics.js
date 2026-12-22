// Cannon applies linear damping as (1 - damping)^dt. Its continuous form
// lets the CPU estimate range and wind drift without running a collision probe.
export const gravity = 15.8
export const damping = 0.105
const drag = -Math.log1p(-damping)

// Find the descending crossing of the target height. Integrating the same
// drag law on both axes gives a shared multiplier for gravity and crosswind.
export function descendingArc({ flat, up }, height) {
  let low = Math.log1p(Math.max(0, up) * drag / gravity) / drag
  let high = (2 * Math.max(0, up)) / gravity + 2
  for (let i = 0; i < 15; i++) {
    const time = (low + high) / 2
    const travel = -Math.expm1(-drag * time) / drag
    const drift = (time - travel) / drag
    if (up * travel - gravity * drift > height) low = time
    else high = time
  }
  const travel = -Math.expm1(-drag * high) / drag
  return { time: high, range: flat * travel, drift: (high - travel) / drag }
}
