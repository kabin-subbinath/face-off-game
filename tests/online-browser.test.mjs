// End to end: two separate browser processes play each other through the real
// server. The phone's traffic goes through a proxy that adds latency and jitter
// and can cut the connection, like a mobile network. Needs `npm run build`.
import assert from 'node:assert/strict'
import { test, before, after } from 'node:test'
import { spawn } from 'node:child_process'
import net from 'node:net'
import { chromium } from 'playwright'

const port = 9400 + Math.floor(Math.random() * 400)
const proxyPort = port + 500
const shots = process.env.SHOTS
let server, proxy, blocked = false
let blackhole = false // silently discard traffic without closing, like lost signal
const sockets = new Set()

before(async () => {
  server = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], { env: { ...process.env, PORT: String(port) } })
  server.stderr.on('data', d => process.stderr.write(d))
  await new Promise(resolve => server.stdout.on('data', d => { if (String(d).includes('FACE-OFF server')) resolve() }))
  proxy = net.createServer(client => {
    if (blocked || blackhole) return client.destroy()
    const upstream = net.connect(port, '127.0.0.1')
    // One queue per direction, so delayed bytes can never overtake each other.
    const delayed = (from, to) => {
      const queue = []
      let busy = false, release = 0
      const pump = () => {
        busy = queue.length > 0
        if (!busy) return
        setTimeout(() => {
          const { chunk } = queue.shift()
          if (!to.destroyed) to.write(chunk)
          pump()
        }, Math.max(0, queue[0].at - Date.now()))
      }
      from.on('data', chunk => {
        if (blackhole) from.lost = true
        if (from.lost) return
        release = Math.max(release, Date.now() + 140 + Math.random() * 60)
        queue.push({ chunk, at: release })
        if (!busy) pump()
      })
      from.on('close', () => setTimeout(() => to.destroy(), 600))
      from.on('error', () => to.destroy())
      sockets.add(from)
    }
    delayed(client, upstream)
    delayed(upstream, client)
  })
  await new Promise(resolve => proxy.listen(proxyPort, '127.0.0.1', resolve))
})
after(() => {
  server.kill()
  sockets.forEach(s => s.destroy())
  proxy.close()
})

async function device(kind) {
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  const phone = kind === 'phone'
  const context = await browser.newContext(phone
    ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
    : { viewport: { width: 960, height: 540 } })
  await context.addInitScript(() => {
    if (!localStorage.getItem('face-off.escape.v1')) localStorage.setItem('face-off.escape.v1', JSON.stringify({ detailed: false }))
  })
  const page = await context.newPage()
  page.setDefaultTimeout(30000)
  const errors = [], received = [], sent = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (m.type() === 'error' && !/WebSocket|ERR_/.test(m.text())) errors.push(m.text()) })
  page.on('websocket', ws => {
    ws.on('framereceived', f => received.push(JSON.parse(f.payload)))
    ws.on('framesent', f => sent.push(JSON.parse(f.payload)))
  })
  await page.goto(`http://127.0.0.1:${phone ? proxyPort : port}/`)
  const button = name => page.getByRole('button', { name, exact: true })
  const press = name => phone ? button(name).tap() : button(name).click()
  return {
    browser, page, errors, received, sent, button, press,
    phase: name => page.locator(`[data-phase="${name}"]`).waitFor(),
    shot: name => shots ? page.screenshot({ path: `${shots}/${name}.jpg`, quality: 85 }) : null,
    finalStats: () => page.locator('.final-stats').allInnerTexts(),
  }
}

function boardsHave(boards) { return boards.some(b => b.includes('Mamitha') && b.includes('KABIN')) }

