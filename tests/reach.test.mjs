// What a player sees when the game is hosted on a static website (like Arena)
// and online play is pointed at the right or wrong place. The game page is served
// from a pretend https website, https://arena.test, that answers like any static
// host: it has the game, and nothing else (404 for every other address).
// Needs `npm run build`.
import assert from 'node:assert/strict'
import { test, before, after } from 'node:test'
import { spawn } from 'node:child_process'
import net from 'node:net'
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright'

const SITE = 'https://arena.test'
const children = new Set()
let browser, local, LOCAL

// A real web page on 127.0.0.1. Chrome lets such a page talk to a server on this
// computer, while a public https website is (rightly) blocked from doing so.
before(async () => {
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  const mime = { '.html': 'text/html', '.webp': 'image/webp', '.svg': 'image/svg+xml' }
  local = createServer(async (req, res) => {
    try {
      const path = new URL(req.url, 'http://x').pathname
      const file = await readFile(join(process.cwd(), 'dist', path === '/' ? 'index.html' : path))
      res.writeHead(200, { 'content-type': mime[path.slice(path.lastIndexOf('.'))] || 'text/html' }).end(file)
    } catch { res.writeHead(404).end('Not Found') }
  })
  await new Promise(r => local.listen(0, '127.0.0.1', r))
  LOCAL = `http://127.0.0.1:${local.address().port}`
})
after(async () => {
  await browser?.close()
  local?.close()
  children.forEach(c => c.kill())
})

const freePort = () => new Promise(resolve => {
  const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)) })
})

async function startServer(port, env = {}) {
  const child = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], {
    env: { ...process.env, PORT: String(port), DIST_DIR: '/nonexistent-dist', ...env }, // backend-only, like the hosted one
  })
  children.add(child)
  child.stderr.on('data', d => process.stderr.write(d))
  await new Promise((resolve, reject) => {
    child.stdout.on('data', d => { if (String(d).includes('Game files:')) resolve() })
    child.on('exit', code => reject(new Error('server exited ' + code)))
  })
  return child
}

async function device(options = {}, site = SITE) {
  const context = await browser.newContext({ viewport: { width: 900, height: 600 }, ...options })
  await context.addInitScript(() => {
    if (!localStorage.getItem('face-off.escape.v1')) localStorage.setItem('face-off.escape.v1', JSON.stringify({ detailed: false }))
  })
  const html = await readFile(join(process.cwd(), 'dist', 'index.html'))
  const types = { '.webp': 'image/webp', '.svg': 'image/svg+xml' }
  if (site === SITE) await context.route(`${SITE}/**`, async route => {
    const path = new URL(route.request().url()).pathname
    if (path === '/') return route.fulfill({ status: 200, contentType: 'text/html', body: html })
    try {
      const file = await readFile(join(process.cwd(), 'dist', path))
      return route.fulfill({ status: 200, contentType: types[path.slice(path.lastIndexOf('.'))] || 'application/octet-stream', body: file })
    } catch {
      return route.fulfill({ status: 404, contentType: 'text/plain', body: 'Not Found' }) // no CORS headers, like a static host
    }
  })
  const page = await context.newPage()
  page.setDefaultTimeout(45000)
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  const dialog = page.locator('dialog')
  const press = name => dialog.getByRole('button', { name, exact: true })
  return { context, page, errors, dialog, press, site, button: name => page.getByRole('button', { name, exact: true }) }
}

async function openOnline(d, path = '/') {
  await d.page.goto(d.site + path)
  await d.button('Online multiplayer').click()
}

async function enterAddress(d, address) {
  await d.page.getByRole('button', { name: /Server settings/ }).click()
  await d.page.locator('#server-url').fill(address)
  await d.page.getByRole('button', { name: 'Save & test', exact: true }).click()
}

test('on a static website with no server configured, Create room explains exactly what is missing', { timeout: 60000 }, async () => {
  const d = await device()
  try {
    await openOnline(d)
    await d.press('Create room').click()
    await d.press('Create room').click()
    const alert = d.page.getByRole('alert')
    await alert.waitFor()
    const text = await alert.innerText()
    assert.match(text, /No game server found/)
    assert.match(text, /arena\.test\) is only a website/)
    assert.match(text, /DEPLOY\.md/)
    // The settings box opens by itself, so the fix is right there...
    await d.page.locator('#server-url').waitFor()
    // ...and stays on screen while the new address is tested (it once vanished here).
    await d.page.locator('#server-url').fill(SITE)
    await d.page.getByRole('button', { name: 'Save & test', exact: true }).click()
    await d.page.locator('.server-note.bad').waitFor()
    assert.match(await d.page.locator('.server-note.bad').innerText(), /arena\.test is a website/)
    assert.equal(await d.page.locator('#server-url').inputValue(), SITE)
    assert.deepEqual(d.errors, [])
  } finally { await d.context.close() }
})

test('using the game’s own website as the server address is called out by name', { timeout: 60000 }, async () => {
  const d = await device()
  try {
    await openOnline(d)
    await enterAddress(d, SITE)
    const note = d.page.locator('.server-note.bad')
    await note.waitFor()
    assert.match(await note.innerText(), /arena\.test is a website, not the FACE-OFF game server/)
    // Same for the same address typed without a scheme, or with a trailing /ws.
    await d.page.locator('#server-url').fill('arena.test/ws')
    await d.page.getByRole('button', { name: 'Save & test', exact: true }).click()
    await d.page.getByText(/arena\.test is a website/).waitFor()
  } finally { await d.context.close() }
})

