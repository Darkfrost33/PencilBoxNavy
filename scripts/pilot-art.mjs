import sharp from 'sharp'
import { CLASS, portraitAsset } from '../src/roster.js'

async function loadPortrait(id) {
  return sharp('assets/pilots/' + id + '.png').webp({ quality: 94 }).toBuffer()
}

// Embed each distinct standalone image once. Atlas slots already have CSS.
export async function pilotCss(pilots = CLASS, load = loadPortrait) {
  const assets = new Set()
  for (const pilot of pilots) {
    for (const ref of [pilot.portrait, pilot.reaction ?? pilot.portrait]) {
      const id = portraitAsset(ref)
      if (id) assets.add(id)
    }
  }
  const css = []
  for (const id of assets) {
    const image = await load(id)
    css.push(`.face[data-pilot-art="${id}"] {
      background-image: url(data:image/webp;base64,${image.toString('base64')});
      background-size: cover;
      background-position: center;
    }`)
  }
  return css.join('\n')
}
