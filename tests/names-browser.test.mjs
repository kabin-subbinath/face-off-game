// End-to-end tests for the editable girl name and fixed KABIN.
// Needs `npm run build` (run by package test scripts before this file).
import assert from 'node:assert/strict'
import { test, before, after } from 'node:test'
import { spawn } from 'node:child_process'
import net from 'node:net'
import { chromium } from 'playwright'

let port, origin, server
const browsers = []

before(async () => {
  port = await new Promise(resolve => {
    const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)) })
  })
  origin = `http://127.0.0.1:${port}`
  server = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], { env: { ...process.env, PORT: String(port) } })
  server.stderr.on('data', d => process.stderr.write(d))
  await new Promise((resolve, reject) => {
    server.stdout.on('data', d => { if (String(d).includes('Game files:')) resolve() })
    server.on('exit', code => reject(new Error('server exited ' + code)))
  })
})
after(async () => {
  await Promise.all(browsers.map(b => b.close()))
  server?.kill()
})

async function browserDevice(options = {}, savedFemale) {
  const b = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  browsers.push(b)
  const context = await b.newContext(options)
  await context.addInitScript(({ female }) => {
    const prefs = { seenStory: true, detailed: false }
    if (female) prefs.femaleName = female
    if (!localStorage.getItem('face-off.escape.v1')) localStorage.setItem('face-off.escape.v1', JSON.stringify(prefs))
  }, { female: savedFemale })
  const page = await context.newPage()
  page.setDefaultTimeout(60000)
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  const button = name => page.getByRole('button', { name, exact: true })
  const field = () => page.getByLabel('Female character name', { exact: true })
  return { b, context, page, errors, button, field }
}

const shot = (d, name) => process.env.SHOTS ? d.page.screenshot({ path: `${process.env.SHOTS}/${name}.jpg`, quality: 86 }) : null

