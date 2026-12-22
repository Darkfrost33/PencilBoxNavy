import * as T from 'three'
import { paint, random } from './art.js'
import { NAVAL_CELL as step } from './grounds.js'

const tau = Math.PI * 2
const ink = '#24576b', cream = '#fff3c6', coral = '#c65939'

function stroke(c, color, width, path) {
  c.strokeStyle = color
  c.lineWidth = width
  c.stroke(new Path2D(path))
}
function fill(c, color, path) {
  c.fillStyle = color
  c.fill(new Path2D(path))
}
function disc(c, x, y, r, color) {
  c.fillStyle = color
  c.beginPath()
  c.arc(x, y, r, 0, tau)
  c.fill()
}
function ring(c, r, color, width) {
  c.strokeStyle = color
  c.lineWidth = width
  c.beginPath()
  c.arc(0, 0, r, 0, tau)
  c.stroke()
}

// Print a hand-inked compass card in the south-west quadrant, away from
// the opening lines of fire. The long rhumb lines sit under the islands.
function rose(c) {
  c.save()
  c.translate(-56, 25)
  c.globalAlpha = 0.63
  for (let i = 0; i < 16; i++) {
    stroke(c, '#23576c5a', 0.075, 'M0 -8V-145')
    c.rotate(tau / 16)
  }
  disc(c, 0, 0, 7.2, '#fff4bf9c')
  ring(c, 7.2, ink, 0.16)
  ring(c, 6.84, ink, 0.05)
  ring(c, 5.95, ink, 0.11)
  ring(c, 4, ink, 0.08)
  for (let i = 0; i < 72; i++) {
    stroke(c, ink, 0.1, i % 3 ? 'M0 -6.8V-6.46' : 'M0 -6.8V-6.12')
    c.rotate(tau / 72)
  }
  for (const [n, length, width, shade] of [[8, 4.6, 0.61, ink], [4, 6.2, 0.89, ink], [4, 8.7, 1.1, coral]]) {
    c.save()
    c.rotate(length > 8 ? 0 : Math.PI / n)
    for (let i = 0; i < n; i++) {
      const point = 'M0 0L-' + width + ' -1L0 -' + length
      fill(c, shade, point + 'Z')
      fill(c, cream, 'M0 0L' + width + ' -1L0 -' + length + 'Z')
      stroke(c, ink, 0.1, point + 'L' + width + ' -1Z')
      c.rotate(tau / n)
    }
    c.restore()
  }
  disc(c, 0, 0, 1, ink)
  disc(c, 0, 0, 0.75, '#fcca51')
  disc(c, 0, 0, 0.25, coral)
  c.font = 'bold 1.9px Georgia'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillStyle = ink
  for (const [letter, x, y] of [['N', 0, -10], ['S', 0, 10], ['W', -10, 0], ['E', 10, 0]]) {
    c.fillText(letter, x, y)
  }
  c.restore()
}

// The tournament seal is a single-colour print. A globe, laurels, three
// stars and a paper boat distinguish it from the actual launchers.
function seal(c) {
  c.save()
  c.translate(56, -25)
  c.rotate(0.12)
  c.globalAlpha = 0.46
  ring(c, 6.1, ink, 0.24)
  for (const x of [1.8, 4.2]) {
    c.beginPath()
    c.ellipse(0, 0, x, 6, 0, 0, tau)
    c.lineWidth = 0.12
    c.stroke()
  }
  stroke(c, ink, 0.14, 'M-6 0H6 M-5 -3Q0 -2 5 -3 M-5 3Q0 2 5 3')
  for (const s of [-1, 1]) {
    c.save()
    c.scale(s, 1)
    stroke(c, ink, 0.27, 'M0 8 Q10 6 7 -3')
    for (let i = 0; i < 8; i++) {
      c.save()
      c.rotate(-i * 0.195)
      c.translate(3, 7.53)
      fill(c, ink, 'M0 0Q1 -1 2.6 -.6Q1 .5 0 0M-.2 -.4Q-.2 -1.7 1.2 -2.4Q1 -1 -.2 -.4')
      c.restore()
    }
    c.restore()
  }
  for (const x of [-3.25, 0, 3.25]) {
    c.save()
    c.translate(x, x ? -7.3 : -8.3)
    if (x) c.scale(0.65, 0.65)
    fill(c, ink, 'M0 -1.45L.45 -.45L1.45 -.4L.6 .31L.9 1.36L0 .72L-.9 1.36L-.6 .31L-1.45 -.4L-.45 -.45Z')
    c.restore()
  }
  const boat = 'M-5.6 .3L-2.7 3.7H2.7L5.6 .3L2 1.35L0 -2.7L-2 1.35Z'
  fill(c, ink, boat)
  stroke(c, cream, 0.22, boat + 'M-2 1.35L0 2L2 1.35M0 2V-2.7')
  c.restore()
}