test('wrong addresses get a specific explanation, not a generic failure', { timeout: 90000 }, async () => {
  const d = await device()
  try {
    await openOnline(d)
    // The page is https; a plain http address on a home network cannot work.
    await enterAddress(d, 'http://192.168.1.20:8787')
    await d.page.getByText(/page uses https, so the browser blocks the plain-http address 192\.168\.1\.20:8787/).waitFor()
    // Nothing is listening there at all.
    const closed = await freePort()
    await d.page.locator('#server-url').fill(`http://127.0.0.1:${closed}`)
    await d.page.getByRole('button', { name: 'Save & test', exact: true }).click()
    await d.page.getByText(new RegExp(`Can’t reach 127\\.0\\.0\\.1:${closed}`)).waitFor()
    // A made-up address that does not exist.
    await d.page.locator('#server-url').fill('face-off-nothing-here.invalid')
    await d.page.getByRole('button', { name: 'Save & test', exact: true }).click()
    await d.page.getByText(/Can’t reach face-off-nothing-here\.invalid/).waitFor()
    // Garbage is rejected before anything is saved.
    await d.page.locator('#server-url').fill('not an address')
    await d.page.getByRole('button', { name: 'Save & test', exact: true }).click()
    await d.page.getByText(/doesn’t look like an address/).waitFor()
    // ...and it is not saved: the last valid address is still the one in use.
    assert.equal(await d.page.evaluate(() => localStorage.getItem('face-off.server-url')), 'wss://face-off-nothing-here.invalid/ws')
  } finally { await d.context.close() }
})

test('a server that is still starting (like a sleeping free host) is waited for', { timeout: 90000 }, async () => {
  const port = await freePort()
  const d = await device({}, LOCAL)
  try {
    await openOnline(d)
    await enterAddress(d, `http://127.0.0.1:${port}`)
    await d.page.getByText(/Testing… a free server that was asleep can take up to a minute/).waitFor()
    await d.page.waitForTimeout(5000) // the player is still waiting; the server wakes up now
    await startServer(port)
    await d.page.locator('.server-note.ok').waitFor()
    assert.match(await d.page.locator('.server-note.ok').innerText(), new RegExp(`Connected to 127\\.0\\.0\\.1:${port}`))
  } finally { await d.context.close() }
})

test('a server that refuses this website says how to fix ALLOWED_ORIGINS', { timeout: 60000 }, async () => {
  const port = await freePort()
  await startServer(port, { ALLOWED_ORIGINS: 'https://someone-else.example' })
  const d = await device({}, LOCAL)
  try {
    await openOnline(d)
    await enterAddress(d, `http://127.0.0.1:${port}`)
    const note = d.page.locator('.server-note.bad')
    await note.waitFor()
    const text = await note.innerText()
    assert.match(text, /is running but refused the online connection/)
    assert.match(text, /ALLOWED_ORIGINS/)
    assert.ok(text.includes(LOCAL), 'names the website that must be allowed')
  } finally { await d.context.close() }
})

test('a setup link configures a laptop and a phone; both join the same room', { timeout: 120000 }, async () => {
  const port = await freePort()
  await startServer(port)
  const link = `/?server=${encodeURIComponent(`http://127.0.0.1:${port}`)}`
  const laptop = await device({}, LOCAL)
  const phone = await device({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, LOCAL)
  try {
    await openOnline(laptop, link)
    // The address is saved and removed from the visible link.
    assert.equal(new URL(laptop.page.url()).search, '')
    assert.equal(await laptop.page.evaluate(() => localStorage.getItem('face-off.server-url')), `ws://127.0.0.1:${port}/ws`)
    await laptop.press('Create room').click()
    await laptop.button('KABIN').click()
    await laptop.press('Create room').click()
    const code = await laptop.page.locator('.room-code strong').innerText()
    assert.match(code, /^[A-HJ-NP-Z2-9]{5}$/)

    await openOnline(phone, link)
    await phone.press('Join room').tap()
    await phone.page.locator('#room-code').fill(code)
    await phone.button('Mamitha').tap()
    await phone.press('Join room').tap()
    await phone.page.getByText('Waiting for KABIN to start').waitFor()
    await laptop.page.locator('.seats li:has-text("Mamitha")').waitFor()
    assert.deepEqual(laptop.errors, [])
    assert.deepEqual(phone.errors, [])
  } finally { await Promise.all([laptop.context.close(), phone.context.close()]) }
})

test('after Create room fails, fixing the address in the settings box and creating again works', { timeout: 120000 }, async () => {
  const port = await freePort()
  await startServer(port)
  const closed = await freePort()
  // Start with a wrong address already saved, like a typo made earlier.
  const d = await device({}, LOCAL)
  await d.context.addInitScript(closedPort => {
    if (!localStorage.getItem('face-off.server-url')) localStorage.setItem('face-off.server-url', `ws://127.0.0.1:${closedPort}/ws`)
  }, closed)
  try {
    await openOnline(d)
    await d.press('Create room').click()
    await d.press('Create room').click()
    const alert = d.page.getByRole('alert')
    await alert.waitFor()
    assert.match(await alert.innerText(), new RegExp(`Can’t reach 127\\.0\\.0\\.1:${closed}`))
    await d.page.locator('#server-url').fill(`127.0.0.1:${port}`)
    await d.page.getByRole('button', { name: 'Save & test', exact: true }).click()
    await d.page.locator('.server-note.ok').waitFor()
    await d.press('Create room').click()
    assert.match(await d.page.locator('.room-code strong').innerText(), /^[A-HJ-NP-Z2-9]{5}$/)
    assert.deepEqual(d.errors, [])
  } finally { await d.context.close() }
})
