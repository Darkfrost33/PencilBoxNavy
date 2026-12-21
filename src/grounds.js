// Width runs along world X, depth along world Z. One definition drives art,
// hit testing, rigid bodies, movement limits and the pre-battle map.
const books = (x, z, h, w = 2.5, d = 4.4) => ({ x, z, w, d, h, kind: 'books' })
const tower = (x, z, h = 5.2) => ({ x, z, w: 2.06, d: 2.06, h, kind: 'tower' })
export const MAPS = [
  { name: '课间操场', hint: '开阔课桌，先试试手感', blocks: [] },
  { name: '同桌海峡', hint: '桌缝不能穿过，留足远射距离', gap: 3.6, blocks: [] },
  { name: '课本防线', hint: '书堆挡住直线，试试高抛', blocks: [books(0, 0, 3.86, 2.8, 5.1)] },
  { name: '铅笔双塔', hint: '从两座笔筒间的窄道穿过', blocks: [tower(-1.6, -1.69), tower(1.6, 1.69)] },
  {
    name: '错页迷阵',
    hint: '高低书堆错落，绕侧面找机会',
    blocks: [books(-2.38, -1.86, 2.35), books(2.38, 1.86, 4.12)],
  },
  {
    name: '断桥书港',
    hint: '分桌作战，避开两侧的码头',
    gap: 3,
    blocks: [books(-3.35, -2.12, 3.21, 2.28, 3.8), books(3.35, 2.12, 3.21, 2.28, 3.8)],
  },
  {
    name: '最后一排',
    hint: '越过高墙，留意两翼的笔筒',
    blocks: [books(0, 0, 4.48, 2.54, 4.32), tower(-2.45, -4.38), tower(2.45, 4.38)],
  },
]
export const ARCS = [
  { name: '标准', flat: 1, up: 1, desc: '射程和高度均衡' },
  { name: '高抛', flat: 0.715, up: 1.39, desc: '越过书堆，落角更陡' },
  { name: '低射', flat: 1.19, up: 0.67, desc: '飞行更平，适合近身和穿缝' },
]
export function mapFor(g) {
  return MAPS[g.map] || MAPS[0]
}
export function mapSketch(id, boats) {
  const { gap, blocks } = MAPS[id]
  return (
    '<div class="miniMap" aria-hidden="true">' +
    (gap ? '<i class="rift" style="width:' + gap * 4 + '%"></i>' : '') +
    blocks
      .map(
        (o) =>
          '<i class="' +
          o.kind +
          '" style="left:' +
          (50 + o.x * 4) +
          '%;top:' +
          (50 + o.z * 6) +
          '%;width:' +
          o.w * 4 +
          '%;height:' +
          o.d * 6 +
          '%"></i>',
      )
      .join('') +
    boats
      .map(
        (b, i) =>
          '<i class="fleet' +
          (i ? 'B' : 'A') +
          '" style="left:' +
          (50 + b.x * 4) +
          '%;top:' +
          (50 + b.z * 6) +
          '%;transform:translate(-50%,-50%) rotate(' +
          -b.angle +
          'rad)"></i>',
      )
      .join('') +
    '</div>'
  )
}
