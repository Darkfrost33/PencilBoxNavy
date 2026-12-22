import { captain, CLASS } from './roster.js'
import { INTERNATIONAL } from './season.js'

// Follow the programme order, with one flag per participating country.
const countries = [captain.country, ...INTERNATIONAL.map(({ pilot }) => CLASS[pilot].country)]
// Use each flag's construction grid, keeping stars and discs round on a shared canvas.
const heights = { CN: 20, JP: 10, BR: 14, GR: 9, RU: 3, FI: 11, GB: 30, US: 13 }
export const delegationCodes = [...new Set(countries)].filter((code) => Object.hasOwn(heights, code))
const white = '#fffdf5'

function star(c, x, y, r, angle = -Math.PI / 2) {
  const p = new Path2D()
  for (let i = 0; i < 10; i++) {
    const a = angle + i * Math.PI / 5, d = i % 2 ? .382 * r : r
    p.lineTo(x + d * Math.cos(a), y + d * Math.sin(a))
  }
  c.fill(p)
}

function disc(c, radius, color) {
  const p = new Path2D()
  p.arc(0, 0, radius, 0, 2 * Math.PI)
  c.fillStyle = color
  c.fill(p)
  return p
}

export function drawFlag(c, code, x, y, w, h) {
  if (!Object.hasOwn(heights, code) || !(w > 0 && h > 0)) return
  const height = heights[code], width = w * height / h
  const rect = (color, left = 0, top = 0, dx = width, dy = height) => {
    c.fillStyle = color
    c.fillRect(left, top, dx, dy)
  }
  c.save()
  c.translate(x, y)
  c.scale(h / height, h / height)
  const bounds = new Path2D()
  bounds.rect(0, 0, width, height)
  c.clip(bounds)
  rect(white)
  if (code === 'CN') {
    rect('#e92522')
    c.fillStyle = '#ffdf2c'
    star(c, 5, 5, 3)
    for (const [u, v] of [[10, 2], [12, 4], [12, 7], [10, 9]])
      star(c, u, v, 1, Math.atan2(5 - v, 5 - u))
  } else if (code === 'JP') {
    c.translate(width / 2, 5)
    disc(c, 3, '#c50d3b')
  } else if (code === 'BR') {
    rect('#009b45')
    c.translate(width / 2, 7)
    const edge = width / 2 - 1.7
    c.fillStyle = '#ffdf19'
    c.fill(new Path2D(`M-${edge} 0L0 -5.3L${edge} 0L0 5.3Z`))
    c.clip(disc(c, 3.5, '#062c87'))
    c.fillStyle = white
    c.fill(new Path2D('M-4 -1.26A8.5 8.5 0 0 1 4 .98V1.71A8 8 0 0 0 -4 -.75Z'))
    for (const [u, v] of [[-2.6, -.4], [-2, 1.3], [-1, 1], [0, .5], [0, 1.6], [1.4, -1.6], [1.5, 2.2], [2.5, 1.4]])
      star(c, u, v, .21)
  } else if (code === 'GR') {
    const blue = '#0966ad'
    for (let i = 0; i < 9; i += 2) rect(blue, 0, i, width, 1)
    rect(blue, 0, 0, 5, 5)
    rect(white, 0, 2, 5, 1)
    rect(white, 2, 0, 1, 5)
  } else if (code === 'RU') {
    rect('#064aa0', 0, 1, width, 1)
    rect('#e32c32', 0, 2, width, 1)
  } else if (code === 'FI') {
    rect('#063b86', 0, 4, width, 3)
    rect('#063b86', 5, 0, 3, 11)
  } else if (code === 'GB') {
    const red = '#cf1438'
    rect('#082568')
    c.scale(width / 60, 1)
    c.fillStyle = white
    c.fill(new Path2D('M0 -3.35L60 26.65V33.35L0 3.35ZM0 26.65L60 -3.35V3.35L0 33.35Z'))
    c.fillStyle = red
    c.fill(new Path2D('M0 0L30 15V17.24L0 2.24ZM60 30L30 15V12.76L60 27.76ZM0 30H4.47L30 17.24V15ZM60 0H55.53L30 12.76V15Z'))
    rect(white, 0, 10, 60, 10)
    rect(white, 25, 0, 10, 30)
    rect(red, 0, 12, 60, 6)
    rect(red, 27, 0, 6, 30)
  } else if (code === 'US') {
    for (let i = 0; i < 13; i += 2) rect('#c1243d', 0, i, width, 1)
    rect('#243d79', 0, 0, width * .4, 7)
    c.fillStyle = white
    for (let row = 1; row <= 9; row++)
      for (let col = row % 2 ? 1 : 2; col < 12; col += 2)
        star(c, width * col / 30, row * .7, .31)
  }
  c.restore()
}
