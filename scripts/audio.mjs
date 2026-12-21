// Compare the samples actually scheduled by the bundled game with the score.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { recessBell } from '../src/bell.js'
import { rate } from '../src/music.js'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage({ viewport: { width: 1120, height: 700 } })
  const errors = []
  page.on('pageerror', (err) => errors.push(err))
  await page.addInitScript(
    ({ size, rate }) => {
      window.rings = []
      const start = AudioBufferSourceNode.prototype.start
      AudioBufferSourceNode.prototype.start = function (...args) {
        if (this.buffer?.length === size && this.buffer.sampleRate === rate) {
          window.rings.push({ state: this.context.state, pcm: Array.from(this.buffer.getChannelData(0)) })
        }
        return start.apply(this, args)
      }
    },
    { size: recessBell().length, rate },
  )
  await page.goto(pathToFileURL('课桌海战.html').href)
  await page.click('#arcade')
  await page.click('#launchStage')
  await page.waitForSelector('#intro', { state: 'hidden' })
  const samples = await page.evaluate(() => window.rings)
  assert.equal(samples.length, 1)
  assert.equal(samples[0].state, 'running')
  const score = recessBell()
  assert.ok(samples[0].pcm.every((v, i) => Math.abs(score[i] - v) < 1e-6))
  await page.click('#sound')
  await page.click('#pause')
  await page.getByText('重新开始本局').click()
  await page.waitForSelector('#intro', { state: 'hidden' })
  assert.equal(await page.evaluate(() => window.rings.length), 1)
  assert.deepEqual(errors, [])
  console.log('The offline game played the six-strike bell once and honored mute on restart.')
} finally {
  await browser.close()
}
