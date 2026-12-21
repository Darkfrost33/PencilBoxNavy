// Portrait order matches the class album. Each edition fits all four trays.
export const editions = [
  ['三道杠', '#204780', '#142950', '#f55740', '#c5e0ec', 0.2],
  ['牛奶饼干', '#df4a29', '#71262a', '#ffbd36', '#ffe1a8', 0.43],
  ['霹雳仔', '#283957', '#142037', '#f6c11a', '#ffc947', 0.17],
  ['金皇冠', '#12645c', '#13383d', '#ffca56', '#fff1b2', 0.17],
  ['飞燕队', '#1a79ae', '#173979', '#ff663c', '#b8ebff', 0.6],
  ['几何迷', '#38679e', '#19366c', '#5ad8d7', '#d0f1dc', 0.23],
  ['七色画盘', '#c34b77', '#803866', '#66e0cf', '#ffdaae', 0.52],
  ['全垒打', '#225897', '#142957', '#ed332e', '#fff4d1', 0.32],
  ['藏书票', '#965737', '#4d2634', '#ffb447', '#ebd1a1', 0.16],
  ['玻璃弹珠', '#158f88', '#004e68', '#c5ee43', '#c8f4de', 0.7],
  ['实验仪器箱', '#17625d', '#0c3439', '#eeb35c', '#cee1c1', 0.15],
  ['教务公文箱', '#852a36', '#381725', '#e7b659', '#ecd5a0', 0.14],
].map(([name, base, shade, trim, inside, radius]) => ({ name, base, shade, trim, inside, radius }))

// Raised fittings sit outside the ruler's travel. Hinges, corner protectors,
// clasps and pencil clips use the same dimensions in the album and on deck.
export function fittings(p, id, b, w, d, side, { box, rod, group }) {
  const { shade, trim } = editions[id]
  const { h } = b
  const brass = 0xf8c75f,
    ink = 0x152c46
  const edge = side ? (side * w) / 2 : -d / 2
  const rail = side ? group(p, edge, h / 2, 0) : group(p, 0, h / 2, edge)
  if (side) rail.rotation.y = (-side * Math.PI) / 2
  const length = side ? d : w
  const band = (x, tint, thick = 0.18) => {
    box(rail, thick, h + 0.04, 0.18, tint, x, 0, 0, 0.04)
    box(rail, thick + 0.025, 0.14, 0.2, brass, x, h / 2 - 0.085, 0, 0.026)
    rod(rail, 0.042, 0.042, 0.06, ink, x, 0.07, -0.09, 10).rotation.x = Math.PI / 2
  }
  if (id === 10 || id === 11 || id === 8 || id === 3) {
    const director = id === 11
    // Strap handle with two pivots, knurled slide lock and brass corners.
    for (const k of [-1, 1]) {
      band(k * length * 0.324, id === 8 ? shade : trim, 0.28)
      if (id !== 8) {
        box(rail, 0.22, 0.22, 0.28, brass, 0.61 * k, 0, -0.135, 0.052)
        box(rail, 0.145, 0.154, 0.36, shade, 0.61 * k, 0, -0.31, 0.038)
      }
      for (const j of [-1, 1]) {
        const x = j * (w / 2 - 0.21),
          z = k * (d / 2 - 0.21)
        box(p, 0.44, 0.15, 0.44, brass, x, h - 0.02, z, 0.06)
        rod(p, 0.094, 0.084, 0.037, shade, x, h + 0.078, z, 8)
        box(p, 0.098, 0.019, 0.024, brass, x, h + 0.105, z).rotation.y = j
      }
    }
    if (id !== 8) {
      box(rail, 1.38, 0.204, 0.21, shade, 0, 0, -0.47, 0.069)
      for (const k of [-1, 1]) box(rail, 0.078, 0.22, 0.227, brass, 0.44 * k, 0, -0.47, 0.035)
    }
    if (director || id === 10) {
      // Two fountain pens for the director. The teacher's instrument box
      // has a sliding brass bead rail next to the hinge.
      if (!side) {
        const z = d * 0.32
        box(p, w * 0.79, 0.12, 0.38, shade, 0, 0.28, z, 0.04)
        rod(p, 0.041, 0.041, w * 0.73, brass, 0, 0.45, z).rotation.z = Math.PI / 2
        for (let i = -5; i <= 5; i++)
          rod(
            p,
            0.152,
            0.152,
            0.185,
            i < 0 ? 0xe95231 : 0xffde83,
            i * 0.239 + (i < 0 ? -0.16 : 0.14),
            0.45,
            z,
            12,
          ).rotation.z = Math.PI / 2
      } else {
        const x = side * 0.67
        box(p, 0.38, 0.12, d * 0.8, shade, x, 0.28, 0, 0.039)
        rod(p, 0.143, 0.143, d * 0.64, director ? 0x251b2c : ink, x, 0.49, 0).rotation.x = Math.PI / 2
        for (const k of [-1, 1])
          rod(p, 0.151, 0.151, 0.1, brass, x, 0.49, k * d * 0.22).rotation.x = Math.PI / 2
        rod(p, 0.015, 0.145, 0.44, brass, x, 0.49, d * 0.32 + 0.22, 7).rotation.x = Math.PI / 2
        box(p, 0.067, 0.06, 0.75, brass, x, 0.64, -0.86, 0.02)
      }
      for (const k of [-1, 1]) box(rail, length * 0.82, 0.05, 0.065, brass, 0, k * h * 0.31, -0.082, 0.016)
    }
  } else if (id === 0) {
    for (const k of [-1, 1]) {
      const x = k * length * 0.29
      box(rail, 0.87, h * 0.84, 0.13, 0xfff2d1, x, 0, -0.04, 0.06)
      for (let j = -1; j <= 1; j++) box(rail, 0.64, 0.11, 0.07, trim, x, j * 0.192, -0.13, 0.015)
    }
    if (side)
      for (let i = -2; i <= 2; i++) {
        const x = (-side * w) / 2
        box(p, 0.24, 0.145, 0.12, brass, x, h + 0.092, i * 0.63, 0.044)
      }
  } else if (id === 1 || id === 9 || id === 6) {
    const swatches = [0xfb512e, 0xffb914, 0x8dc930, 0x1ebcbd, 0x4b72ed, 0xa964b8]
    for (let i = 0; i < 6; i++) {
      const x = (i < 3 ? -1 : 1) * (0.57 + (i % 3) * 0.29)
      rod(rail, 0.126, 0.126, 0.13, shade, x, 0.02, -0.06).rotation.x = Math.PI / 2
      rod(rail, 0.098, 0.117, 0.085, id === 1 ? 0xffe5a2 : swatches[i], x, 0.02, -0.145).rotation.x =
        Math.PI / 2
      if (id === 1) box(rail, 0.12, h * 0.9, 0.09, trim, x, 0, -0.02, 0.024)
    }
  } else {
    for (const k of [-1, 1])
      for (let i = 0; i < 3; i++) {
        const x = k * (length * 0.16 + i * 0.24)
        box(rail, 0.125, h * 0.72, 0.115, i === 1 ? 0xfff5d3 : trim, x, 0.02, -0.045, 0.024).rotation.z =
          id === 5 ? 0 : k * 0.37
      }
    if (id === 2 || id === 7) for (const k of [-1, 1]) band(length * 0.323 * k, shade, 0.24)
  }
}
