// Regression test for the "Can't reach the game server" failure: the game page
// is served by a plain static server (no backend behind it), while the game
// server runs separately. Two pages on different origins must still find the
// server, create/join a room and race. Needs `npm run build`.
import assert from 'node:assert/strict'
import { test, before, after } from 'node:test'
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { chromium } from 'playwright'

const GAME_PORT = 8787 // the port the game auto-detects on local addresses
let server, statik, browser
let staticOrigin

const mime = { '.html': 'text/html', '.webp': 'image/webp', '.svg': 'image/svg+xml' }

before(async () => {
  server = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], { env: { ...process.env, PORT: String(GAME_PORT) } })
  server.stderr.on('data', d => process.stderr.write(d))
  await new Promise((resolve, reject) => {
    server.stdout.on('data', d => { if (String(d).includes('FACE-OFF server')) resolve() })
    server.on('exit', code => reject(new Error('game server exited ' + code)))
  })
  // A plain static file server for dist/, like a preview or static host.
  statik = createServer(async (req, res) => {
    try {
      const path = req.url === '/' ? '/index.html' : req.url.split('?')[0]
      const body = await readFile(join(process.cwd(), 'dist', path))
      res.writeHead(200, { 'content-type': mime[extname(path)] || 'application/octet-stream' })
      res.end(body)
    } catch { res.writeHead(404).end() }
  })
  await new Promise(r => statik.listen(0, '127.0.0.1', r))
  staticOrigin = `http://127.0.0.1:${statik.address().port}`
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
})
after(async () => {
  await browser?.close()
  statik?.close()
  server?.kill()
})

async function device() {
  const context = await browser.newContext({ viewport: { width: 900, height: 540 } })
  await context.addInitScript(() => {
    if (!localStorage.getItem('face-off.escape.v1')) localStorage.setItem('face-off.escape.v1', JSON.stringify({ detailed: false }))
  })
  const page = await context.newPage()
  page.setDefaultTimeout(30000)
  const errors = [], received = [], sockets = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error' && !/WebSocket|ERR_/.test(m.text())) errors.push(m.text()) })
  page.on('websocket', ws => {
    sockets.push(ws.url())
    ws.on('framereceived', f => received.push(JSON.parse(f.payload)))
  })
  await page.goto(staticOrigin + '/')
  const button = name => page.getByRole('button', { name, exact: true })
  return { context, page, errors, received, sockets, button }
}

test('static page auto-detects the game server and races a page from another origin', { timeout: 120000 }, async () => {
  const host = await device()
  const guest = await device()
  try {
    await host.button('Online multiplayer').click()
    await host.page.locator('dialog').getByRole('button', { name: 'Create room', exact: true }).click()
    await host.button('KABIN').click()
    await host.page.locator('dialog').getByRole('button', { name: 'Create room', exact: true }).click()
    const code = await host.page.locator('.room-code strong').innerText()
    assert.match(code, /^[A-HJ-NP-Z2-9]{5}$/)
    // The page did NOT come from the game server, yet it connected to it.
    assert.ok(host.sockets.some(u => u === `ws://127.0.0.1:${GAME_PORT}/ws`), `host sockets: ${host.sockets}`)

    await guest.button('Online multiplayer').click()
    await guest.page.locator('dialog').getByRole('button', { name: 'Join room', exact: true }).click()
    await guest.page.locator('#room-code').fill(code.toLowerCase())
    await guest.button('Mamitha').click()
    await guest.page.locator('dialog').getByRole('button', { name: 'Join room', exact: true }).click()
    await guest.page.getByText('Waiting for KABIN to start').waitFor()
    await host.page.locator('.seats li:has-text("Mamitha")').waitFor()

    await host.button('Start match').click()
    await Promise.all([
      host.page.locator('[data-phase="running"]').waitFor(),
      guest.page.locator('[data-phase="running"]').waitFor(),
    ])
    await host.page.keyboard.press('d')
    await guest.page.keyboard.press('ArrowRight')
    const relayed = d => d.received.filter(m => m.type === 'rival').flatMap(m => m.inputs.map(i => i[1]))
    await guest.page.waitForTimeout(1200)
    assert.ok(relayed(host).includes('right'), 'host received the guest move')
    assert.ok(relayed(guest).includes('right'), 'guest received the host move')
    for (const d of [host, guest]) {
      const board = await d.page.locator('.scoreboard').innerText()
      assert.ok(board.includes('Mamitha') && board.includes('KABIN'), `scoreboard: ${board}`)
    }
    const seeds = [host, guest].map(d => d.received.find(m => m.type === 'start').seed)
    assert.equal(seeds[0], seeds[1])
    assert.deepEqual(host.errors, [])
    assert.deepEqual(guest.errors, [])
  } finally {
    await Promise.all([host.context.close(), guest.context.close()])
  }
})

test('server address entered in the game reaches a server on any port', { timeout: 60000 }, async () => {
  const d = await device()
  try {
    await d.button('Online multiplayer').click()
    await d.page.getByRole('button', { name: /Server settings/ }).click()
    await d.page.locator('#server-url').fill(`127.0.0.1:${GAME_PORT}`)
    await d.page.getByRole('button', { name: 'Save & test', exact: true }).click()
    await d.page.locator('.server-note.ok').waitFor()
    assert.equal(await d.page.evaluate(() => localStorage.getItem('face-off.server-url')), `ws://127.0.0.1:${GAME_PORT}/ws`)
    // And creating a room through the saved address works.
    await d.page.locator('dialog').getByRole('button', { name: 'Create room', exact: true }).click()
    await d.page.locator('dialog').getByRole('button', { name: 'Create room', exact: true }).click()
    assert.match(await d.page.locator('.room-code strong').innerText(), /^[A-HJ-NP-Z2-9]{5}$/)
    assert.deepEqual(d.errors, [])
  } finally {
    await d.context.close()
  }
})