test('Characters Edit/Save/Cancel flow; KABIN fixed; Local Multiplayer unchanged', { timeout: 180000 }, async () => {
  const d = await browserDevice({ viewport: { width: 1280, height: 800 } })
  const editBtn = () => d.page.locator('dialog').getByRole('button', { name: 'Edit', exact: true })
  const saveBtn = () => d.page.locator('dialog').getByRole('button', { name: 'Save', exact: true })
  const cancelBtn = () => d.page.locator('dialog').getByRole('button', { name: 'Cancel', exact: true })
  const cardNames = () => d.page.locator('dialog .player-info strong').allTextContents()
  try {
    await d.page.goto(origin)
    await d.button('Characters').click()
    const dialog = d.page.locator('dialog')

    // 1. Initially: Mamitha + Edit button visible, input hidden, KABIN has no Edit button.
    assert.deepEqual(await cardNames(), ['Mamitha', 'KABIN'])
    assert.equal(await editBtn().count(), 1)
    assert.equal(await d.field().count(), 0)
    assert.equal(await d.page.locator('.solo-girl-card').count(), 1)
    assert.equal(await d.page.locator('.solo-girl-card button').count(), 1, 'only Edit sits in the girl card')

    // 2. Click Edit: input appears with saved name, plus Save and Cancel.
    await editBtn().click()
    await d.field().waitFor()
    assert.equal(await d.field().inputValue(), 'Mamitha')
    assert.equal(await saveBtn().count(), 1)
    assert.equal(await cancelBtn().count(), 1)

    // Invalid names cannot be saved with the existing validation rules.
    await d.field().fill('   ')
    await saveBtn().click()
    assert.match(await dialog.locator('.name-error').textContent(), /1 to 15/)
    await d.field().fill('KABIN')
    await saveBtn().click()
    assert.match(await dialog.locator('.name-error').textContent(), /belongs to the boy/)
    assert.deepEqual(await cardNames(), ['Mamitha', 'KABIN'])
    await d.field().fill('PriyankaRajeswariExtraLong')
    assert.ok((await d.field().inputValue()).length <= 15)
    await cancelBtn().click()
    assert.deepEqual(await cardNames(), ['Mamitha', 'KABIN'])

    // 3. Change Mamitha to SHARMI -> Save -> card shows SHARMI, field hidden, Edit back.
    await editBtn().click()
    await d.field().fill('SHARMI')
    await saveBtn().click()
    assert.equal(await d.field().count(), 0)
    assert.equal(await editBtn().count(), 1)
    assert.deepEqual(await cardNames(), ['SHARMI', 'KABIN'])
    await d.page.waitForFunction(() => JSON.parse(localStorage.getItem('face-off.escape.v1')).femaleName === 'SHARMI')
    await shot(d, 'characters-sharmi')

    // Girl selected -> Play runs her and shows SHARMI in HUD and results.
    await d.page.locator('.solo-girl-card').click()
    await dialog.getByRole('button', { name: 'Play', exact: true }).click()
    await d.page.locator('[data-phase="running"]').waitFor()
    assert.equal(await d.page.locator('.score-block .given-name').textContent(), 'SHARMI · Score')
    await d.page.locator('[data-phase="results"]').waitFor()
    assert.equal(await d.page.locator('.result-tag').textContent(), 'SHARMI was caught by the mutant')
    await d.button('Main menu').click()

    // 4. Reload -> SHARMI retained below her character, Edit shown, no input yet.
    await d.page.reload()
    await d.button('Characters').click()
    assert.deepEqual(await cardNames(), ['SHARMI', 'KABIN'])
    assert.equal(await editBtn().count(), 1)
    assert.equal(await d.field().count(), 0)

    // 5. Cancel discards unsaved changes and restores SHARMI.
    await editBtn().click()
    await d.field().fill('Priya Unsaved')
    assert.deepEqual(await cardNames(), ['SHARMI', 'KABIN'])
    await cancelBtn().click()
    assert.equal(await d.field().count(), 0)
    assert.deepEqual(await cardNames(), ['SHARMI', 'KABIN'])
    assert.equal(await d.page.evaluate(() => JSON.parse(localStorage.getItem('face-off.escape.v1')).femaleName), 'SHARMI')

    // KABIN selection still works, and still offers no Edit button beside KABIN.
    await d.button('KABIN').click()
    assert.deepEqual(await cardNames(), ['SHARMI', 'KABIN'])
    assert.equal(await editBtn().count(), 1)
    assert.equal(await d.page.locator('.player-info:last-child button').count(), 0)

    // How to play table uses the saved name, KABIN stays KABIN.
    await d.page.locator('dialog .close-button').click()
    await d.button('How to play').click()
    assert.deepEqual(await d.page.locator('.control-grid > b').allTextContents(), ['Action', 'SHARMI', 'KABIN', 'Swipe'])
    await d.page.locator('dialog .close-button').click()

    // Local Multiplayer is UNCHANGED: still shows its existing field below the cards, no Edit pill.
    await d.button('Multiplayer').click()
    assert.deepEqual(await cardNames(), ['SHARMI', 'KABIN'])
    assert.equal(await d.field().inputValue(), 'SHARMI')
    assert.equal(await d.page.locator('dialog .name-edit-btn').count(), 0)
    await shot(d, 'local-versus-unchanged')
    await d.page.locator('dialog .close-button').click()

    // Small phones & landscape: normal view (Edit beside name, including a long 15-char name)
    // and editing view (input + Save + Cancel) both fit inside the screen.
    for (const [w, h] of [[320, 568], [360, 640], [390, 844], [844, 390], [667, 375]]) {
      await d.page.setViewportSize({ width: w, height: h })
      await d.button('Characters').click()
      await editBtn().waitFor()
      const checkFits = () => d.page.evaluate(() => {
        const card = document.querySelector('.solo-girl-card').getBoundingClientRect()
        const row = document.querySelector('.girl-name-row').getBoundingClientRect()
        return row.left >= card.left - 1 && row.right <= card.right + 1 && card.left >= 0 && card.right <= innerWidth + 1
      })
      assert.ok(await checkFits(), `normal view fits at ${w}x${h}`)
      await shot(d, `normal-${w}x${h}`)
      await editBtn().click()
      await d.field().waitFor()
      const inputFits = await d.page.evaluate(() => {
        const r = document.querySelector('[aria-label="Female character name"]').getBoundingClientRect()
        return r.left >= 0 && r.right <= innerWidth + 1
      })
      assert.ok(inputFits, `edit input fits at ${w}x${h}`)
      await shot(d, `editing-${w}x${h}`)
      // Check a long 15-character name wraps inside the girl's card.
      await d.field().fill('AnuPriyaDevi12')
      await saveBtn().click()
      assert.ok(await checkFits(), `long name fits inside card at ${w}x${h}`)
      await shot(d, `long-name-${w}x${h}`)
      await d.page.locator('dialog .close-button').click()
    }
    assert.deepEqual(d.errors, [])
  } finally { await d.b.close() }
})

