import { oceanPalette, rimWidth } from './arena-palette.js'
import { seatColors } from './formations.js'
import { t } from './i18n.js'

const navy = '#0d284a'
const canopy = {
  atlas: `<path fill="#198764" stroke-width=".8" d="M-5 0L-4-3-2-3-1-6 2-5 3-2 5-1 3 2 0 1-3 2Z"/>
    <path fill="#a7db58" stroke="none" d="M-4 0L-3-2-2-2-1-5 1-4 2-1 4-1 1 0Z"/>`,
  shoals: `<path fill="none" stroke="#7c4524" stroke-width="1.5" d="M1 2Q-1-1 1-5"/>
    <path fill="#44bd50" stroke-width=".8" d="M1-5Q-3-7-5-2Q-1-4 1-5Q4-5 5-2Q6-7 2-6Q2-9 5-9Q1-10 1-7Q-2-10-4-8Z"/>`,
  beacons: `<path fill="#efffff" stroke="none" d="M-5-1L-2-4 3-3 5 0 2-1 0 3-2 1Z"/>
    <path fill="#26877a" d="M-4 1L-1-7 2 1ZM1 1L3-4 5 1Z"/>`,
}

function seaBed({ blocks }, radius) {
  const [deep, channel, sun, shelf] = oceanPalette
  // Nested washes need no document-global paint IDs when charts appear side by side.
  let art = `<circle r="${radius}" fill="${deep}"/>`
  for (let i = 1; i < 20; i++) {
    const r = radius * (1 - i / 20), offset = (r - radius) * .16
    const [tint, layers] = i <= 8 ? [channel, 9 - i] : [sun, 21 - i]
    art += `<circle cx="${offset}" cy="${offset}" r="${r}" fill="${tint}" opacity="${1 / layers}"/>`
  }
  for (const [size, opacity] of [[18, .23], [10, .4], [5, .85]]) {
    art += `<g fill="${shelf}" opacity="${opacity}">`
    for (const { kind, x, z, w, d } of blocks) {
      const pad = size * (kind === 'island' ? 1 : .7)
      art += `<path transform="translate(${x} ${z}) scale(${(w + pad) / 10} ${(d + pad) / 10}) rotate(${x + z})"
        d="M-5-1Q-5-4-2-4L0-5 3-4Q6-2 5 1L4 2Q4 5 1 5L-2 4-4 4-5 1Z"/>`
    }
    art += '</g>'
  }
  return art
}

// Relief symbols sit on the corresponding block centres. Enlarge narrow details
// so they still read on the small Cup lineup card.
function landmark({ kind, w, d, h }, arena) {
  if (kind === 'beacon')
    return `<g transform="scale(${(w + 3) / 6} ${(h + 4) / 12})">
      <path fill="#ed442e" d="M-3 2L-2-5H-3V-8L0-10 3-8V-5H2L3 2Z"/>
      <path stroke="none" fill="#fff9e3" d="M-2.2-3H2.2L2.5-1H-2.5ZM-2.5 0H2.5V1.5H-2.5Z"/>
      <path fill="#ffe979" d="M-2.5-7.5H2.5V-5H-2.5Z"/>
    </g>`
  const ice = arena === 'beacons', warm = arena === 'shoals'
  if (kind === 'reef')
    return `<g transform="scale(${(w + 1) / 10} ${(d + 3) / 6})">
      <path fill="${warm ? '#ed6643' : '#637d98'}" d="M-5 1L-4-2-2-1 0-4 2-2 4-3 5 1 2 2-2 2Z"/>
      <path stroke="none" fill="${warm ? '#ffcf82' : '#ecffff'}" d="M-2-1L0-3 2-1 4-2 3 0 0-1-2 1Z"/>
    </g>`
  return `<g transform="scale(${(w + 2) / 10} ${(d + 2) / 10})">
    <path fill="${ice ? '#667a96' : '#ffdb86'}" d="M-5 1L-4-3-1-4 2-3 5-1 4 3 1 4-1 3-3 4-5 2Z"/>
    ${canopy[arena] ?? canopy.atlas}
  </g>`
}

function whirlpool({ w }) {
  return `<g transform="scale(${(w + 3) / 10})">
    <circle r="5" fill="#0768ac"/>
    ${[0, 120, 240].map((a) => `<g transform="rotate(${a})">
      <path fill="#7af2ec" d="M-6-1Q-3-7 2-4C5-2 3 1 1 2Q4-2 0-2Z"/>
      <path fill="#fffde9" d="M-6-1Q-2-8 2-4L1-4Q3-3 3-1Q1-3-2-2L-1-3Z"/>
    </g>`).join('')}
    <circle r="1.9" fill="#082e56"/>
  </g>`
}

function fleetMarker({ x, z, angle, teamSlot }, i) {
  const hull = 'M-6-4H1L7 0 1 4H-6Z'
  return `<g transform="translate(${x} ${z}) rotate(${-angle * 180 / Math.PI})">
    <path d="${hull}" stroke="${navy}" stroke-width="3"/>
    <path class="fleet${String.fromCharCode(65 + i)}" d="${hull}" fill="${seatColors[teamSlot]}" stroke="white" stroke-width="1.5"/>
    <path d="M-5-3H1L5 0H-5Z" fill="#fff" opacity=".22"/>
  </g>`
}

export function arenaChart(ground, boats, radius, grid) {
  const { arena, name, blocks, props = [] } = ground
  const edge = radius + rimWidth
  // Static Cup previews have no live contacts. Never draw an opposing deployment.
  const markers = boats.filter((b) => !b.ship || b.teamSlot === 0)
  return `<svg class="miniMap roundSea" role="img" aria-label="${t('map.preview', { name })}"
    viewBox="${-edge} ${-edge} ${2 * edge} ${2 * edge}" stroke-linejoin="round">
    <circle r="${edge}" fill="#291d1a"/>
    <circle r="${edge - .55}" fill="#553022" stroke="#866951" stroke-width=".45"/>
    <g fill="none" stroke-width=".33" opacity=".5">
      <ellipse rx="${radius + 3}" ry="${radius + 2.3}" transform="rotate(25)" stroke="#281616"/>
      <ellipse cx=".3" rx="${radius + 2.5}" ry="${radius + 1.6}" stroke="#925a39"/>
      <ellipse cy="-.4" rx="${radius + 1.2}" ry="${radius + 1.9}" stroke="#321918"/>
    </g>
    ${seaBed(ground, radius)}
    <path d="${grid.map(([x, z, u, v]) => `M${x} ${z}L${u} ${v}`).join('')}" fill="none" stroke="#bceaff" stroke-width=".55" opacity=".36"/>
    <circle r="${radius + .34}" fill="none" stroke="#ffdb99" stroke-width=".68"/>
    ${blocks.map((b) => `<g class="${b.kind}" transform="translate(${b.x} ${b.z})" stroke="${navy}" stroke-width="1.2">${landmark(b, arena)}</g>`).join('')}
    ${props.map((o) => `<g class="whirlpool" transform="translate(${o.x} ${o.z})">${whirlpool(o)}</g>`).join('')}
    ${markers.map(fleetMarker).join('')}
  </svg>`
}
