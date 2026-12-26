import { AP, AP_UNIT, FLEET, combat, mobility } from './game.js'
import { t } from './i18n.js'
import * as audio from './sound.js'

const blue = '#2468b7',
  red = '#da442e',
  green = '#159474',
  gold = '#ffbf32',
  ink = '#253959',
  paper = '#fff8dc'
const path = (d, fill = 'none', color = ink, wide = 3, dash = '') =>
  `<path d="${d}" fill="${fill}" stroke="${color}" stroke-width="${wide}" stroke-dasharray="${dash}"/>`
const at = (x, y, r, s, d) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})">${d}</g>`
const ring = (x, y, r, f) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"/>`
const rect = (x, y, w, h, f, r = 5) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${f}" rx="${r}"/>`
const text = (x, y, t, c = ink, h = 18) =>
  `<text x="${x}" y="${y}" fill="${c}" stroke="none" text-anchor="middle" font-size="${h}" font-weight="900">${t}</text>`
const star = (x, y, s = 1) =>
  at(x, y, -10, s, path('M0 -14 4 -4 15 -3 7 4 9 14 0 9 -9 14 -7 3 -14 -3 -4 -4Z', gold))
const rubber = (x, y, r = -18, s = 1, c = blue) =>
  at(
    x,
    y,
    r,
    s,
    rect(-15, -11, 32, 25, ink) +
      rect(-15, -14, 32, 24, paper) +
      rect(-10, -14, 17, 24, c, 1) +
      path('M-6 -11h7', 'none', paper, 2),
  )
const ruler =
  rect(-36, -7, 126, 15, gold, 2) +
  path(
    'M-31 -6v6m9 -6v3m9 -3v6m9 -6v3m9 -3v6m9 -6v3m9 -3v6m9 -6v3m9 -3v6m9 -6v3m9 -3v6m9 -6v3m9 -3v6',
    'none',
    ink,
    1.8,
  )
const tin = (x, y, r = -8, s = 1, c = blue, tool = true) =>
  at(
    x,
    y,
    r,
    s,
    rect(-61, -54, 122, 39, c, 9) +
      rect(-54, -47, 108, 25, paper) +
      path('M-43 -39h37m-37 8h20', 'none', c, 5) +
      star(28, -36, 0.75) +
      rect(-61, -16, 122, 55, c, 10) +
      rect(-61, -18, 122, 44, paper, 8) +
      rect(-54, -12, 108, 32, c, 5) +
      rect(-9, 29, 19, 10, gold, 2) +
      (tool ? at(-3, 3, 0, 1, ruler) + rubber(-30, 4, 3, 0.83) : ''),
  )
const arrow = (x, y, r = 0, s = 1, c = green) => at(x, y, r, s, path('M-39 -6H8V-16L36 0 8 16V6H-39Z', c))
const click = (x, y) =>
  at(
    x,
    y,
    -18,
    1,
    path('M-9 26 -14 -18 19 8 5 9 13 25 3 29 -4 14Z', paper) +
      path('M-25 -22l-11 -5m22 -6v-11m12 20 9 -9', 'none', red, 4),
  )
const boom = (x, y, s = 1) =>
  at(
    x,
    y,
    0,
    s,
    path(
      'M-39 -25 -17 -13 -12 -40 2 -20 24 -38 20 -12 42 -10 24 8 40 27 12 20 7 36 -8 19 -28 31 -23 9 -43 6 -24 -5Z',
      gold,
    ) + star(0, 0),
  )
