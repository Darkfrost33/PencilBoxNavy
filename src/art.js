import { t } from './i18n.js'
import * as T from 'three'
export function random(seed = 1) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    return seed / 4294967296
  }
}
export function paint(w, h, draw, alpha = false) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const c = canvas.getContext('2d', { willReadFrequently: false, alpha })
  draw(c, w, h)
  const t = new T.CanvasTexture(canvas)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 8
  return t
}
function line(c, p, color, width = 1, fill = false) {
  c.beginPath()
  for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1])
  if (fill) {
    c.closePath()
    c.fillStyle = color
    c.fill()
  } else {
    c.lineWidth = width
    c.strokeStyle = color
    c.stroke()
  }
}
function dot(c, x, y, r, col) {
  c.beginPath()
  c.arc(x, y, r, 0, Math.PI * 2)
  c.fillStyle = col
  c.fill()
}
function star(c, x, y, r, col, n = 5) {
  const pts = []
  for (let i = 0; i < n * 2; i++) {
    const a = (i * Math.PI) / n - Math.PI * 0.5,
      d = r * (i % 2 ? 0.46 : 1)
    pts.push(x + Math.cos(a) * d, y + Math.sin(a) * d)
  }
  line(c, pts, col, 0, true)
}
function grain(c, w, h, density, amount = 13) {
  const f = random(w)
  for (let i = 0; i < density; i++) {
    c.fillStyle = (i % 3 ? 'rgba(53,25,10,' : 'rgba(255,255,227,') + (f() * amount) / 100 + ')'
    c.fillRect(f() * w, f() * h, f() * 3 + 0.5, f() * 2 + 0.5)
  }
}
// Long, uneven growth rings with a second fine layer of saw marks and worn lacquer.
export function wood() {
  return paint(3072, 2048, (c, w, h) => {
    const f = random(874),
      data = c.createImageData(w, h),
      a = data.data
    const vals = Float32Array.from({ length: 65536 }, () => f() - 0.5)
    function noise(v) {
      const j = Math.floor(v),
        t = v - j
      return vals[j & 65535] + (vals[(j + 1) & 65535] - vals[j & 65535]) * t * t * (3 - 2 * t)
    }
    const shifts = [-4, 3, 0, 4, -3, 1, 4, -1, 0, -2]
    for (let y = 0; y < h; y++) {
      const plank = Math.floor((y + 20) / 308)
      const tint = shifts[plank],
        ph = plank * 341
      const b = noise(y * 0.12) * 3 + noise(y) * 2
      for (let x = 0; x < w; x++) {
        const u = x + ph,
          v = y + ph * 43
        const p =
          v +
          0.007 * u +
          6 * noise(u / 490 + v / 250) +
          2 * noise(u / 190 - v / 120) +
          0.74 * noise(u / 72 + v * 0.051)
        const l =
          p * 0.068 + 1.25 * noise(p / 67 + noise(u * 0.004) * 0.25) + 0.7 * noise(u / 360 + p * 0.011)
        const band = Math.abs(l - Math.round(l)),
          k = Math.max(0, 0.16 - band) / 0.16
        let d =
          b +
          tint +
          noise(p / 43) * 12 +
          noise(p / 5) * 8 +
          noise(p * 1.62) * 9 +
          noise(4000 + p * 0.3 + u * 0.009) * 5 +
          noise(p * 0.032 + u * 0.001) * 7 -
          k * 7 +
          (f() - 0.5) * 14
        let i = (x + y * w) * 4
        a[i] = 202 + d * 0.77
        a[i + 1] = 142 + d
        a[i + 2] = 83 + d * 0.91
        a[i + 3] = 255
      }
    }
    c.putImageData(data, 0, 0)
    for (let i = 0; i < 4800; i++) {
      const x = f() * w,
        y = f() * h
      line(
        c,
        [x, y, x + 5 + f() ** 4 * 165, y + f() * 1.5],
        'rgba(82,40,12,' + f() * 0.18 + ')',
        0.5 + f() * 1.6,
      )
    }
    for (let y = 288; y < h; y += 308) {
      const grad = c.createLinearGradient(0, y - 7, 0, y + 8)
      for (const [p, col] of [
        [0, '#39180100'],
        [0.33, '#431e0740'],
        [0.48, '#341302a0'],
        [0.58, '#4b2c17ae'],
        [0.65, '#ffdc9390'],
        [1, '#ffe1aa00'],
      ])
        grad.addColorStop(p, col)
      c.fillStyle = grad
      c.fillRect(0, y - 7, w, 15)
      for (let j = 0; j < 270; j++) {
        let x = f() * w
        line(c, [x, y + 1, x + f() * 15, y + 1 + (f() - 0.5) * 4], '#5b270e49', f() * 2)
      }
    }
    for (let i = 0; i < 1350; i++) {
      const x = f() * w,
        y = f() * h,
        len = 3 + f() ** 5 * 126,
        dy = (f() - 0.5) * len * 0.84
      line(c, [x, y, x + len, y + dy], '#71371039', f() * 1.7 + 0.4)
      line(c, [x, y + 1.5, x + len, y + dy + 1.5], '#fff7b441', 1.1)
    }
    // Small round indentations and scratches left by years of compass points.
    for (let i = 0; i < 220; i++) {
      const x = f() * w,
        y = f() * h,
        r = f() * 2.4
      dot(c, x, y + 1, r + 1, '#ffe69d77')
      dot(c, x, y, r, '#4a200970')
    }
  })
}
export function lid(art, team, palette) {
  return paint(1024, 480, (c, w, h) => {
    const f = random(34),
      cream = '#fff2c5',
      navy = '#102854',
      yellow = '#ffcc40',
      red = '#ef3925'
    const base =
        art === 1
          ? '#e06d15'
          : art === 2
            ? '#078d70'
            : art === 3
              ? '#804d97'
              : palette.lid,
      shade =
        art === 1
          ? '#8c3518'
          : art === 2
            ? '#034e54'
            : art === 3
              ? '#412861'
              : palette.lidShade,
      light =
        art === 1
          ? '#ffba17'
          : art === 2
            ? '#7bdc95'
            : art === 3
              ? '#ee85b3'
              : palette.lidLight
    const grad = c.createLinearGradient(160, 0, 700, 500)
    grad.addColorStop(0, light)
    grad.addColorStop(0.56, base)
    grad.addColorStop(1, shade)
    c.fillStyle = grad
    c.fillRect(0, 0, w, h)
    c.lineJoin = c.lineCap = 'round'
    c.save()
    c.globalAlpha = 0.25
    for (let x = 0; x < w; x += 13)
      for (let y = 0; y < h; y += 13) if (x + y > 950 || x + y < 350) dot(c, x, y, 3, cream)
    c.restore()
    for (let j = 0; j < 52; j++) {
      let x = f() * w,
        y = f() * h
      star(c, x, y, 3 + f() ** 3 * 17, j % 3 ? cream : yellow, j % 2 ? 4 : 5)
    }
    for (let i = 0; i < 3; i++) {
      const shift = i * 40
      line(
        c,
        [-80, 335 + shift, 480, 240 + shift, 1140, -10 + shift],
        [cream, yellow, team ? navy : red][i],
        34,
      )
    }
    dot(c, 732, 239, 192, cream)
    dot(c, 732, 239, 181, navy)
    dot(c, 732, 239, 172, light)
    c.save()
    c.beginPath()
    c.arc(732, 239, 171, 0, Math.PI * 2)
    c.clip()
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8
      line(
        c,
        [
          732,
          239,
          732 + 220 * Math.cos(a),
          239 + 220 * Math.sin(a),
          732 + 220 * Math.cos(a + 0.18),
          239 + 220 * Math.sin(a + 0.18),
        ],
        '#fff1b84a',
        1,
        true,
      )
    }
    for (let j = 0; j < 10; j++) dot(c, 570 + j * 33, 372 + Math.sin(j) * 12, 54 + (j % 3) * 9, cream)
    c.restore()
    c.save()
    c.translate(737, 228)
    if (art === 0 || art === 3) {
      c.rotate(-0.84)
      function rocket(scale, x, y) {
        c.save()
        c.translate(x, y)
        c.scale(scale, scale)
        line(c, [-84, -40, -168, 0, -84, 40], red, 1, true)
        line(c, [-74, -31, -149, 0, -74, 31], yellow, 1, true)
        for (const side of [1, -1]) {
          line(c, [55, 16 * side, -14, 96 * side, -117, 107 * side, -63, 24 * side], navy, 1, true)
          line(c, [42, 22 * side, -21, 89 * side, -104, 98 * side, -56, 28 * side], red, 1, true)
        }
        c.beginPath()
        c.moveTo(-92, -40)
        c.quadraticCurveTo(65, -106, 183, 0)
        c.quadraticCurveTo(65, 106, -92, 40)
        c.closePath()
        c.fillStyle = cream
        c.fill()
        c.lineWidth = 8
        c.strokeStyle = navy
        c.stroke()
        c.beginPath()
        c.moveTo(92, -48)
        c.quadraticCurveTo(145, -30, 177, 0)
        c.quadraticCurveTo(145, 30, 92, 48)
        c.closePath()
        c.fillStyle = red
        c.fill()
        line(c, [-67, -46, -67, 46], red, 15)
        dot(c, 32, 0, 41, navy)
        dot(c, 32, 0, 30, '#49bce6')
        dot(c, 39, -9, 11, cream)
        star(c, -24, 0, 14, red)
        c.restore()
      }
      if (art === 0) rocket(1.15, 0, 0)
      else {
        rocket(0.79, 27, -58)
        rocket(0.68, -20, 62)
      }
    } else if (art === 1) {
      c.rotate(-0.22)
      // A miniature rally racer, in the bold three-ink style of old tin boxes.
      line(
        c,
        [-180, -69, -116, -205, -22, -65, 134, -152, 125, -48, 233, -33, 142, 20, -180, 95, -238, -21],
        yellow,
        1,
        true,
      )
      const shape = [
        -189, 37, -174, -23, -92, -44, -25, -107, 73, -104, 143, -34, 211, -10, 225, 47, 196, 76, -206, 75,
      ]
      line(c, shape, navy, 27)
      line(c, shape, cream, 1, true)
      line(c, [-69, -44, -12, -89, 57, -87, 111, -42], navy, 1, true)
      line(c, [24, -91, 33, -41], cream, 11)
      line(c, [-178, 9, 205, -1, 211, 25, -182, 38], red, 1, true)
      for (const x of [-121, 137]) {
        dot(c, x, 57, 55, navy)
        dot(c, x, 57, 31, '#9dcce1')
        dot(c, x, 57, 16, navy)
      }
      dot(c, 0, 10, 48, cream)
      star(c, 0, 9, 44, red)
      line(c, [-196, -17, -217, -73, -154, -63, -146, -30], navy, 1, true)
    } else {
      c.rotate(-0.32)
      line(c, [-87, 0, -196, -85, -167, 0, -196, 83], yellow, 1, true)
      line(c, [-65, -25, 22, -149, 91, -63, 230, -78, 97, 4, -30, 130, -6, 39], navy, 1, true)
      c.beginPath()
      c.ellipse(14, 0, 148, 73, 0, 0, Math.PI * 2)
      c.fillStyle = cream
      c.fill()
      dot(c, 96, -14, 22, navy)
      dot(c, 101, -21, 8, cream)
      star(c, -28, 0, 53, red)
    }
    c.restore()
    c.save()
    c.transform(1, 0, -0.16, 1, 38, 0)
    c.font = 'italic 1000 110px Arial Black,Arial'
    c.lineWidth = 16
    c.strokeStyle = navy
    c.fillStyle = cream
    const txt = ['ORBIT', 'RALLY', 'FLY', 'DUO'][art]
    c.strokeText(txt, 50, 183, 316)
    c.fillText(txt, 50, 183, 316)
    c.font = 'bold 34px Arial'
    c.fillStyle = yellow
    c.fillText('★  ' + ('0' + (team + 1)) + '   ★', 74, 242)
    c.restore()
    if (art === 1) {
      c.save()
      c.translate(62, 88)
      c.rotate(-0.063)
      c.fillStyle = '#84301b'
      c.fillRect(5, 9, 477, 323)
      c.fillStyle = '#fff1c7'
      c.fillRect(0, 0, 477, 323)
      c.fillStyle = palette.badge
      c.fillRect(0, 0, 477, 59)
      c.fillStyle = cream
      c.font = 'bold 37px Microsoft YaHei, sans-serif'
      c.textAlign = 'center'
      c.fillText(t('art.schedule'), 232, 43)
      c.font = 'bold 27px Microsoft YaHei, sans-serif'
      const entries = [t('art.week'), t('art.class1'), t('art.class2'), t('art.class3'), t('art.class4')]
      for (let col = 0; col < 5; col++)
        for (let row = 0; row < 5; row++) {
          const x = 18 + 89 * col,
            y = 71 + 47 * row
          c.fillStyle = !row ? '#ffcd60' : (row + col) % 2 ? '#ffe7a7' : '#fffad6'
          c.fillRect(x, y, 85, 44)
          c.fillStyle = navy
          c.fillText(entries[row][col], x + 42, y + 33)
        }
      star(c, 437, 25, 19, yellow, 5)
      c.restore()
    }
    c.strokeStyle = cream
    c.lineWidth = 5
    c.beginPath()
    c.roundRect(17, 17, w - 34, h - 34, 42)
    c.stroke()
    grain(c, w, h, 19000, 28)
    for (let i = 0; i < 65; i++) {
      let x = f() * w,
        y = f() * h
      line(c, [x, y, x + f() * 100, y - f() * 54], '#fff7d531', f() * 1.8)
    }
  })
}
export function scaleArt() {
  return paint(1280, 222, (c, w, h) => {
    c.fillStyle = '#ffe8ac'
    c.fillRect(0, 0, w, h)
    const ink = '#3e291c'
    c.fillStyle = ink
    c.font = 'bold 53px Arial'
    c.textAlign = 'center'
    for (let i = 0; i <= 150; i++) {
      const x = 40 + i * 8,
        len = i % 10 ? (i % 5 ? 30 : 52) : 78
      line(c, [x, 0, x, len], ink, i % 10 ? 2.5 : 4)
      line(c, [x, h, x, h - len * 0.48], ink, i % 10 ? 2 : 3)
      if (i % 10 === 0) c.fillText(i / 10, x, 131)
    }
    c.fillStyle = '#9a4b25'
    c.font = 'bold 31px Arial'
    c.fillText('15 cm      ★      1996', 635, 182)
    line(c, [10, 150, 1270, 150], '#be772d88', 2)
    grain(c, w, h, 6500)
  })
}
export function eraserArt() {
  return paint(256, 196, (c, w, h) => {
    c.fillStyle = '#164d9e'
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#e83a2d'
    c.fillRect(0, 0, w, 49)
    c.fillStyle = '#fff9e1'
    c.fillRect(0, 50, w, 8)
    c.font = '900 70px Arial'
    c.fillText('2B', 29, 142)
    star(c, 187, 113, 39, '#ffda46')
    c.fillRect(0, 161, 256, 12)
    grain(c, w, h, 1200)
  })
}
export function notebook(kind) {
  return paint(720, 900, (c, w, h) => {
    c.fillStyle = ['#96c9b2', '#faf1d9', '#f8d78c'][kind]
    c.fillRect(0, 0, w, h)
    const ink = kind ? '#9b4332' : '#165754'
    c.strokeStyle = ink
    if (kind === 1) {
      for (let y = 57; y < 900; y += 48) line(c, [0, y, w, y], y === 57 ? ink : '#5e9ebe', 2)
      line(c, [82, 0, 82, 900], '#e58579', 3)
      c.font = '36px KaiTi'
      c.fillStyle = '#3d5d90'
      c.fillText('  12 × 8 ＝ 96', 90, 146)
      c.fillText('  540 ÷ 6 ＝ 90', 90, 242)
      c.strokeStyle = '#df4130'
      c.lineWidth = 5
      c.beginPath()
      c.arc(453, 188, 65, 0, Math.PI * 2)
      c.stroke()
      line(c, [439, 186, 464, 214, 517, 129], '#d53625', 7)
    } else {
      c.lineWidth = 6
      c.strokeRect(29, 29, w - 58, h - 58)
      c.lineWidth = 2
      c.strokeRect(39, 39, w - 78, h - 78)
      for (let i = 0; i < 24; i++) line(c, [63, 537 + i * 2, 663, 537 + i * 2], ink, 0.8)
      c.textAlign = 'center'
      c.fillStyle = ink
      c.font = 'bold 106px KaiTi,serif'
      c.fillText(kind ? t('art.math') : t('art.reading'), 360, 255)
      c.font = 'bold 61px SimSun,serif'
      c.fillText(t('art.workbook'), 360, 390)
      for (let i = 0; i < 3; i++) {
        c.font = '35px SimSun'
        c.fillText([t('art.school'), t('art.class'), t('art.name')][i], 168, 648 + 75 * i)
        line(c, [231, 650 + 75 * i, 564, 650 + 75 * i], ink, 2)
      }
      c.font = '42px KaiTi'
      c.fillText(t('art.grade'), 381, 717)
    }
    c.fillStyle = '#20242942'
    c.fillRect(6, 0, 13, h)
    grain(c, w, h, 95000)
  })
}
export function sketches() {
  return paint(
    2304,
    1536,
    (c, w, h) => {
      const f = random(183)
      const blue = '#134171ab',
        brown = '#632c158a',
        white = '#fff1c699'
      c.lineCap = c.lineJoin = 'round'
      function draw(x, y, a, fn) {
        c.save()
        c.translate(x, y)
        c.rotate(a)
        fn()
        c.restore()
      }
      function scribble(path, color = blue, size = 3) {
        for (let i = 0; i < 2; i++)
          line(
            c,
            path.map((k) => k + f() * 3),
            color,
            size * f() * 0.45 + size * 0.5,
          )
      }
      draw(1728, 835, -0.25, () => {
        scribble([0, 0, 139, -32, 24, 78, 26, 32, 139, -32, -2, 0, 26, 32, 42, 97, 64, 50, 139, -32], blue, 3)
        scribble([43, 96, 46, 54, 140, -32], blue, 2)
        for (let i = 0; i < 14; i++) scribble([29 + i, 30 + i * 3.6, 139, -32], blue, 1)
        c.setLineDash([13, 11])
        c.lineWidth = 3
        c.strokeStyle = blue
        c.beginPath()
        c.moveTo(1, 65)
        c.bezierCurveTo(-140, 65, -190, 216, -105, 194)
        c.bezierCurveTo(-30, 154, -174, 97, -321, 249)
        c.stroke()
      })
      draw(747, 474, 0.25, () => {
        for (let i = 1; i < 3; i++) {
          scribble([i * 46, -7, i * 45, 144], brown, 3)
          scribble([-11, i * 44, 147, i * 43], brown, 3)
        }
        for (let [x, y] of [
          [22, 20],
          [65, 66],
          [113, 111],
          [19, 110],
        ]) {
          scribble([x - 13, y - 16, x + 11, y + 10], brown)
          scribble([x + 12, y - 16, x - 13, y + 12], brown)
        }
        for (let [x, y] of [
          [22, 66],
          [111, 23],
          [67, 21],
          [109, 63],
        ]) {
          c.strokeStyle = brown
          c.lineWidth = 3
          c.beginPath()
          c.ellipse(x, y, 13, 16, 0.31, 0, 6.3)
          c.stroke()
        }
      })
      draw(990, 324, -0.15, () => {
        scribble([0, 0, 32, 38, 116, 38, 148, -3, 0, 0], blue, 4)
        scribble([32, 0, 74, -61, 107, -2, 54, -2, 74, -58], blue)
        scribble([72, -61, 74, -95, 106, -79, 74, -73], blue)
        for (let j = 0; j < 7; j++) scribble([-22 + j * 28, 43, -10 + j * 28, 52, 5 + j * 28, 42], blue)
      })
      for (const [x, y] of [
        [587, 725],
        [1057, 1090],
        [1204, 490],
        [1664, 690],
        [1139, 920],
        [870, 644],
        [1270, 1022],
        [1485, 910],
        [637, 812],
      ]) {
        draw(x, y, f() * 0.28 - 0.15, () => {
          for (let j = 0; j < 3; j++) scribble([j * 26, 0, j * 26 + 13, -8, j * 26 + 26, 1], white, 3.8)
        })
      }
      for (let i = 0; i < 7; i++) {
        const x = [811, 1352, 1678, 554, 1474, 857, 612][i],
          y = [652, 945, 766, 1006, 358, 415, 615][i]
        draw(x, y, f() * 1.8, () =>
          scribble([0, -20, 12, 15, -19, -7, 18, -7, -12, 15, 0, -20], i % 2 ? white : blue, 2.5),
        )
      }
      draw(1780, 510, 0.3, () => {
        c.font = 'bold 92px KaiTi'
        c.fillStyle = '#582f1780'
        c.fillText(t('art.morning'), 0, 0)
      })
    },
    true,
  )
}
export function sunlight() {
  return paint(
    1024,
    768,
    (c, w, h) => {
      const f = random(739)
      c.filter = 'blur(11px)'
      const dark = '#342242'
      // Soft shadows of the window frame and leaves outside the classroom.
      c.globalAlpha = 0.33
      for (const x of [-410, -52, 364, 820, 1100]) line(c, [x, -50, x + 488, 845], dark, x === 364 ? 49 : 90)
      c.globalAlpha = 0.27
      line(c, [-10, 285, 1120, -71], dark, 56)
      c.globalAlpha = 0.17
      line(c, [-10, 900, 1140, 535], dark, 66)
      for (let i = 0; i < 65; i++) {
        let x = f() * w,
          y = f() * h
        if (Math.hypot((x - 520) / 408, (y - 404) / 289) < 0.86) continue
        for (let j = 0; j < 12; j++) {
          c.globalAlpha = 0.11 + f() * 0.18
          c.beginPath()
          c.ellipse(x + (f() - 0.5) * 119, y + (f() - 0.5) * 88, f() * 32 + 8, 7 + f() * 10, f() * 6, 0, 6.3)
          c.fillStyle = dark
          c.fill()
        }
      }
      // Fade out the light mask at the edges of the sheet on ultrawide displays.
      c.filter = 'none'
      c.globalAlpha = 1
      c.globalCompositeOperation = 'destination-in'
      for (const [x, y] of [
        [w, 0],
        [0, h],
      ]) {
        const mask = c.createLinearGradient(0, 0, x, y)
        mask.addColorStop(0, 'transparent')
        mask.addColorStop(0.16, '#000')
        mask.addColorStop(0.84, '#000')
        mask.addColorStop(1, 'transparent')
        c.fillStyle = mask
        c.fillRect(0, 0, w, h)
      }
    },
    true,
  )
}

