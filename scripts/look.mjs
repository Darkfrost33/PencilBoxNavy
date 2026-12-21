import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-unsafe-swiftshader', '--disable-background-timer-throttling'],
})
try {
  const width = +process.argv[2] || 1400,
    height = +process.argv[3] || 860
  const page = await browser.newPage({ viewport: { width, height } })
  page.on('console', (m) => console.log(m.text()))
  page.on('pageerror', (m) => console.log(m))
  await page.goto(pathToFileURL('课桌海战.html').href)
  await page.waitForTimeout(+process.argv[5] || 1300)
  await page.screenshot({ path: 'qa/' + (process.argv[4] || 'board') + '.jpg', quality: 94, timeout: 20000 })
} finally {
  await browser.close()
}