function island(c, rand, x, y, width, depth, angle) {
  c.save()
  c.translate(x, y)
  c.rotate(angle)
  const phase = rand() * tau
  const shore = new Path2D()
  const n = Math.ceil(12 + 5 * width)
  for (let i = 0; i < n; i++) {
    const a = tau * i / n
    const r = 0.94 + 0.16 * Math.sin(a * 3 + phase) + 0.09 * Math.cos(a * 7) + 0.13 * rand()
    shore.lineTo(width * r * Math.cos(a), depth * r * Math.sin(a))
  }
  shore.closePath()
  // Shallow shelves, surf, a sand-coloured shoreline and nested elevation
  // tints. No cast shadows or bevels on the printed landforms.
  for (const [line, color] of [[6, '#cceeb44a'], [4.2, '#e5ffd44c'], [2.2, '#fffdd465'], [0.8, cream], [0.22, '#44796e']]) {
    c.strokeStyle = color
    c.lineWidth = Math.min(line, width * line * 0.28)
    c.stroke(shore)
  }
  for (const color of ['#f4d993', '#ced789', '#99bf86', '#73a388']) {
    c.fillStyle = color
    c.fill(shore)
    c.strokeStyle = '#425e5a8a'
    c.lineWidth = 0.105
    c.stroke(shore)
    c.scale(0.78, 0.8)
    c.translate(-0.1 * width, -0.06 * depth)
  }
  if (width > 4) {
    for (let i = -2; i <= 2; i++) {
      c.save()
      c.translate(i * width * 0.3, rand() * 1.3)
      c.scale(1.7, 1.7)
      fill(c, '#486e62', 'M-1 1L0 -1.5L1 1L0 .4Z')
      fill(c, '#fff9cb', 'M0 -1.5L1 1L0 .4Z')
      c.restore()
    }
  }
  c.restore()
}

function ocean(c, rand, scale) {
  const sea = c.createLinearGradient(-72, -6, 72, 6)
  for (const [n, color] of [
    [0, '#287da5'], [0.21, '#4daacb'], [0.46, '#82d1d1'],
    [0.68, '#77c9c2'], [0.87, '#4eb7b7'], [1, '#237e98'],
  ]) sea.addColorStop(n, color)
  c.fillStyle = sea
  c.fillRect(-73, -48, 146, 96)
  // Uneven watercolour washes and printed depth contours near the coasts.
  for (let i = 0; i < 160; i++) {
    const x = rand() * 150 - 75, y = rand() * 100 - 50, r = 4 + rand() * 17
    const cloud = c.createRadialGradient(x, y, 0, x, y, r)
    cloud.addColorStop(0, i % 2 ? '#fffaca30' : '#156ca022')
    cloud.addColorStop(1, i % 2 ? '#fffaca00' : '#156ca000')
    c.fillStyle = cloud
    c.fillRect(x - r, y - r, r * 2, r * 2)
  }
  for (const s of [-1, 1]) {
    c.save()
    c.scale(s, s)
    for (let i = 0; i < 10; i++) {
      c.beginPath()
      for (let z = -48; z <= 48; z += 0.4) {
        c.lineTo(49 + i * 3.5 + 5 * Math.sin(z * 0.14 + i / 4) + 2.3 * Math.sin(z * 0.54), z)
      }
      c.strokeStyle = '#30648942'
      c.lineWidth = 0.08
      c.stroke()
      c.lineTo(76, 48)
      c.lineTo(76, -48)
      c.fillStyle = '#115e9014'
      c.fill()
    }
    c.restore()
  }
  for (let i = 0; i < 250; i++) {
    c.save()
    c.translate(rand() * 144 - 72, rand() * 94 - 47)
    c.scale(0.55 + rand() * 0.6, 0.62)
    stroke(c, i % 4 ? '#fffde988' : '#285d7566', 0.115, 'M-1.3 0q.42 .57 .86 0q.42 .57 .86 0q.42 .57 .86 0')
    if (i % 3 === 0) stroke(c, '#fffde988', 0.11, 'M-.85 .64q.42 .57 .86 0q.42 .57 .86 0')
    c.restore()
  }
  rose(c)
  seal(c)
  // Only the outer coast is printed. Land in the play area is modelled.
  for (const s of [1, -1]) {
    c.save()
    c.scale(s, s)
    island(c, rand, -71, -44, 18, 8, 0.31)
    island(c, rand, -55, -39, 3.6, 1.6, 0.7)
    island(c, rand, -52, -36, 1.4, 1, 0.4)
    island(c, rand, 73, -36, 4, 11, 0.12)
    c.restore()
  }
  chartGrid(c, scale)
}