test('two browsers: create, join, race in sync, rematch, drop, reload and leave', { timeout: 180000 }, async () => {
  const host = await device('laptop')
  const guest = await device('phone')
  try {
    // Host creates a room as KABIN.
    await host.press('Online multiplayer')
    await host.press('Create room')
    await host.button('KABIN').click()
    await host.press('Create room')
    const code = await host.page.locator('.room-code strong').innerText()
    assert.match(code, /^[A-HJ-NP-Z2-9]{5}$/)
    await host.page.getByText('Waiting for another player').waitFor()
    assert.ok(await host.button('Start match').isDisabled())
    await host.shot('host-lobby-waiting')

    // Phone: wrong code first, then the right one.
    await guest.press('Online multiplayer')
    await guest.press('Join room')
    await guest.page.locator('#room-code').fill(code === 'QQQQQ' ? 'WWWWW' : 'QQQQQ')
    await guest.press('Join room')
    await guest.page.getByRole('alert').filter({ hasText: 'does not exist' }).waitFor()
    await guest.page.locator('#room-code').fill(code.toLowerCase())
    await guest.button('KABIN').tap()
    await guest.press('Join room')
    await guest.page.getByRole('alert').filter({ hasText: 'KABIN is already chosen' }).waitFor()
    assert.equal(await guest.button('Mamitha').getAttribute('aria-pressed'), 'true')
    await guest.shot('guest-join')
    await guest.press('Join room')
    await guest.page.locator('.seats').waitFor()
    await guest.page.getByText('Waiting for KABIN to start').waitFor()
    await host.page.locator('.seats li:has-text("Mamitha")').waitFor()
    await guest.shot('guest-lobby')
    await host.shot('host-lobby-ready')

    // A third device cannot join a full room.
    const third = await device('laptop')
    await third.press('Online multiplayer')
    await third.press('Join room')
    await third.page.locator('#room-code').fill(code)
    await third.press('Join room')
    await third.page.getByRole('alert').filter({ hasText: 'is full' }).waitFor()
    await third.browser.close()

    await host.press('Start match')
    await Promise.all([host.phase('countdown'), guest.phase('countdown')])
    await Promise.all([host.phase('running'), guest.phase('running')])

    // Both steer at once. KABIN moves to the left lane, which is obstacle-free for the
    // first two rows, and jumps and slides right away so the inputs cross well before
    // the phone's runner reaches an obstacle. The phone's two touch swipes leave its
    // runner back in the middle, where an obstacle will catch it and give KABIN the win.
    await Promise.all([host.page.keyboard.press('a'), host.page.keyboard.press('w')])
    await host.page.keyboard.press('s')
    const cdp = await guest.page.context().newCDPSession(guest.page)
    const swipe = async (dx, dy) => {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 195, y: 500, id: 1 }] })
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 195 + dx, y: 500 + dy, id: 1 }] })
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    }
    const swiping = (async () => { await swipe(90, 0); await swipe(-90, 0) })()
    const relayed = d => d.received.filter(m => m.type === 'rival').flatMap(m => m.inputs.map(i => i[1]))
    const until = async (ok, what) => {
      const end = Date.now() + 8000
      while (Date.now() < end) { if (ok()) return; await new Promise(r => setTimeout(r, 60)) }
      throw new Error('timed out waiting for ' + what + '; host got ' + JSON.stringify(relayed(host)) + ', phone got ' + JSON.stringify(relayed(guest)))
    }
    await Promise.all([
      until(() => relayed(host).includes('right') && relayed(host).includes('left'), 'phone touch swipes'),
      until(() => relayed(guest).includes('jump') && relayed(guest).includes('slide'), 'KABIN jump and slide on phone'),
      swiping,
    ])
    assert.ok(relayed(host).includes('left'), 'phone also saw KABIN move lane: ' + JSON.stringify(relayed(guest)))
    await Promise.all([host.shot('host-race'), guest.shot('guest-race')])
    assert.ok(boardsHave(await Promise.all([host.page.locator('.scoreboard').innerText().catch(() => ''), guest.page.locator('.scoreboard').innerText().catch(() => '')])), 'scoreboards show both names while racing')
    const seeds = [host, guest].map(d => d.received.find(m => m.type === 'start').seed)
    assert.equal(seeds[0], seeds[1])

    await Promise.all([host.phase('results'), guest.phase('results')])
    assert.equal(await host.page.locator('.panel-title').textContent(), 'KABIN wins!')
    assert.equal(await guest.page.locator('.panel-title').textContent(), 'KABIN wins!')
    assert.deepEqual(await host.finalStats(), await guest.finalStats())
    await Promise.all([host.shot('host-result'), guest.shot('guest-result')])

    // Rematch needs both players.
    await guest.press('Rematch')
    await host.page.getByText('Mamitha wants a rematch!').waitFor()
    await host.press('Rematch')
    await Promise.all([host.phase('running'), guest.phase('running')])

    // The phone loses its network for a few seconds, then comes back.
    blocked = true
    sockets.forEach(s => s.destroy())
    sockets.clear()
    await host.page.locator('[data-hold="rival"]').waitFor()
    await guest.page.locator('[data-hold="self"]').waitFor()
    await Promise.all([host.shot('host-hold'), guest.shot('guest-hold')])
    const frozen = await host.page.locator('[data-racer="2"]').innerText()
    await host.page.waitForTimeout(1500)
    assert.equal(await host.page.locator('[data-racer="2"]').innerText(), frozen, 'race is paused during the drop')
    blocked = false
    await host.page.locator('[data-hold=""]').waitFor()
    await guest.page.locator('[data-hold=""]').waitFor()
    assert.ok(guest.received.some(m => m.type === 'sync'), 'phone got the server state back')

    // Reloading the laptop page returns to the same race.
    await host.page.reload()
    await host.page.locator('[data-phase="running"], [data-phase="finish"]').first().waitFor()
    await guest.page.locator('[data-hold=""]').waitFor()

    // Neither player steers, so both crash together at the first barrier: a draw.
    await Promise.all([host.phase('results'), guest.phase('results')])
    assert.deepEqual(await host.finalStats(), await guest.finalStats())

    // Third race: leaving hands the win to the other player.
    await host.press('Rematch')
    await guest.press('Rematch')
    // Leave during the countdown: an idle runner would crash a few seconds in.
    await Promise.all([host.phase('countdown'), guest.phase('countdown')])
    // Signal lost with no close event: both sides must notice and pause.
    blackhole = true
    await host.page.locator('[data-hold="rival"]').waitFor()
    await guest.page.locator('[data-hold="self"]').waitFor()
    blackhole = false
    // Leave during the resume countdown, before the idle runner reaches a barrier.
    await guest.page.locator('[data-hold="resume"]').waitFor()
    await host.page.locator('[data-hold="resume"], [data-hold=""]').first().waitFor()
    assert.equal(await host.page.locator('[data-phase="results"]').count(), 0, 'the drop crashed nobody')
    await guest.press('Leave match')
    await guest.page.locator('dialog').getByRole('button', { name: 'Leave match' }).tap()
    await guest.button('Multiplayer').waitFor()
    await host.phase('results')
    await host.page.getByText('Mamitha left the match').waitFor()
    await host.press('Back to lobby')
    await host.page.getByText('Waiting for another player').waitFor()
    await host.shot('host-left')

    assert.deepEqual(host.errors, [])
    assert.deepEqual(guest.errors, [])
  } finally {
    await Promise.all([host.browser.close(), guest.browser.close()])
  }
})