test('two separate browsers see the custom girl name in online lobby, HUD, scoreboard, winner, results and after reload', { timeout: 240000 }, async () => {
  const hostB = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  const phoneB = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  browsers.push(hostB, phoneB)
  const link = `${origin}/?server=${encodeURIComponent(origin)}`
const seed = female => { if (!localStorage.getItem('face-off.escape.v1')) localStorage.setItem('face-off.escape.v1', JSON.stringify({ seenStory: true, detailed: false, ...(female ? { femaleName: female } : {}) })) }

  // PHASE 1 + 2: host creates with a custom name; phone joins as KABIN.
  const hctx = await hostB.newContext({ viewport: { width: 1100, height: 680 } })
  await hctx.addInitScript(seed, null)
  const hp = await hctx.newPage()
  hp.setDefaultTimeout(90000)
  const pctx = await phoneB.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  // The phone's own saved girl name is deliberately different: it must NOT leak into this match.
  await pctx.addInitScript(seed, 'ShouldNotAppear')
  const pp = await pctx.newPage()
  pp.setDefaultTimeout(90000)
  const errors = []
  hp.on('pageerror', e => errors.push(e.message)); pp.on('pageerror', e => errors.push(e.message))

  try {
    await hp.goto(link)
    await hp.getByRole('button', { name: 'Online multiplayer', exact: true }).click()
    const hd = hp.locator('dialog')
    await hd.getByRole('button', { name: 'Create room', exact: true }).click()
    const hf = hp.getByLabel('Female character name', { exact: true })
    assert.equal(await hf.inputValue(), 'Mamitha')
    await hf.fill('Priya')
    assert.deepEqual(await hd.locator('.player-info strong').allTextContents(), ['Priya', 'KABIN'])
    await shot({ page: hp }, 'online-create-priya')
    await hd.getByRole('button', { name: 'Create room', exact: true }).click()
    const code = await hp.locator('.room-code strong').innerText()
    assert.match(code, /^[A-HJ-NP-Z2-9]{5}$/)

    await pp.goto(link)
    await pp.getByRole('button', { name: 'Online multiplayer', exact: true }).tap()
    const pd = pp.locator('dialog')
    await pd.getByRole('button', { name: 'Join room', exact: true }).tap()
    // Join Room has the female editor for a girl; her local draft starts with her saved name.
    assert.equal(await pp.getByLabel('Female character name', { exact: true }).inputValue(), 'ShouldNotAppear')
    await pp.locator('#room-code').fill(code)
    // Choosing KABIN removes the input completely.
    await pd.getByRole('button', { name: 'KABIN', exact: true }).tap()
    assert.equal(await pp.getByLabel('Female character name', { exact: true }).count(), 0)
    await shot({ page: pp }, 'online-join-kabin-phone')
    await pd.getByRole('button', { name: 'Join room', exact: true }).tap()

    // Both lobbies show Priya and KABIN, not SHARMI or the phone's local preference.
    await Promise.all([hp.locator('.seats li:has-text("Priya")').waitFor(), pp.locator('.seats li:has-text("Priya")').waitFor()])
    assert.deepEqual(await hp.locator('.seats li b').allTextContents(), ['Priya', 'KABIN'])
    assert.deepEqual(await pp.locator('.seats li b').allTextContents(), ['Priya', 'KABIN'])
    await shot({ page: pp }, 'online-lobby-names')

    await hd.getByRole('button', { name: 'Start match', exact: true }).click()
    await Promise.all([hp.locator('[data-phase="running"]').waitFor(), pp.locator('[data-phase="running"]').waitFor()])
    assert.equal(await hp.locator('.score-block .given-name').textContent(), 'Priya · Score')
    assert.equal(await pp.locator('.score-block .given-name').textContent(), 'KABIN · Score')
    for (const p of [hp, pp]) {
      const board = await p.locator('.scoreboard').innerText()
      assert.ok(board.includes('Priya') && board.includes('KABIN'))
      assert.ok(!board.includes('ShouldNotAppear'))
    }
    // Priya moves to a side lane; KABIN stays in the middle and hits the first barrier.
    await hp.keyboard.press('d')
    await shot({ page: hp }, 'online-race-hud')
    await Promise.all([hp.locator('[data-phase="results"]').waitFor(), pp.locator('[data-phase="results"]').waitFor()])
    assert.equal(await hp.locator('.panel-title').textContent(), 'Priya wins!')
    assert.equal(await pp.locator('.panel-title').textContent(), 'Priya wins!')
    assert.deepEqual(await hp.locator('.player-tag .given-name').allTextContents(), ['Priya', 'KABIN'])
    assert.deepEqual(await pp.locator('.player-tag .given-name').allTextContents(), ['Priya', 'KABIN'])
    await shot({ page: pp }, 'online-priya-wins')

    // PHASE 3: rematch, then the phone reloads mid-race and still sees Priya, not its local preference.
    await hp.getByRole('button', { name: 'Rematch', exact: true }).click()
    await pp.getByRole('button', { name: 'Rematch', exact: true }).tap()
    await Promise.all([hp.locator('[data-phase="running"]').waitFor(), pp.locator('[data-phase="running"]').waitFor()])
    await pp.reload()
    await pp.locator('[data-hold=""]').waitFor({ timeout: 90000 }) // rejoined after the 3 s resume countdown
    await pp.locator('[data-phase="running"]').waitFor()
    const afterReload = await pp.locator('.scoreboard').innerText()
    assert.ok(afterReload.includes('Priya') && afterReload.includes('KABIN'), afterReload)
    assert.ok(!afterReload.includes('ShouldNotAppear'))
    assert.equal(await pp.locator('.score-block .given-name').textContent(), 'KABIN · Score')
    await Promise.all([hp.locator('[data-phase="results"]').waitFor(), pp.locator('[data-phase="results"]').waitFor()])
    assert.deepEqual(await pp.locator('.player-tag .given-name').allTextContents(), ['Priya', 'KABIN'])
    assert.deepEqual(errors, [])
  } finally { await Promise.all([hctx.close(), pctx.close()]) }

  // PHASE 4: Join Room's girl-name input (Renuka) is also sent to the host.
  const hc = await hostB.newContext({ viewport: { width: 960, height: 600 } })
  await hc.addInitScript(seed, 'HostSavedGirl')
  const guestC = await phoneB.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  const a = await hc.newPage(), b = await guestC.newPage()
  a.setDefaultTimeout(90000); b.setDefaultTimeout(90000)
  try {
    await a.goto(link)
    await a.getByRole('button', { name: 'Online multiplayer', exact: true }).click()
    await a.locator('dialog').getByRole('button', { name: 'Create room', exact: true }).click()
    await a.getByRole('button', { name: 'KABIN', exact: true }).click()
    assert.equal(await a.getByLabel('Female character name', { exact: true }).count(), 0)
    await a.locator('dialog').getByRole('button', { name: 'Create room', exact: true }).click()
    const code = await a.locator('.room-code strong').innerText()

    await b.goto(link)
    await b.getByRole('button', { name: 'Online multiplayer', exact: true }).tap()
    await b.locator('dialog').getByRole('button', { name: 'Join room', exact: true }).tap()
    const input = b.getByLabel('Female character name', { exact: true })
    await input.waitFor()
    assert.equal(await input.inputValue(), 'Mamitha')
    await shot({ page: b }, 'join-room-female-name-mobile')
    const fontCss = await input.evaluate(el => ({ size: parseFloat(getComputedStyle(el).fontSize), transform: getComputedStyle(el).textTransform }))
    assert.ok(fontCss.size <= 26 && fontCss.transform !== 'uppercase', 'name input is not styled like the 36px room-code input: ' + JSON.stringify(fontCss))
    await input.fill('Renuka')
    assert.deepEqual(await b.locator('dialog .player-info strong').allTextContents(), ['Renuka', 'KABIN'])
    await b.locator('#room-code').fill(code)
    await b.locator('dialog').getByRole('button', { name: 'Join room', exact: true }).tap()

    await Promise.all([a.locator('.seats li:has-text("Renuka")').waitFor(), b.locator('.seats li:has-text("Renuka")').waitFor()])
    assert.deepEqual(await a.locator('.seats li b').allTextContents(), ['KABIN', 'Renuka'])
    assert.deepEqual(await b.locator('.seats li b').allTextContents(), ['KABIN', 'Renuka'])
    // Host's own girl name in lobby card order was KABIN then Renuka (members order: host KABIN, guest girl).
    await a.locator('dialog').getByRole('button', { name: 'Start match', exact: true }).click()
    await Promise.all([a.locator('[data-phase="running"]').waitFor(), b.locator('[data-phase="running"]').waitFor()])
    assert.equal(await b.locator('.score-block .given-name').textContent(), 'Renuka · Score')
    assert.equal(await a.locator('.score-block .given-name').textContent(), 'KABIN · Score')
    assert.ok((await a.locator('.scoreboard').innerText()).includes('Renuka'))
  } finally { await Promise.all([hc.close(), guestC.close()]) }
})