// The board and the targeting readout use the same 5 cm physics unit.
// Use real orthogonal grid lines, not a decorative curved graticule.
const metres = (x) => (x / 20).toFixed(1)
export function rangeNumbers(c, scale) {
  c.save()
  const east = Math.floor(14.5 * scale / step) * step
  const south = Math.floor(9.55 * scale / step) * step
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font = '900 1.28px Arial'
  c.lineWidth = 0.23
  for (let x = step - east; x < east; x += step) {
    if (!x) continue
    const text = metres(x)
    for (const [u, v] of [[x, 1.3], ...(Math.abs(x) <= south ? [[2, x]] : [])]) {
      c.strokeText(text, u, v)
      c.fillText(text, u, v)
    }
  }
  c.restore()
}

function chartGrid(c, scale) {
  c.save()
  c.scale(5 / scale, 5 / scale)
  const east = Math.floor(14.5 * scale / step) * step
  const south = Math.floor(9.55 * scale / step) * step
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  for (let axis = 0; axis < 2; axis++) {
    const limit = axis ? south : east
    for (let x = -limit; x <= limit; x += step) {
      const path = 'M' + x + ' ' + (-15 * scale) + 'V' + (15 * scale)
      stroke(c, '#1045688c', x ? 0.2 : 0.34, path)
      stroke(c, x ? '#e4fff1a8' : '#fff4bfdf', x ? 0.085 : 0.15, path)
    }
    c.rotate(tau / 4)
  }
  c.rotate(-tau / 2)
  for (let x = -east; x <= east; x += step) {
    for (let z = -south; z <= south; z += step) {
      c.save()
      c.translate(x, z)
      stroke(c, '#15466598', 0.24, 'M-.59 0H.59M0-.59V.59')
      disc(c, 0, 0, 0.16, cream)
      c.restore()
    }
  }
  c.strokeStyle = '#e6fcdcca'
  c.fillStyle = '#174564'
  rangeNumbers(c, scale)
  disc(c, 0, 0, 0.58, ink)
  disc(c, 0, 0, 0.39, cream)
  disc(c, 0, 0, 0.23, coral)
  // An actual ten-unit scale bar stays useful when the outer rulers are
  // outside the camera's crop.
  c.translate(0, 24.5)
  c.fillStyle = '#144365'
  c.fillRect(-5, -0.38, step, 0.76)
  c.fillStyle = cream
  for (let i = 0; i < step; i += 2) c.fillRect(-5 + i + 0.08, -0.29, 0.90, 0.58)
  c.fillStyle = '#133955'
  c.font = '900 1.5px Arial'
  c.fillText(metres(step) + ' m', 0, -1.5)
  c.restore()
}