const pages = [
  [
    t('book.move'),
    t('book.moveTip'),
    tin(77, 135, -11, 0.85) +
      path('M93 110Q119 43 183 55', 'none', green, 4, '6 8') +
      tin(229, 65, -11, 0.82, green) +
      arrow(156, 68, -20, 0.64) +
      click(90, 125),
  ],
  [
    t('book.aim'),
    t('book.aimTip'),
    tin(130, 103, 0) +
      at(
        130,
        103,
        48,
        1,
        `<g stroke="${green}" opacity=".72">` +
          rect(-61, -54, 122, 39, '#8df0b6', 9) +
          rect(-61, -16, 122, 55, '#4fe494', 10) +
          rect(-39, -4, 126, 15, '#dcffe8', 2) +
          path('M-18 -4v7m13 -7v4m13 -4v7m13 -7v4m13 -4v7m13 -7v4m13 -4v7m13 -7v4', 'none', green, 2) +
          '</g>',
      ) +
      ring(130, 103, 6, paper) +
      ring(130, 103, 3, ink) +
      path('M233 41A120 120 0 0 1 230 169', 'none', ink, 8) +
      path('M233 41A120 120 0 0 1 230 169', 'none', gold, 4) +
      path('M218 158L223 181L249 174Z M224 25L247 32L225 48Z', gold) +
      click(267, 112),
  ],
  [
    t('book.ap'),
    t('book.apTip', { ap: AP, unit: AP_UNIT }),
    rect(31, 23, 248, 53, paper, 13) +
      Array.from({ length: 6 }, (_, i) => rect(44 + 38 * i, 32, 30, 34, gold)).join('') +
      path('M44 149H267M44 142v14m223 -14v14', 'none', blue) +
      tin(85, 121, 0, 0.47) +
      tin(221, 121, 0, 0.47, green) +
      arrow(155, 116, 0, 0.6) +
      text(155, 179, t('book.speed', { hull: FLEET[0].name, ap: AP_UNIT, move: mobility(FLEET[0]).move }), blue),
  ],
  [
    t('book.ruler'),
    t('book.rulerTip'),
    tin(87, 65, 0, 0.68, blue, false) +
      at(66, 68, 0, 0.69, ruler) +
      arrow(167, 67, 180, 0.66) +
      text(252, 73, t('book.long'), green, 21) +
      tin(87, 154, 0, 0.68, blue, false) +
      at(108, 156, 0, 0.69, ruler) +
      arrow(166, 131, 0, 0.65, red) +
      text(252, 158, t('book.hard'), red, 21),
  ],
  [
    t('book.arc'),
    t('book.arcTip'),
    rect(134, 105, 45, 66, blue) +
      rect(124, 93, 64, 19, gold) +
      path('M36 139Q144 -126 277 146', 'none', green, 4, '7 7') +
      path('M36 139Q93 84 133 117', 'none', red, 4, '6 6') +
      rubber(33, 140) +
      rubber(168, 27, 30, 0.8) +
      text(69, 55, t('hud.high'), green) +
      text(79, 164, t('hud.low'), red) +
      boom(125, 116, 0.51),
  ],
  [
    t('book.fire'),
    t('book.fireTip'),
    rect(52, 14, 43, 162, paper, 12) +
      rect(59, 58, 29, 111, gold) +
      path('M55 43h14m-14 25h14m-14 25h14m-14 25h14m-14 25h14', 'none', ink, 3) +
      arrow(119, 75, -90, 0.72) +
      arrow(119, 134, 90, 0.58) +
      rect(159, 64, 118, 59, ink, 15) +
      rect(159, 58, 118, 57, gold, 15) +
      text(218, 94, t('book.hold'), ink, 21) +
      click(248, 127),
  ],
  [
    t('book.pivot'),
    t('book.pivotTip'),
    tin(130, 116, -6, 1.42, red) +
      ring(205, 111, 25, paper) +
      ring(205, 111, 17, red) +
      ring(205, 111, 7, paper) +
      rubber(242, 54, 25) +
      path('M263 43l25 -21m-20 32 22 -13', 'none', red, 4) +
      star(49, 44),
  ],
  [
    t('book.sink'),
    t('book.sinkTip'),
    tin(117, 137, 12, 1.02, red, false) +
      boom(163, 98, 0.82) +
      at(196, 48, -28, 0.96, ruler) +
      path('M35 165q13 17 29 0t29 0t29 0t29 0t29 0t29 0t29 0t29 0', 'none', blue, 5) +
      star(74, 39) +
      star(279, 83, 0.65),
  ],
  [
    t('book.supply'),
    t('book.supplyTip', combat),
    [blue, red]
      .map((c, i) =>
        at(
          79 + i * 152,
          98,
          0,
          1,
          ring(0, 0, 66, '#a8dfc6') +
            rect(-48, -39, 96, 82, c, 13) +
            rect(-36, -40, 12, 82, gold) +
            rect(24, -40, 12, 82, gold) +
            (i
              ? path('M-8 -22H8V-7H21V8H8V22H-8V8H-21V-7H-8Z', paper)
              : path('M0 -24 22 -15Q22 13 0 25Q-22 14 -22 -15Z', paper) +
                path('M-10 -3 -2 6 10 -9', 'none', blue, 5)),
        ),
      )
      .join(''),
  ],
  [
    t('book.props'),
    t('book.propsTip'),
    rubber(37, 132) +
      arrow(86, 110, -18, 0.62) +
      at(
        143,
        92,
        -22,
        1,
        rect(-14, -68, 28, 136, gold) + path('M-14 -68 0 -88 14 -68Z', paper) + star(0, 0, 1.35),
      ) +
      arrow(192, 79, -17, 0.6) +
      tin(251, 75, 164, 0.63, red) +
      boom(224, 69, 0.51),
  ],
  [
    t('domain.expand'),
    t('book.domainTip'),
    ring(72, 111, 62, '#bce7ff') +
      ring(72, 111, 50, '#e3f7ff') +
      tin(72, 112, -6, .71) +
      rect(20, 11, 104, 30, '#532997', 7) +
      text(72, 33, t('hud.domainCount', { count: 2 }), '#fff5ad', 20) +
      rect(28, 160, 88, 13, '#a584fc', 6) +
      path('M38 165h65', 'none', paper, 2) +
      tin(244, 125, 174, .72, red) +
      path('M107 86Q175 -32 237 104', 'none', blue, 4, '6 7') +
      rubber(178, 32, 12, .92) +
      boom(228, 94, .57),
  ],
  [
    t('domain.clash'),
    t('book.clashTip'),
    path('M133 46A69 69 0 1 0 132 151L147 119 125 95 142 78Z', '#bce7ff', blue, 4) +
      path('M177 46A69 69 0 1 1 178 151L163 119 185 95 168 78Z', '#ffce9d', red, 4) +
      tin(77, 102, -8, .67) +
      tin(233, 96, 172, .67, red) +
      path('M166 16 136 94 155 89 143 180 176 101 157 106Z', gold) +
      path('M112 17l10 12m-27 1 12 6m95 129 12 9m-26 -4 7 13', 'none', ink, 4) +
      star(200, 36, .79) +
      star(107, 159, .7),
  ],
  [
    t('book.ammo'),
    t('book.ammoTip'),
    tin(64, 119, 0, 0.72) +
      [red, blue, green]
        .map(
          (c, i) =>
            path('M132 119L242 ' + (37 + i * 57), 'none', c, 3, '6 8') +
            rubber(253, 37 + i * 57, -23 + i * 28, 0.94, c),
        )
        .join(''),
  ],
  [
    t('book.win'),
    t('book.winTip'),
    at(
      148,
      96,
      -6,
      1,
      rect(-86, -66, 174, 138, paper, 9) +
        path('M-67 -40h128M-67 -16h95M-67 8h120M-67 32h113', 'none', '#8db3d0', 4) +
        star(54, 13, 2.45) +
        text(-30, 20, '+1', red, 53),
    ) +
      star(33, 91) +
      star(270, 48, 1.4),
  ],
]
export function notebook(panel, exit) {
  panel.className = 'notebook'
  panel.innerHTML =
    '<div class="spread" aria-live="polite"></div><nav><button id="prevLeaf">' + t('book.back') + '</button><span id="panelTitle">' + t('book.title') + '</span><button id="nextLeaf">' + t('book.next') + '</button></nav>'
  const spread = panel.querySelector('.spread'),
    back = panel.querySelector('#prevLeaf'),
    next = panel.querySelector('#nextLeaf')
  let page = 0,
    start
  function open(n) {
    if (n < 0) return
    if (n >= pages.length) return exit()
    const forward = n > page
    page = n
    spread.innerHTML = pages
      .slice(n, n + 2)
      .map(
        ([title, tip, pic], i) =>
          `<article><div class="chapter"><i>${String(n + i + 1).padStart(2, '0')}</i>${title}</div><svg viewBox="0 0 310 196" fill="none" stroke="${ink}" stroke-linejoin="round" stroke-linecap="round" stroke-width="3" aria-hidden="true">${pic}</svg><p>${tip}</p><footer>—　${n + i + 1}　—</footer></article>`,
      )
      .join('')
    back.disabled = !page
    next.textContent = page === pages.length - 2 ? t('book.close') : t('book.next')
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const leaf = spread.children[forward ? 0 : 1]
      leaf.animate(
        [
          {
            transform: 'perspective(1000px) rotateY(' + (forward ? 65 : -65) + 'deg)',
            filter: 'brightness(.8)',
          },
          { transform: 'none', filter: 'brightness(1)' },
        ],
        { duration: 285, easing: 'ease-out' },
      )
    }
  }
  const turn = (d) => {
    audio.play('slide')
    open(page + d)
  }
  back.onclick = () => turn(-2)
  next.onclick = () => turn(2)
  spread.onpointerdown = (e) => {
    start = e.clientX
    spread.setPointerCapture(e.pointerId)
  }
  spread.onpointerup = (e) => {
    const x = e.clientX - start
    const b = spread.getBoundingClientRect()
    turn(Math.abs(x) > 35 ? (x < 0 ? 2 : -2) : e.clientX < b.left + b.width / 2 ? -2 : 2)
  }
  open(0)
}