// Screen-printed tins. Turn the strip a quarter turn for the two narrow wells.
export function editionPrint(slot, theme, twin) {
  const id = theme.art ?? slot
  const { base, shade, trim } = theme
  return paint(twin ? 384 : 832, twin ? 832 : 384, (c) => {
    if (twin) c.transform(0, 1, -1, 0, 384, 0)
    c.scale(832 / 960, 384 / 448)
    const paper = '#fff0c8',
      ink = '#132843',
      red = '#eb392d',
      gold = '#ffcb40'
    const f = random(57 + id)
    const path = (d, fill, stroke = ink, size = 10) => {
      const p = new Path2D(d)
      if (fill) {
        c.fillStyle = fill
        c.fill(p)
      }
      if (stroke) {
        c.strokeStyle = stroke
        c.lineWidth = size
        c.stroke(p)
      }
    }
    const title = (text, x, y, size, fill = paper, outline = shade) => {
      c.font = 'italic 1000 ' + size + 'px "Microsoft YaHei", Arial, sans-serif'
      c.textAlign = 'center'
      c.lineWidth = size * 0.11
      c.strokeStyle = outline
      c.strokeText(text, x, y)
      c.fillStyle = fill
      c.fillText(text, x, y)
    }
    const grad = c.createLinearGradient(0, 0, 170, 520)
    grad.addColorStop(0, base)
    grad.addColorStop(0.5, base)
    grad.addColorStop(1, shade)
    c.fillStyle = grad
    c.fillRect(0, 0, 960, 448)
    c.lineJoin = c.lineCap = 'round'
    if (id === 5 || id === 10 || id === 0) {
      for (let x = 0; x < 960; x += 32) line(c, [x, 0, x, 448], '#fff8d82a', 2)
      for (let y = 0; y < 448; y += 32) line(c, [0, y, 960, y], '#fff8d845', 2)
    } else if ([3, 8, 11].includes(id)) {
      for (let x = -500; x < 1000; x += 55)
        for (const sign of [-1, 1])
          line(c, [x + (sign < 0 ? 450 : 0), 0, x + (sign > 0 ? 450 : 0), 448], '#ffdaa328', 3)
      for (let x of [58, 902]) for (let y of [58, 390]) star(c, x, y, 28, trim, 4)
    } else {
      for (let i = 0; i < 3; i++) line(c, [-50, 360 + i * 48, 1030, 20 + i * 48], [paper, trim, shade][i], 40)
      for (let j = 0; j < 48; j++) star(c, 40 + 880 * f(), 50 + 342 * f(), 3 + f() * 11, paper, 4)
    }
    // The printed badge has a different centre illustration for each captain.
    c.save()
    c.translate(692, 222)
    c.rotate(-0.14)
    dot(c, 0, 0, 181, shade)
    dot(c, 0, 0, 173, trim)
    dot(c, 0, 0, 159, id === 11 ? shade : paper)
    switch (id) {
      case 0:
        path('M-110 -13 L-46 -74 0 -37 119 -114 161 -62 -21 114Z', red)
        star(c, 2, -118, 45, gold)
        break
      case 1:
        for (let i = 0; i < 10; i++) dot(c, 98 * Math.cos(i * 0.628), 98 * Math.sin(i * 0.628), 39, '#b85b20')
        dot(c, 0, 0, 118, '#f6b549')
        for (let i = 0; i < 7; i++) dot(c, 89 * Math.cos(i * 0.898), 89 * Math.sin(i * 0.898), 9, '#b85b20')
        dot(c, -32, -7, 13, ink)
        dot(c, 32, -7, 13, ink)
        path('M-32 26Q0 77 32 26', null, ink, 10)
        break
      case 2:
        path('M10 -165 L118 -165 30 -33 128 -33 -94 174 -26 37 -124 37Z', gold, ink, 16)
        break
      case 3:
        path('M-99 56 -140 -91 -57 -35 0 -127 57 -35 140 -91 99 56Z', gold)
        star(c, 0, -5, 48, red)
        line(c, [-88, 84, 88, 84], shade, 22)
        break
      case 4:
        path('M-156 -70 Q-26 -58 36 -3 L148 -90 60 19 74 85 -30 55 -125 99 -62 23Z', base)
        path('M-127 -39L7 25 -83 2Z', trim, null)
        break
      case 5:
        path('M-107 -87L2 -142 111 -82 104 56 0 138 -107 72Z', trim)
        path('M-103 -86L0 -13 105 -83 2 -142Z', paper)
        path('M0 -13L0 131 103 60 108 -85Z', gold)
        break
      case 6:
        for (let i = 0; i < 6; i++)
          dot(
            c,
            96 * Math.cos(i * 1.047),
            96 * Math.sin(i * 1.047),
            35,
            [red, '#ff9b00', gold, '#49c06d', '#24a7e4', '#7f51bc'][i],
          )
        dot(c, 0, 0, 34, shade)
        break
      case 7:
        for (const k of [-1, 1]) {
          c.save()
          c.scale(k, 1)
          path('M52 -143 Q125 0 52 143', null, red, 8)
          for (let j = -3; j < 4; j++)
            line(c, [61 - j * j * 4, j * 38 - 5, 110 - j * j * 4, j * 38 + 6], red, 7)
          c.restore()
        }
        title('7', -5, 49, 142, base)
        break
      case 8:
        path('M-132 -88Q-45 -98 0 -52 63 -94 132 -88V86Q55 80 0 118 -42 80 -132 86Z', '#ffcc5c')
        line(c, [0, -52, 0, 109], shade, 9)
        path('M54 -82V22L80 0 105 19V-88Z', red)
        for (let i = -1; i < 3; i++) line(c, [-104, i * 29 - 5, -27, i * 29 + 16], shade, 6)
        break
      case 9:
        for (const [x, y, r, col] of [
          [-47, 44, 89, '#0a9acb'],
          [43, -65, 76, red],
          [78, 71, 48, gold],
        ]) {
          dot(c, x, y, r, ink)
          dot(c, x, y, r - 8, col)
          dot(c, x - r * 0.35, y - r * 0.36, r * 0.21, paper)
          line(c, [x - r * 0.48, y + r * 0.48, x + r * 0.4, y - r * 0.36], '#fff8c98f', r * 0.2)
        }
        break
      case 10:
        for (let j = 0; j < 3; j++) {
          c.rotate(Math.PI / 3)
          c.beginPath()
          c.ellipse(0, 0, 140, 50, 0, 0, Math.PI * 2)
          c.lineWidth = 9
          c.strokeStyle = shade
          c.stroke()
          dot(c, 136, 0, 16, red)
        }
        dot(c, 0, 0, 25, red)
        break
      case 11:
        path('M-117 -98L0 -132 117 -98V10Q110 86 0 148Q-110 86 -117 10Z', base, trim, 12)
        star(c, 0, -10, 110, trim)
        star(c, 0, -10, 52, paper)
    }
    c.restore()
    const words = [
      t('art.leader'),
      'MILK',
      'ZAP!',
      'ROYAL',
      'SWIFT',
      'X + Y',
      'COLOR',
      'ACE',
      t('art.books'),
      'POP!',
      t('art.lab'),
      t('art.dean'),
    ]
    const formal = id === 11 || id === 10 || id === 8 || id === 0
    if (formal) {
      line(c, [116, 148, 440, 148], trim, 6)
      line(c, [116, 307, 440, 307], trim, 6)
      title(words[id], 278, 265, 99, id === 11 ? trim : paper)
      for (let k = -1; k <= 1; k++) star(c, 278 + k * 52, 99, k ? 15 : 25, id === 0 ? red : trim)
      if (id === 10)
        for (let i = 0; i < 24; i++)
          line(c, [115 + i * 14, 362, 115 + i * 14, 340 + (i % 5 ? 12 : 0)], trim, 4)
    } else {
      c.save()
      c.translate(284, 248)
      c.rotate(-0.14)
      title(words[id], 0, 22, id === 6 ? 103 : 116)
      for (let k = -2; k <= 2; k++) star(c, 66 * k, 88, k ? 18 : 25, gold)
      c.restore()
    }
    c.strokeStyle = formal ? trim : paper
    c.lineWidth = 6
    c.beginPath()
    c.roundRect(17, 17, 926, 414, 36)
    c.stroke()
    grain(c, 960, 448, 13500, 24)
  })
}
