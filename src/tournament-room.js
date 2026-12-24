import * as T from 'three'
import { paint, random } from './art.js'

const span = 288, drop = 15

// Bake the long shadows into the floor. The moving pieces only cast
// shadows on the table, so the room needs no additional lights.
function parquet(radius, span) {
  return paint(2048, 2048, (c, w) => {
    const rand = random(618)
    c.scale(w / span, w / span)
    c.fillStyle = '#252637'
    c.fillRect(0, 0, span, span)
    const boards = ['#655959', '#675d5c', '#71615b', '#62575a', '#6e605b', '#5b5356']
    for (let z = 0; z < span; z += 3.6) {
      for (let x = -rand() * 32; x < span;) {
        const length = 22 + rand() * 18
        c.fillStyle = boards[Math.floor(rand() * boards.length)]
        c.fillRect(x, z, length - .14, 3.46)
        c.fillStyle = '#ffdda636'
        c.fillRect(x, z, length - .14, .15)
        for (let i = 0; i < 14; i++) {
          c.fillStyle = i % 2 ? '#efb37e1e' : '#241d302e'
          c.fillRect(x + rand() * length * .5, z + rand() * 3.3, rand() * length * .5, .13)
        }
        x += length
      }
    }
    // Raking light from the high windows along the left wall.
    c.save()
    c.transform(1, .47, 0, 1, 0, 0)
    const sun = c.createLinearGradient(16, 0, 219, 0)
    sun.addColorStop(0, '#ffd79c75')
    sun.addColorStop(.44, '#ffc37a56')
    sun.addColorStop(1, '#fab87100')
    c.fillStyle = sun
    c.filter = 'blur(5px)'
    c.beginPath()
    for (let i = -4; i < 10; i++)
      for (let j = 0; j < 3; j++)
        for (let k = 0; k < 4; k++) c.rect(29 + 60 * k, 6 + 48 * i + 12 * j, 56, 10.5)
    c.fill()
    c.restore()
    c.translate(span / 2, span / 2)
    function shade(x, z, a, b, from, to) {
      const wash = c.createRadialGradient(x, z, a, x, z, b)
      wash.addColorStop(0, from)
      wash.addColorStop(1, to)
      c.fillStyle = wash
      c.fillRect(-span / 2, -span / 2, span, span)
    }
    shade(0, 0, radius, radius + 108, '#15274349', '#0e2039f5')
    shade(0, 0, radius * .71, radius + 17, '#0b1022dc', '#0b102200')
    shade(10, 9, radius - 4, radius + 5, '#090e20ae', '#090e2000')
  })
}

function gallery(c, w) {
  const rand = random(402)
  c.scale(w / span, w / span)
  const wall = c.createLinearGradient(0, 0, 0, 144)
  wall.addColorStop(0, '#14243e')
  wall.addColorStop(.54, '#57717b')
  wall.addColorStop(.82, '#9da89f')
  wall.addColorStop(1, '#44616a')
  c.fillStyle = wall
  c.fillRect(0, 0, span, 144)
  c.fillStyle = '#466568'
  c.fillRect(0, 122, span, 22)
  c.fillStyle = '#2b434d'
  c.fillRect(0, 121, span, 1.4)
  c.fillRect(0, 141, span, 3)
  const glass = c.createLinearGradient(0, 66, 0, 117)
  glass.addColorStop(0, '#869faa')
  glass.addColorStop(.63, '#e4e3c7')
  glass.addColorStop(1, '#97bab3')
  for (let x = 6; x < span; x += 48) {
    c.fillStyle = '#425762'
    c.fillRect(x - 1, 65, 38, 53)
    c.fillRect(x - 2, 117, 40, 1.6)
    c.fillStyle = glass
    c.fillRect(x, 66, 36, 51)
    // Soft silhouettes of the trees outside the hall.
    c.fillStyle = '#4d82815e'
    for (let i = 0; i < 15; i++) {
      c.beginPath()
      c.arc(x + 5 + rand() * 26, 107 + rand() * 6, 2 + rand() * 3, 0, 2 * Math.PI)
      c.fill()
    }
    c.fillStyle = '#5a7179'
    for (const d of [12, 24]) c.fillRect(x + d - .6, 66, 1.2, 51)
    for (const d of [78, 98]) c.fillRect(x, d, 36, 1.3)
    c.fillStyle = '#e6d7ac'
    c.fillRect(x - 2, 116, 40, .8)
  }
  c.resetTransform()
  c.filter = 'blur(2.5px)'
  c.drawImage(c.canvas, 0, 0)
}

export function tournamentRoom(radius) {
  const room = new T.Group()
  const floorSize = 440
  const wood = parquet(radius, floorSize)
  // Continue the planks into the corners of very wide overhead views.
  wood.wrapS = wood.wrapT = T.MirroredRepeatWrapping
  wood.repeat.set(3, 3)
  wood.offset.set(-1, -1)
  const floor = new T.Mesh(new T.PlaneGeometry(floorSize * 3, floorSize * 3), new T.MeshBasicMaterial({ map: wood }))
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -drop
  // Only the low sight line should meet the walls.
  const map = paint(1024, 512, gallery)
  map.wrapS = T.RepeatWrapping
  map.repeat.x = 4
  const r = span / Math.SQRT2
  const walls = new T.Mesh(new T.CylinderGeometry(r, r, 144, 4, 1, true, Math.PI / 4),
    new T.MeshBasicMaterial({ map, side: T.BackSide }))
  walls.position.y = 72 - drop
  walls.name = 'windows'
  room.add(floor, walls)
  return room
}
