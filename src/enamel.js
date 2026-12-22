// Screen-printed artwork in lid-local coordinates. Metal edges and reflections
// come from the model and its lights, so the paint stays opaque to the rim.
const W = 1024, H = 480
const cream = '#ffebc9'

function rect(c, ink, x = 0, y = 0, w = W, h = H) {
  c.fillStyle = ink
  c.fillRect(x, y, w, h)
}

function draw(c, d, fill, stroke, width = 1) {
  const p = typeof d === 'string' ? new Path2D(d) : d
  if (fill) {
    c.fillStyle = fill
    c.fill(p)
  }
  if (stroke) {
    c.strokeStyle = stroke
    c.lineWidth = width
    c.stroke(p)
  }
}

function oval(c, x, y, a, b, fill, stroke, width, angle = 0) {
  const p = new Path2D()
  p.ellipse(x, y, a, b, angle, 0, 2 * Math.PI)
  draw(c, p, fill, stroke, width)
}

function flight(c) {
  const dark = '#26344e', red = '#cc321f', orange = '#f6892c'
  rect(c, '#254d8b')
  draw(c, 'M-10 376Q358 283 1030 244V262Q358 309 -10 406Z M-10 438Q358 335 1030 283V301Q358 362 -10 468Z', orange)
  draw(c, 'M78 463Q166 433 221 399Q240 374 271 385Q283 344 333 353Q334 321 371 323Q387 259 453 285Q484 257 512 265L586 225L532 298Q522 343 488 338Q460 383 421 364Q403 391 370 381Q354 410 314 396Q276 422 227 418Z', cream, dark, 4)
  draw(c, 'M162 443L344 373L287 404L361 385Q354 404 315 396Q277 421 227 418ZM376 378Q406 371 416 354Q446 364 462 352Q451 373 421 364Q400 387 376 378Z', '#dcbda5')
  draw(c, 'M284 385Q301 370 326 375M387 344Q401 318 427 330Q433 315 449 316M312 397Q333 390 340 390', null, '#a88678', 3)
  c.save()
  c.translate(536, 247)
  c.rotate(-0.535)
  // Opposed swept fins, exhaust jet and enamel fuselage.
  for (const side of [1, -1]) {
    c.save()
    c.scale(1, side)
    draw(c, 'M52 14L-23 101Q60 102 112 83L198 37Z', red, dark, 10)
    draw(c, 'M52 14L-23 101Q60 102 112 83L198 37Z', null, cream, 5)
    c.restore()
  }
  draw(c, 'M20 -17L-126 5L-62 7L-105 16L-19 10L-36 19L24 14Z', '#ed7635')
  draw(c, 'M22 -22L-8 -27L-8 27L22 22Z', '#acaca6', dark, 4)
  draw(c, 'M5 -22Q129 -68 281 -40Q354 -24 407 0Q354 24 281 40Q129 68 5 22Z', cream, dark, 10)
  draw(c, 'M5 6Q143 35 297 21L298 36Q145 65 5 22Z', '#c7b6a8')
  draw(c, 'M281 -40Q354 -24 407 0Q354 24 281 40Q273 0 281 -40Z', red, cream, 5)
  draw(c, 'M312 -26L382 -4L316 -16Z', '#ff9a7d')
  draw(c, 'M282 20L9 10M30 -29L30 26', null, dark, 3)
  draw(c, 'M123 -3L-36 0L-18 10L82 7Z', red, cream, 2)
  for (let x = 137; x < 271; x += 29) {
    oval(c, x, -13, 8.5, 10, '#537ca0', dark, 3)
    oval(c, x + 2, -16, 2, 3, cream)
  }
  c.restore()
}

function racing(c) {
  rect(c, '#a32924')
  for (let i = 0; i < 3; i++) {
    draw(c, 'M347 480L626 0H715L436 480Z', cream)
    c.translate(124, 0)
  }
}

function scuff(c, rand) {
  for (let i = 0; i < 15000; i++) {
    rect(c, i % 2 ? '#fff2d320' : '#23142118', rand() * W, rand() * H, rand() * 3, rand() * 2)
  }
  for (let i = 0; i < 480; i++) {
    const side = i % 3 === 0
    const inset = rand() ** 4 * 72 + rand() * 16
    const x = side ? (i % 2 ? inset : W - inset) : rand() * W
    const y = side ? rand() * H : (i % 2 ? inset : H - inset)
    c.save()
    c.translate(x, y)
    c.rotate((side ? Math.PI / 2 : 0) + rand() * .8 - .4)
    c.scale(1 + 10 * rand() ** 4, 1 + 4 * rand())
    draw(c, 'M-1 0L-.5 -.5L-.3 -.3L0 -1L1 -.2L.6 .6L-.5 1Z', '#4d362ab0')
    draw(c, 'M-1 .2L-.1 -.2L0 -.7L1 -.2L.6 .7L-.3 1Z', '#dbccafbd')
    c.restore()
  }
  for (let i = 0; i < 50; i++) {
    const x = rand() * W, y = rand() * H, l = rand() ** 3 * 94
    draw(c, `M${x} ${y}l${l} ${l * (rand() - .5)}`, null, '#f5dbb846', 1)
  }
}

export function flyingStar(c, red, random) {
  c.save()
  if (red) racing(c)
  else flight(c)
  c.restore()
  scuff(c, random)
}
