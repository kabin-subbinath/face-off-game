#!/usr/bin/env node
// Checks a deployed FACE-OFF game server end to end, the way two players would use it:
// it creates a room, joins it from a second connection, starts a match and
// relays a move each way.
//
//   node scripts/check-server.mjs https://your-name.onrender.com
//
// Exit code 0 means online rooms really work at that address.
import WebSocket from 'ws'

const input = process.argv[2]
if (!input) {
  console.log('Usage: node scripts/check-server.mjs https://your-name.onrender.com')
  process.exit(2)
}
const base = (/^[a-z]+:\/\//i.test(input) ? input : `https://${input}`)
  .replace(/\/+$/, '').replace(/\/ws$/, '').replace(/^ws/, 'http')
const wsUrl = base.replace(/^http/, 'ws') + '/ws'
const origin = process.env.CHECK_ORIGIN // optional: pretend to be a website, to test ALLOWED_ORIGINS

let failed = false
const say = (ok, text) => { console.log(`${ok ? '  ✔' : '  ✘'} ${text}`); if (!ok) failed = true }
const sleep = ms => new Promise(r => setTimeout(r, ms))
const fail = text => { say(false, text); console.log('\nFAILED'); process.exit(1) }

console.log(`Checking ${base}\n`)

// 1. The address must be the game server (a sleeping free server can take a minute).
async function readHealth(waitMs) {
  const deadline = Date.now() + waitMs
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(base + '/health', { signal: AbortSignal.timeout(10_000) })
      const body = await response.json().catch(() => null)
      if (body?.service === 'face-off') return body
      fail(`${base} answered, but it is not the FACE-OFF game server (it is a plain website). Use the address of your deployed game server.`)
    } catch (error) {
      if (Date.now() > deadline) fail(`Cannot reach ${base} (${error.cause?.code || error.message}). Check the address, and that the service is deployed and running.`)
      if (attempt === 1 && waitMs > 30_000) console.log('  … waiting for the server (a free server that was asleep takes up to a minute)')
      await sleep(3000)
    }
  }
}
const health = await readHealth(90_000)
say(health.protocol === 2, `/health answers: game server, protocol ${health.protocol}, ${health.rooms} room(s) open`)
if (health.protocol !== 2) fail(`This server is protocol ${health.protocol}, but custom names need protocol 2. Upload the updated project to GitHub and redeploy on Render.`)

// 2. Two separate WebSocket connections, like two phones.
const connect = name => new Promise((resolve, reject) => {
  const ws = new WebSocket(wsUrl, origin ? { origin } : undefined)
  const inbox = []
  ws.on('message', data => inbox.push(JSON.parse(String(data))))
  ws.on('open', () => resolve({ name, ws, inbox }))
  ws.on('unexpected-response', (_req, res) => reject(new Error(`the server refused the connection (HTTP ${res.statusCode}). If you set ALLOWED_ORIGINS, it must include the website of your game.`)))
  ws.on('error', error => reject(error))
})
// A brand-new address can take a moment to be found by DNS; a refusal by the server is final.
const connectRetrying = async name => {
  for (let attempt = 1; ; attempt++) {
    try { return await connect(name) } catch (error) {
      if (error.message.startsWith('the server refused') || attempt >= 6) throw error
      await sleep(2500)
    }
  }
}
const next = async (client, type, test = () => true, ms = 15_000) => {
  const end = Date.now() + ms
  while (Date.now() < end) {
    const index = client.inbox.findIndex(m => m.type === type && test(m))
    if (index >= 0) return client.inbox.splice(index, 1)[0]
    await sleep(40)
  }
  throw new Error(`${client.name} never received “${type}”`)
}
const send = (client, message) => client.ws.send(JSON.stringify(message))

try {
  const [host, guest] = await Promise.all([connectRetrying('KABIN'), connectRetrying('SHARMI')])
  say(true, `two WebSocket connections open at ${wsUrl}`)

  const v = 2
  send(host, { type: 'create', v, character: 2, name: 'should-not-stick' })
  const welcome = await next(host, 'welcome')
  say(/^[A-HJ-NP-Z2-9]{5}$/.test(welcome.room.code), `KABIN created room ${welcome.room.code}`)

  send(guest, { type: 'join', v, code: welcome.room.code.toLowerCase(), character: 1, name: 'Anu' })
  await next(guest, 'welcome')
  const lobby = await next(host, 'room', m => m.room.players.length === 2)
  const names = lobby.room.players.map(p => p.name)
  say(names.includes('Anu') && names.includes('KABIN') && !names.includes('should-not-stick'), `host sees both names: ${names.join(' + ')}`)

  send(host, { type: 'start' })
  const [a, b] = await Promise.all([next(host, 'start'), next(guest, 'start')])
  say(a.seed === b.seed && a.match === b.match, `match started on both devices with the same course (seed ${a.seed})`)

  send(host, { type: 'progress', match: a.match, tick: 0, inputs: [[0, 'right']] })
  send(guest, { type: 'progress', match: b.match, tick: 0, inputs: [[0, 'jump']] })
  const hostSaw = await next(host, 'rival', m => m.inputs.length > 0)
  const guestSaw = await next(guest, 'rival', m => m.inputs.length > 0)
  say(hostSaw.inputs[0][1] === 'jump', 'KABIN’s device received Anu’s move (“jump”)')
  say(guestSaw.inputs[0][1] === 'right', 'Anu’s device received KABIN’s move (“right”)')

  send(guest, { type: 'leave' })
  const result = await next(host, 'result')
  say(result.result.winner === 2 && result.result.reason === 'left', 'when a player leaves, KABIN is declared the winner')
  say(result.result.racers.some(r => r.name === 'Anu') && result.result.racers.some(r => r.name === 'KABIN'), 'results carry the correct names')
  send(host, { type: 'leave' })
  await sleep(300)
  host.ws.close(); guest.ws.close()
  const after = await readHealth(30_000)
  say(after.rooms === health.rooms, 'the room was cleaned up after both players left')
} catch (error) {
  fail(error.message)
}

console.log(failed ? '\nFAILED' : '\nALL GOOD: online rooms work at this address.')
process.exit(failed ? 1 : 0)
