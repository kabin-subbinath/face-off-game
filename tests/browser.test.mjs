import assert from 'node:assert/strict'
import { test, after } from 'node:test'
import { chromium } from 'playwright'
import { preview } from 'vite'

// Exercise the production bundle without exposing debugging controls in the game.
const site = await preview({ preview: { host: '127.0.0.1', port: 0 }, logLevel: 'silent' })
after(() => site.close())

async function play(options, exercise) {
  const { touch, compatibility } = options
  const browser = await chromium.launch({ args: [compatibility ? '--disable-webgl' : '--enable-unsafe-swiftshader'] })
  const errors = []
  try {
    const page = await browser.newPage({
      viewport: touch ? { width: 390, height: 844 } : { width: 900, height: 540 },
      isMobile: !!touch, hasTouch: !!touch,
    })
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })
    const button = name => page.getByRole('button', { name, exact: true })
    const phase = name => page.locator(`[data-phase="${name}"]`).waitFor()
    const response = await page.goto(`http://127.0.0.1:${site.httpServer.address().port}/`, {
      waitUntil: 'domcontentloaded', timeout: 10000,
    })
    assert.equal(response?.status(), 200, 'The production preview did not serve index.html')
    await button('Play').waitFor({ timeout: 10000 })
    await exercise(page, button, phase)
    assert.deepEqual(errors, [])
  } finally { await browser.close() }
}

// Run this check alone when verifying an existing build. The shared preview
// server shuts down via the after hook; no persistent dev server is needed.
test('preview: menu artwork loads and the game starts running', { timeout: 30000 }, async () => {
  await play({}, async (page, button, phase) => {
    page.setDefaultTimeout(10000)
    await button('Multiplayer').waitFor()
    await page.waitForFunction(() => document.querySelector('.art-scene img')?.naturalWidth > 0)
    await button('Play').click()
    await button('Skip intro').click()
    await phase('running')
    await page.waitForFunction(() => {
      const canvas = document.querySelector('.game-screen canvas')
      const distance = document.querySelector('.run-data > span:last-child')
      return canvas?.width > 0 && canvas.height > 0 && Number.parseInt(distance?.textContent, 10) > 0
    })
  })
})

test('solo: select player 2, pause, jump, slide, crash, retry and restore best score', async () => {
  await play({}, async (page, button, phase) => {
    await button('Characters').click()
    assert.deepEqual(await page.locator('.player-info strong').allInnerTexts(), ['Mamitha', 'KABIN'])
    await button('KABIN').click()
    await page.locator('dialog').getByRole('button', { name: 'Play', exact: true }).click()
    await button('Skip intro').click()
    await phase('countdown')
    await page.locator('.game-screen canvas[data-engine]').waitFor()
    await page.keyboard.press('Space')
    await phase('paused')
    await page.keyboard.press('Space')
    await page.waitForSelector('.runner-2')
    await page.locator('.score-block', { hasText: 'KABIN · SCORE' }).waitFor()
    // Trigger at HUD distances rather than wall-clock offsets on software GPUs.
    await page.evaluate(() => {
      const metre = document.querySelector('.run-data > span:last-child')
      const commands = [[48, 'KeyW'], [82, 'KeyS']]
      const observer = new MutationObserver(() => {
        if (parseInt(metre.textContent) >= commands[0][0]) {
          window.dispatchEvent(new KeyboardEvent('keydown', { code: commands.shift()[1] }))
          if (!commands.length) observer.disconnect()
        }
      })
      observer.observe(metre, { subtree: true, childList: true, characterData: true })
    })
    await phase('results')
    assert.equal(await page.locator('.final-data b').first().textContent(), '121 m')
    const best = await page.locator('.best-line b').innerText()
    await button('Retry').click()
    await phase('countdown')
    await button('Pause').click()
    await button('Main menu').click()
    await button('Characters').waitFor()
    await page.reload()
    assert.equal(await page.locator('.record strong').innerText(), best)
  })
})

test('two touch zones accept simultaneous swipes and award the survivor', async () => {
  await play({ touch: true }, async (page, button, phase) => {
    await button('Settings').tap()
    await page.getByRole('switch', { name: 'On-screen buttons' }).tap()
    await button('Done').tap()
    await button('Multiplayer').tap()
    await button('Start match').tap()
    await button('Skip intro').tap()
    await phase('countdown')
    await button('KABIN slide').waitFor()
    const cdp = await page.context().newCDPSession(page)
    const gesture = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
    await phase('running')
    await gesture('touchStart', [{ x: 174, y: 262, id: 1 }, { x: 151, y: 647, id: 2 }])
    await gesture('touchMove', [{ x: 57, y: 262, id: 1 }, { x: 151, y: 551, id: 2 }])
    await gesture('touchEnd', [])
    await phase('results')
    assert.equal(await page.locator('.panel-title').textContent(), 'Mamitha wins!')
    assert.deepEqual(await page.locator('.player-tag').allInnerTexts(), ['Mamitha', 'KABIN'])
    assert.equal(await page.locator('.final-stats').count(), 2)
  })
})

test('compatibility renderer remains playable without WebGL', async () => {
  await play({ compatibility: true }, async (page, button, phase) => {
    await button('Play').click()
    await button('Skip intro').click()
    await phase('running')
    await page.keyboard.press('ArrowRight')
    assert.equal(await page.locator('.game-screen canvas').getAttribute('data-engine'), null)
    await phase('results')
    assert.equal(await page.locator('.final-data b').first().textContent(), '87 m')
  })
})