// Logical chart units match the five-desk atlas. The engraved inside edge
// matches the legal bounds at every scale, with the binding outside play.
export function atlasSheet(scale = 5) {
  return paint(3072, 2048, (c, w, h) => {
    const rand = random(401)
    c.translate(w / 2, h / 2)
    c.scale(20, 20)
    c.lineJoin = c.lineCap = 'round'
    c.fillStyle = '#f4dfa9'
    c.fillRect(-77, -52, 154, 104)
    c.save()
    c.beginPath()
    c.rect(-72.5, -47.75, 145, 95.5)
    c.clip()
    ocean(c, rand, scale)
    c.restore()
    for (const [inset, width, color] of [[0, 0.34, ink], [0.4, 0.07, ink], [2.51, 0.1, ink], [2.9, 0.26, ink]]) {
      c.strokeStyle = color
      c.lineWidth = width
      c.strokeRect(-72.5 - inset, -47.75 - inset, 145 + inset * 2, 95.5 + inset * 2)
    }
    c.font = '900 1.42px Arial'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    for (let side = 0; side < 4; side++) {
      const z = side % 2 ? -72.5 : -47.75
      const limit = Math.floor((side % 2 ? 9.55 : 14.5) * scale)
      for (let i = -limit; i <= limit; i++) {
        const u = i * 5 / scale
        c.fillStyle = i % step ? ink : coral
        c.fillRect(u - 0.05, z - 0.42, 0.1, i % 5 ? -0.4 : -0.69)
        if (i % step) continue
        c.save()
        c.translate(u, z - 1.8)
        if (side > 1) c.rotate(Math.PI)
        c.fillStyle = i ? '#17394c' : coral
        c.fillText(metres(side > 1 ? -i : i) + ' m', 0, 0)
        c.restore()
      }
      c.rotate(tau / 4)
    }
    // Stains around the binding and brass drafting tacks on the four corners.
    for (const x of [-74, 74]) {
      for (const y of [-49.2, 49.2]) {
        const stain = c.createRadialGradient(x, y, 0, x, y, 8)
        stain.addColorStop(0, '#87421069')
        stain.addColorStop(1, '#87421000')
        c.fillStyle = stain
        c.fillRect(x - 8, y - 8, 16, 16)
        disc(c, x + 0.15, y + 0.21, 1.1, '#74452895')
        disc(c, x, y, 1.06, '#674129')
        disc(c, x, y, 0.87, '#f5b758')
        disc(c, x, y + 0.12, 0.62, '#ac5f2a')
        disc(c, x - 0.2, y - 0.33, 0.39, '#fff5a7')
      }
    }
    // Soft folds and a scattering of paper fibres.
    for (let axis = 0; axis < 2; axis++) {
      for (let x = -38.4; x <= 38.4; x += 38.4) {
        const crease = c.createLinearGradient(x - 0.75, 0, x + 0.75, 0)
        for (const [n, color] of [[0,'#0d373e00'],[0.47,'#0d373e26'],[0.53,'#fff7da50'],[1,'#fff7da00']]) {
          crease.addColorStop(n, color)
        }
        c.fillStyle = crease
        c.fillRect(x - 0.75, -77, 1.5, 154)
      }
      c.rotate(tau / 4)
    }
    for (let i = 0; i < 31000; i++) {
      c.fillStyle = i % 2 ? '#1443521d' : '#fffbe54d'
      c.fillRect((rand() - 0.5) * 154, (rand() - 0.5) * 103, 0.05 + rand() * 0.19, 0.06)
    }
  })
}

// Enamel inset on a rotating, fixed whirlpool token. The crescents are
// deliberately continuous to distinguish it from a broken sonar return.
export function whirlpoolFace() {
  return paint(256, 256, (c) => {
    c.translate(128, 128)
    disc(c, 0, 0, 128, '#164364')
    disc(c, 0, 0, 119, '#3689bf')
    disc(c, 0, 0, 87, '#136199')
    for (let i = 0; i < 5; i++) {
      fill(c, '#d9fff8', 'M-110 -29Q-26 -173 101 -60Q23 -94 -52 -41L-41 -66Q-82 -66 -110 -29')
      fill(c, '#6fe3eb', 'M-60 -4Q6 -107 78 -24Q-13 -52 -60 -4')
      disc(c, -90, -24, 5.5, cream)
      c.rotate(tau / 5)
    }
    disc(c, 0, 0, 23, '#123763')
    disc(c, -8, -8, 6, '#51cadb')
  })
}

