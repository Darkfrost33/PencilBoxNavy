import messages from './localization.mjs'
import { writeFileSync } from 'node:fs'
import { rate, score } from '../src/music.js'
import { startCue } from '../src/start-cue.js'
const cue = process.argv.includes('--cue')
const samples = cue ? startCue() : await score()
const file = Buffer.alloc(44 + samples.length * 2)
file.write('RIFF')
file.writeUInt32LE(file.length - 8, 4)
file.write('WAVEfmt ', 8)
file.writeUInt32LE(16, 16)
file.writeUInt16LE(1, 20)
file.writeUInt16LE(1, 22)
file.writeUInt32LE(rate, 24)
file.writeUInt32LE(rate * 2, 28)
file.writeUInt16LE(2, 32)
file.writeUInt16LE(16, 34)
file.write('data', 36)
file.writeUInt32LE(file.length - 44, 40)
samples.forEach((v, i) => file.writeInt16LE(Math.round(32767 * v), 44 + i * 2))
writeFileSync(new URL('../assets/audio/' + messages[cue ? 'audio.cue' : 'audio.music'].zh + '.wav', import.meta.url), file)
