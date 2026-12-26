import { startCue } from './start-cue.js'
let cueBuffer, cuePlayer
import { rate, score } from './music.js'
let ctx, master, music
export let musicEnabled = true
const level = 0.22
async function startLoop() {
  // Leave time for menu interaction while the 16 bars are synthesised.
  const samples = await score(() => new Promise((done) => requestAnimationFrame(done)))
  const track = ctx.createBuffer(1, samples.length, rate)
  track.copyToChannel(samples, 0)
  const player = ctx.createBufferSource()
  player.buffer = track
  player.loop = true
  player.connect(music)
  player.start()
  music.gain.setTargetAtTime(musicEnabled ? level : 0, ctx.currentTime, 0.32)
}
export function visibility(hidden) {
  if (!ctx) return
  if (hidden) ctx.suspend().catch(() => {})
  else if (enabled) ctx.resume().catch(() => {})
}
export function toggleMusic() {
  musicEnabled = !musicEnabled
  if (music) {
    music.gain.cancelScheduledValues(ctx.currentTime)
    music.gain.setTargetAtTime(musicEnabled ? level : 0, ctx.currentTime, 0.08)
  }
}
export let enabled = true
export function unlock() {
  if (!window.AudioContext) return
  if (!ctx) {
    ctx = new AudioContext()
    master = ctx.createGain()
    music = ctx.createGain()
    music.gain.value = 0
    music.connect(master)
    master.connect(ctx.destination)
    setTimeout(startLoop, 60)
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {})
}
export function toggle() {
  enabled = !enabled
  if (master) master.gain.setTargetAtTime(enabled ? 1 : 0, ctx.currentTime, 0.008)
  if (enabled) play('key')
}
function tone(start, end, duration, gain, type = 'sine', delay = 0) {
  const t = ctx.currentTime + delay,
    o = ctx.createOscillator(),
    g = ctx.createGain()
  o.type = type
  o.frequency.setValueAtTime(start, t)
  o.frequency.exponentialRampToValueAtTime(end, t + duration)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(gain, t + 0.006)
  g.gain.exponentialRampToValueAtTime(0.0001, t + duration)
  o.connect(g)
  g.connect(master)
  o.start(t)
  o.stop(t + duration + 0.02)
}
function tap(dur, gain, pitch, delay = 0) {
  const buf = ctx.createBuffer(1, Math.floor(dur * ctx.sampleRate), ctx.sampleRate)
  const a = buf.getChannelData(0)
  for (let i = 0; i < a.length; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / a.length) ** 4
  const src = ctx.createBufferSource(),
    filter = ctx.createBiquadFilter(),
    volume = ctx.createGain()
  filter.type = 'bandpass'
  filter.frequency.value = pitch
  volume.gain.value = gain
  src.buffer = buf
  src.connect(filter)
  filter.connect(volume)
  volume.connect(master)
  src.start(ctx.currentTime + delay)
}
export function play(which) {
  if (!enabled || !ctx) return
  switch (which) {
    case 'opening': {
      if (!cueBuffer) {
        const data = startCue()
        cueBuffer = ctx.createBuffer(1, data.length, rate)
        cueBuffer.copyToChannel(data, 0)
      }
      cuePlayer?.stop()
      const player = ctx.createBufferSource()
      player.buffer = cueBuffer
      player.connect(master)
      player.onended = () => {
        if (cuePlayer === player) cuePlayer = null
      }
      cuePlayer = player
      player.start()
      break
    }
    case 'sail':
      tap(0.88, 0.1, 1150)
      tone(335, 342, 0.35, 0.045, 'triangle')
      tone(502, 513, 0.32, 0.026)
      tone(335, 343, 0.23, 0.034, 'triangle', 0.17)
      tap(0.74, 0.075, 1460, 0.29)
      break
    case 'slide':
      tap(0.15, 0.11, 2600)
      tone(475, 810, 0.108, 0.032, 'triangle')
      break
    case 'click':
      tap(0.067, 0.12, 1780)
      tone(810, 595, 0.08, 0.046)
      break
    case 'wood':
      tone(312, 199, 0.116, 0.085, 'triangle')
      tap(0.06, 0.125, 560)
      break
    case 'deny':
      tone(291, 200, 0.15, 0.069, 'triangle')
      tone(221, 175, 0.15, 0.058, 'triangle', 0.083)
      break
    case 'rush':
      tap(0.55, 0.119, 800)
      tone(415, 135, 0.49, 0.042)
      break
    case 'domainTurn':
      tone(310, 1880, .16, .086, 'triangle')
      tone(1760, 540, .31, .065, 'sine', .07)
      tap(.29, .13, 3200, .04)
      break
    case 'domainOpen':
      tone(515, 82, .3, .13, 'triangle')
      tone(86, 465, .59, .16, 'sine', .035)
      tone(1440, 660, .46, .05, 'sine', .23)
      break
    case 'domainClash':
      tone(390, 70, .42, .14, 'triangle')
      tone(79, 180, .87, .15)
      tone(82, 199, .81, .11, 'triangle', .09)
      break
    case 'domainEnd':
      tone(880, 245, .43, .088)
      tone(1340, 395, .36, .052, 'triangle', .052)
      tone(210, 68, .46, .102, 'sine', .13)
      break
    case 'domainBreak':
      tone(226, 42, .56, .29, 'triangle')
      tone(120, 35, .72, .23)
      for (let i = 0; i < 11; i++) {
        const pitch = 1350 + (i * 1063) % 2840
        tone(pitch, pitch * .41, .12 + (i % 3) * .09, .042, 'sine', .002 * i * i)
      }
      break
    case 'bubbles':
      tap(0.85, 0.28, 670)
      ;[340, 415, 260, 510, 365, 288, 610].forEach((n, i) =>
        tone(n, n * 1.75, 0.138, 0.069, 'sine', i * 0.096),
      )
      break
    case 'key':
      tone(530, 380, 0.08, 0.07, 'triangle')
      tap(0.05, 0.09, 1100)
      break
    case 'load':
      tone(320, 510, 0.11, 0.08, 'triangle')
      break
    case 'snap':
      if (musicEnabled) {
        music.gain.setTargetAtTime(level * 0.44, ctx.currentTime, 0.06)
        music.gain.setTargetAtTime(level, ctx.currentTime + 1.1, 0.32)
      }
      tap(0.09, 0.27, 2900)
      tone(760, 118, 0.24, 0.21, 'triangle')
      tone(210, 105, 0.14, 0.12)
      break
    case 'hull':
      tap(0.18, 0.28, 1250)
      tone(377, 290, 0.26, 0.17)
      tone(892, 775, 0.38, 0.04)
      break
    case 'ruler':
      tap(0.19, 0.31, 1950)
      tone(796, 311, 0.16, 0.17, 'triangle')
      tone(531, 290, 0.22, 0.12, 'sine', 0.06)
      break
    case 'desk':
      tap(0.44, 0.195, 1080)
      ;[395, 485, 760].forEach((n, i) => tone(n, n * 1.65, 0.128, 0.052, 'sine', 0.04 + i * 0.058))
      tone(176, 110, 0.1, 0.075)
      break
    case 'turn':
      tone(586, 586, 0.18, 0.052)
      tone(780, 780, 0.25, 0.06, 'sine', 0.08)
      break
    case 'ping':
      tone(670, 980, 0.14, 0.048, 'triangle', 0.04)
      break
    case 'heavy':
      tone(168, 52, 0.28, 0.28, 'sine')
      tone(710, 860, 0.2, 0.09, 'triangle', 0.065)
      tone(996, 1110, 0.23, 0.075, 'triangle', 0.165)
      break
    case 'ricochet':
      tone(272, 1360, 0.21, 0.15, 'triangle')
      tap(0.16, 0.24, 2200)
      break
    case 'ending':
      ;[392, 523, 659, 784, 988, 1046, 784, 1046, 1318].forEach((n, i) =>
        tone(n, n, 0.85, 0.072, 'sine', i * 0.145),
      )
      break
    case 'critical':
      if (musicEnabled) {
        music.gain.setTargetAtTime(level * 0.18, ctx.currentTime, 0.033)
        music.gain.setTargetAtTime(level, ctx.currentTime + 1.31, 0.31)
      }
      tap(0.48, 0.51, 2700)
      tone(204, 43, 0.64, 0.35, 'triangle')
      tone(112, 42, 0.76, 0.33, 'sine', 0.16)
      ;[523, 784, 1046, 1318, 1568].forEach((n, i) =>
        tone(n, n * 1.004, 0.77, 0.104, 'triangle', 0.17 + i * 0.084),
      )
      break
    case 'sink':
      tap(0.33, 0.36, 1800)
      tone(260, 48, 0.46, 0.28, 'triangle')
      tone(1046, 1568, 0.38, 0.1, 'triangle', 0.12)
      break
    case 'loss':
      ;[523, 440, 392, 329].forEach((n, i) => tone(n, n * 0.982, 0.4, 0.08, 'triangle', i * 0.133))
      break
    case 'win':
      ;[392, 494, 587, 784].forEach((n, i) => tone(n, n, 0.55, 0.085, 'triangle', i * 0.115))
      break
  }
}