export function atlasSky() {
  return paint(1920, 768, (c, w, h) => {
    const sky = c.createLinearGradient(0, 0, 0, h * 0.42)
    sky.addColorStop(0, '#4b9acf')
    sky.addColorStop(0.54, '#96dadc')
    sky.addColorStop(0.81, '#f3e7c8')
    sky.addColorStop(1, '#ffedcc')
    c.fillStyle = sky
    c.fillRect(0, 0, w, h)
    const glow = c.createRadialGradient(1210, 181, 48, 1210, 181, 237)
    glow.addColorStop(0, '#fff7b5cf')
    glow.addColorStop(1, '#ffeb9b00')
    c.fillStyle = glow
    c.fillRect(970, 0, 480, 324)
    disc(c, 1210, 181, 46, '#fffccf')
    const rand = random(700)
    // The low illustrated horizon stays above the game board. Mute the
    // distant headlands so even a small pencil case reads as foreground.
    for (const [x, y, size] of [[40,170,1.5], [447,140,1.1], [734,77,0.54], [1094,211,0.45], [1440,142,1.38], [1780,94,0.78]]) {
      c.save()
      c.translate(x, y)
      c.scale(size, size)
      fill(c, '#fffde5', 'M-183 -3Q-177 -26 -140 -21Q-140 -42 -107 -38Q-88 -72 -61 -54C-45 -117 39 -108 51 -61Q100 -75 111 -30Q162 -34 171 -2Z')
      fill(c, '#daede8', 'M-183 -2Q-155 -20 -121 -12Q-106 -41 -73 -27Q-27 -36 -9 -5Q17 -14 24 -31Q38 -67 71 -52Q89 -46 91 -28Q132 -28 149 -4Z')
      stroke(c, '#ffffdf', 4, 'M-207 0H193 M-124 10H25 M41 8H62')
      c.restore()
    }
    for (const [x,y,s] of [[788,140,1.4],[830,171,1],[864,151,0.7],[1355,193,0.85],[1410,183,1.15]]) {
      c.save()
      c.translate(x, y)
      c.scale(s, s)
      fill(c, '#38607d', 'M-16 -7Q-5 -6 0 0Q6 -9 20 -10Q8 -6 0 5Q-7 -4 -16 -7')
      c.restore()
    }
    for (const s of [1, -1]) {
      c.save()
      if (s < 0) {
        c.translate(w, 0)
        c.scale(-1, 1)
      }
      fill(c, '#92c7cc', 'M0 165L110 203L141 184L224 232L306 220L412 267L512 254L567 277L688 252L730 276L841 299L884 320H0Z')
      fill(c, '#6bafbb', 'M0 216L233 241L312 270L373 262L483 290L537 287L684 307L751 321H0Z')
      if (s > 0) {
        c.translate(520, 282)
        fill(c, '#fff4d5', 'M-13 3L-8 -61H8L15 3Z')
        fill(c, '#cf6950', 'M-9 -47L9 -55L10 -38L-10 -30ZM-12 -16L12 -24L14 -6L-13 2Z')
        fill(c, '#417b8a', 'M-14 -60V-65H-8V-77L0 -85L8 -77V-65H14V-60Z')
        c.fillStyle = '#ffe589'
        c.fillRect(-5, -75, 10, 9)
        fill(c, '#477d89', 'M-74 12Q-34 -13 25 -1L54 16L122 31H-194Z')
        fill(c, '#d85642', 'M0 -82V-97L31 -94L0 -88Z')
      } else {
        for (let i = 0; i < 22; i++) {
          const x = 347 + i * 13, y = 253 + rand() * 42
          c.fillStyle = '#4d93a1'
          c.fillRect(x, y, 14, 315 - y)
          c.fillStyle = '#e6d9a4'
          for (let j = y + 5; j < 300; j += 7) c.fillRect(x + 4, j, 4, 3)
        }
        stroke(c, '#377988', 4, 'M487 299V217M448 243L487 217L573 242H448M555 242V268')
      }
      c.restore()
    }
    const haze = c.createLinearGradient(0, 230, 0, 320)
    haze.addColorStop(0, '#ffedcc00')
    haze.addColorStop(0.79, '#ffedcc68')
    haze.addColorStop(1, '#ffedcc')
    c.fillStyle = haze
    c.fillRect(0, 230, w, 130)
  })
}

export function atlasTable(wood, scale) {
  const table = new T.Group()
  // Keep the original wood grain density on an extended tabletop, even
  // behind a zoomed-out portrait view and beyond the sight's far plane.
  const boards = new T.PlaneGeometry(300 * scale, 200 * scale)
  const uv = boards.attributes.uv
  for (let i = 0; i < uv.count; i++) {
    const repeat = 300 * scale / (140 * 1.79)
    uv.setXY(i, uv.getX(i) * repeat, uv.getY(i) * repeat)
  }
  // Draw the tabletop first. Outside the paper it fades into the horizon
  // without introducing an artificial black line at the far clip plane.
  const back = new T.Mesh(boards, wood.clone())
  back.material.depthWrite = false
  back.renderOrder = -1
  back.rotation.x = -Math.PI / 2
  back.position.y = -0.13
  back.receiveShadow = true
  const paper = new T.Mesh(
    new T.PlaneGeometry(30.72 * scale, 20.48 * scale),
    new T.MeshStandardMaterial({ map: atlasSheet(scale), roughness: 0.95 }),
  )
  paper.rotation.x = -Math.PI / 2
  paper.receiveShadow = true
  table.add(back, paper)
  return table
}
