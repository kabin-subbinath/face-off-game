import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import WebSocket from 'ws'
import { Rooms } from '../server/rooms'
import type { Connection } from '../server/rooms'
import { isRoomCode, PROTOCOL } from '../src/online/protocol'
import type { ClientMessage, Input, ServerMessage } from '../src/online/protocol'
import { Replay } from '../src/online/replay'
import type { Player } from '../src/game/session'

const port = 8900 + Math.floor(Math.random() * 500)
const url = `ws://127.0.0.1:${port}/ws`
let server: ChildProcess

before(async () => {
  server = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], { env: { ...process.env, PORT: String(port) } })
  await new Promise<void>((resolve, reject) => {
    server.stdout!.on('data', d => { if (String(d).includes('FACE-OFF server')) resolve() })
    server.stderr!.on('data', d => process.stderr.write(d))
    server.on('exit', code => reject(new Error('server exited ' + code)))
  })
})
after(() => { server.kill() })

const wait = (ms: number) => new Promise(r => setTimeout(r, ms))

// Follows the coin trail and jumps or slides, so it survives far past the opening.
function autopilot(replay: Replay, memo: { handled: number }) {
  const r = replay.runner
  const target = r.track.items.find(o => o.at > r.distance && o.at > memo.handled && o.kind !== 'coin' && !['magnet', 'shield', 'boost', 'double', 'slow'].includes(o.kind))
  if (!target || target.at >= r.distance + 15) return null
  const trail = r.track.items.find(o => o.kind === 'coin' && o.at === target.at)
  if (!trail) return null
  if (r.lane !== trail.lane) return r.lane > trail.lane ? 'left' : 'right'
  if ((target.at - r.distance) / r.speed >= 0.38) return null
  const hazard = r.track.items.find(o => o.at === target.at && o.kind !== 'coin' && o.lane === trail.lane)
  memo.handled = target.at
  return hazard ? (hazard.kind === 'gate' ? 'slide' : 'jump') : null
}

class Client {
  inbox: ServerMessage[] = []
  closed: number | null = null
  ws = new WebSocket(url)
  token = ''
  code = ''
  you: Player = 1
  private waiting: (() => void)[] = []
  private timer?: NodeJS.Timeout
  replay?: Replay

  constructor() {
    this.ws.on('message', data => {
      const message = JSON.parse(String(data)) as ServerMessage
      if (message.type === 'welcome') { this.token = message.token; this.code = message.room.code; this.you = message.you }
      this.inbox.push(message)
      this.waiting.splice(0).forEach(f => f())
    })
    this.ws.on('close', code => { this.closed = code; this.waiting.splice(0).forEach(f => f()) })
  }

  ready() { return new Promise<this>(r => this.ws.readyState === 1 ? r(this) : this.ws.once('open', () => r(this))) }
  send(message: ClientMessage | object) { this.ws.send(JSON.stringify(message)) }

  async next<T extends ServerMessage['type']>(type: T, ok: (m: Extract<ServerMessage, { type: T }>) => boolean = () => true) {
    const deadline = Date.now() + 20000
    for (;;) {
      const index = this.inbox.findIndex(m => m.type === type && ok(m as Extract<ServerMessage, { type: T }>))
      if (index >= 0) return this.inbox.splice(index, 1)[0] as Extract<ServerMessage, { type: T }>
      if (Date.now() > deadline || this.closed !== null) throw new Error(`no ${type}; got ${this.inbox.map(m => m.type)} closed ${this.closed}`)
      await new Promise<void>(r => { this.waiting.push(r); setTimeout(r, 250) })
    }
  }

  // Plays in real time, like the browser: local simulation plus timestamped inputs.
  play(match: number, seed: number, skilled: boolean) {
    const replay = this.replay = new Replay(this.you, seed)
    const begin = Date.now() + 2760
    const memo = { handled: 0 }
    this.timer = setInterval(() => {
      const target = Math.floor((Date.now() - begin) * 0.12)
      const inputs: Input[] = []
      while (replay.tick < target && !replay.runner.dead) {
        const move = skilled ? autopilot(replay, memo) : null
        if (move) inputs.push(replay.press(move))
        replay.step()
      }
      if (this.ws.readyState === 1) this.send({ type: 'progress', match, tick: replay.tick, inputs })
    }, 50)
  }

  stop() { clearInterval(this.timer) }
  close() { this.stop(); this.ws.close() }
}

const connect = () => new Client().ready()
const v = PROTOCOL

async function pair() {
  const host = await connect(), guest = await connect()
  host.send({ type: 'create', v, character: 2 })
  const { room } = await host.next('welcome')
  guest.send({ type: 'join', v, code: room.code.toLowerCase(), character: 1 })
  await guest.next('welcome')
  await host.next('room', m => m.room.players.length === 2)
  return { host, guest, code: room.code }
}

test('rooms: unique codes, validation errors and host-only start', async () => {
  const a = await connect(), b = await connect()
  a.send({ type: 'create', v, character: 1 })
  b.send({ type: 'create', v, character: 1 })
  const codes = [(await a.next('welcome')).room.code, (await b.next('welcome')).room.code]
  assert.ok(codes.every(isRoomCode))
  assert.notEqual(codes[0], codes[1])

  const c = await connect()
  c.send({ type: 'join', v, code: 'ZZZZZ', character: 2 })
  assert.equal((await c.next('error')).code, 'no-room')
  c.send({ type: 'join', v, code: codes[0], character: 1 })
  assert.match((await c.next('error')).message, /girl|already chosen/i)
  c.send({ type: 'join', v, code: codes[0], character: 7 })
  assert.equal((await c.next('error')).code, 'bad-request')
  c.send({ type: 'join', v, code: codes[0], character: 2 })
  await c.next('welcome')
  c.send({ type: 'start' })
  assert.equal((await c.next('error')).code, 'not-host')
  c.send({ type: 'create', v, character: 2 })
  assert.equal((await c.next('error')).code, 'busy')

  const d = await connect()
  d.send({ type: 'join', v, code: codes[0], character: 2 })
  assert.equal((await d.next('error')).code, 'full')
  b.send({ type: 'start' })
  assert.equal((await b.next('error')).code, 'not-ready')
  for (const client of [a, b, c, d]) client.send({ type: 'leave' })
  await wait(100)
  const health = await (await fetch(`http://127.0.0.1:${port}/health`)).json()
  assert.equal(health.rooms, 0, 'rooms are deleted once everyone leaves')
  for (const client of [a, b, c, d]) client.close()
})

test('two clients race: relayed inputs, same seed, identical results, rematch', async () => {
  const { host, guest } = await pair()
  host.send({ type: 'start' })
  const starts = [await host.next('start'), await guest.next('start')]
  assert.equal(starts[0].seed, starts[1].seed)
  host.play(starts[0].match, starts[0].seed, true)
  guest.play(starts[1].match, starts[1].seed, false)

  const relayed = await guest.next('rival', m => m.inputs.length > 0)
  assert.equal(relayed.match, starts[0].match)
  const [a, b] = [await host.next('result'), await guest.next('result')]
  host.stop(); guest.stop()
  assert.deepEqual(a.result, b.result)
  assert.equal(a.result.winner, 2, 'the runner who kept dodging wins')
  assert.equal(a.result.reason, 'crash')
  const loser = a.result.racers.find(r => r.character === 1)!
  assert.equal(loser.distance, Math.floor(guest.replay!.runner.distance))
  assert.equal(loser.score, guest.replay!.runner.score)
  assert.equal(a.result.racers.find(r => r.character === 2)!.score, host.replay!.scoreAt(guest.replay!.diedAt!))

  host.send({ type: 'rematch' })
  await guest.next('room', m => m.room.players.some(p => p.character === 2 && p.rematch))
  guest.send({ type: 'rematch' })
  const again = await host.next('start')
  assert.ok(again.match > starts[0].match)
  assert.notEqual(again.seed, starts[0].seed)
  host.close(); guest.close()
})

test('custom names cross real WebSockets: Mamitha by default, Priya by choice, KABIN fixed', async () => {
  const host = await connect(), guest = await connect(), extra = await connect()
  host.send({ type: 'create', v, character: 2 })
  const { room } = await host.next('welcome')
  // Omitted name defaults to Mamitha.
  assert.equal(room.players[0].character, 2)
  guest.send({ type: 'join', v, code: room.code, character: 1, name: 'Priya' })
  await guest.next('welcome')
  await host.next('room', m => m.room.players.length === 2)
  // A spectator cannot enter a full room; a bad name gets a clear server error.
  extra.send({ type: 'join', v, code: room.code, character: 2 })
  assert.equal((await extra.next('error')).code, 'full')
  host.send({ type: 'start' })
  const [s1, s2] = await Promise.all([host.next('start'), guest.next('start')])
  assert.deepEqual(s1.names, { 1: 'Priya', 2: 'KABIN' })
  assert.deepEqual(s2.names, s1.names)
  host.send({ type: 'leave' })
  const [r1, r2] = await Promise.all([host.next('result'), guest.next('result')])
  assert.equal(r1.result.winner, 1) // Priya survives because KABIN left
  assert.equal(r1.result.racers.find(r => r.character === 1)?.name, 'Priya')
  assert.deepEqual(r1.result, r2.result)

  const h2 = await connect(), g2 = await connect()
  h2.send({ type: 'create', v, character: 1 }) // no name supplied -> Mamitha
  const w2 = await h2.next('welcome')
  assert.equal(w2.room.players[0].name, 'Mamitha')
  for (const bad of ['', '   ', '💥💥', 'KABIN']) {
    g2.send({ type: 'join', v, code: w2.room.code, character: 1, name: bad })
    assert.equal((await g2.next('error')).code, 'bad-request')
  }
  for (const client of [host, guest, extra, h2, g2]) client.close()
})

test('reconnect pauses both, restores authoritative state; duplicate sessions are replaced; leaving forfeits', async () => {
  const { host, guest, code } = await pair()
  host.send({ type: 'start' })
  const start = await host.next('start')
  await guest.next('start')
  host.play(start.match, start.seed, true)
  guest.play(start.match, start.seed, true)
  await wait(3600)
  guest.stop()
  guest.ws.terminate()
  const hold = await host.next('hold')
  assert.equal(hold.seconds, 30)
  host.stop()

  const back = await connect()
  back.send({ type: 'resume', v, code, token: guest.token })
  await back.next('welcome')
  const sync = await back.next('sync')
  assert.equal(sync.held, false)
  assert.equal(sync.seed, start.seed)
  const mine = sync.runners.find(r => r.character === 1)!
  assert.ok(mine.tick > 0 && mine.tick <= guest.replay!.tick)
  await host.next('go')

  const copy = await connect()
  copy.send({ type: 'resume', v, code, token: guest.token })
  await copy.next('welcome')
  await wait(100)
  assert.equal(back.closed, 4001, 'the older connection is closed')

  copy.send({ type: 'leave' })
  const result = await host.next('result')
  assert.equal(result.result.winner, 2)
  assert.equal(result.result.reason, 'left')
  const alone = await host.next('room', m => m.room.players.length === 1)
  assert.equal(alone.room.stage, 'over')

  const stranger = await connect()
  stranger.send({ type: 'resume', v, code, token: 'not-a-real-token' })
  assert.equal((await stranger.next('error')).code, 'expired')
  for (const client of [host, back, copy, stranger]) client.close()
})

test('message floods are cut off and files outside dist are not served', async () => {
  const flooder = await connect()
  for (let i = 0; i < 400; i++) flooder.send({ type: 'ping', at: i })
  await wait(300)
  assert.equal(flooder.closed, 1008)
  for (const path of ['/..%2fpackage.json', '/%2e%2e/package.json', '/assets/..%2f..%2fserver%2findex.ts']) {
    const response = await fetch(`http://127.0.0.1:${port}${path}`)
    assert.ok([403, 404].includes(response.status), `${path} gave ${response.status}`)
  }
})

test('seat expires after 30 s, frozen tabs keep running, idle rooms close', () => {
  let time = 1_000_000
  const rooms = new Rooms(() => time)
  const join = () => {
    const inbox: ServerMessage[] = []
    const connection: Connection = { send: m => inbox.push(m), close: () => {} }
    return { inbox, connection, last: <T extends ServerMessage['type']>(type: T) => [...inbox].reverse().find(m => m.type === type) as Extract<ServerMessage, { type: T }> | undefined }
  }
  const a = join(), b = join()
  rooms.receive(a.connection, { type: 'create', v, character: 1 })
  const code = a.last('welcome')!.room.code
  rooms.receive(b.connection, { type: 'join', v, code, character: 2 })
  rooms.receive(a.connection, { type: 'start' })

  // Both stay connected (pings) but neither plays, like two hidden tabs: the
  // server advances them, and they crash at the barrier on the same tick.
  for (let second = 0; second < 16; second++) {
    time += 1000
    for (const client of [a, b]) rooms.receive(client.connection, { type: 'ping', at: 0 })
    rooms.tick()
  }
  assert.equal(a.last('result')!.result.winner, null)

  rooms.receive(a.connection, { type: 'rematch' })
  rooms.receive(b.connection, { type: 'rematch' })
  const match = a.last('start')!.match
  time += 3_000
  rooms.disconnect(b.connection)
  assert.ok(a.last('hold'))
  // A jump pressed just before the hold notice arrived still counts, but the
  // frozen clock stops the connected player from running on.
  rooms.receive(a.connection, { type: 'progress', match, tick: 20, inputs: [[10, 'jump']] })
  rooms.receive(a.connection, { type: 'progress', match, tick: 100_000, inputs: [] })
  const corrected = a.last('sync')!.runners.find(r => r.character === 1)!
  assert.deepEqual(corrected.inputs, [[10, 'jump']])
  assert.ok(corrected.tick < 250, `held runner advanced to ${corrected.tick}`)
  time += 29_000
  rooms.tick()
  assert.equal(a.last('result')!.match, match - 1, 'still waiting inside the grace period')
  time += 2_000
  rooms.tick()
  assert.equal(a.last('result')!.result.reason, 'timeout')
  assert.equal(a.last('result')!.result.winner, 1)
  assert.equal(a.last('result')!.result.racers.find(r => r.character === 2)!.distance, 0, 'the player who left is not run onward')

  time += 31 * 60_000
  rooms.tick()
  assert.equal(a.last('error')!.code, 'expired')
  assert.equal(rooms.size, 0)
})

test('a silently dropped network pauses the race instead of crashing that runner', () => {
  let time = 5_000_000
  const rooms = new Rooms(() => time)
  const inboxes: ServerMessage[][] = [[], []]
  let closed = 0
  const [a, b] = inboxes.map((inbox, i): Connection => ({ send: m => inbox.push(m), close: code => { closed = code + i } }))
  rooms.receive(a, { type: 'create', v, character: 1 })
  const code = (inboxes[0].find(m => m.type === 'welcome') as Extract<ServerMessage, { type: 'welcome' }>).room.code
  rooms.receive(b, { type: 'join', v, code, character: 2 })
  rooms.receive(a, { type: 'start' })
  // The second player goes completely quiet; the first keeps pinging.
  for (let ms = 0; ms < 8000; ms += 250) {
    time += 250
    rooms.receive(a, { type: 'ping', at: 0 })
    rooms.tick()
  }
  assert.equal(closed, 4001, 'the silent socket (index 1) is closed with 4000')
  assert.ok(inboxes[0].some(m => m.type === 'hold'))
  assert.ok(!inboxes[0].some(m => m.type === 'result'), 'nobody is crashed by the drop')
})

async function launch(env: Record<string, string>) {
  const p = 9300 + Math.floor(Math.random() * 600)
  const child = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], { env: { ...process.env, PORT: String(p), ...env } })
  let log = ''
  child.stderr!.on('data', d => { log += d })
  await new Promise<void>((resolve, reject) => {
    child.stdout!.on('data', d => { log += d; if (String(d).includes('Game files:')) resolve() })
    child.on('exit', code => reject(new Error('server exited ' + code + log)))
  })
  return { port: p, child, log: () => log }
}

test('health identifies the game server; status page and backend-only mode help beginners', async () => {
  const base = `http://127.0.0.1:${port}`
  const response = await fetch(`${base}/health`)
  const health = await response.json()
  assert.equal(health.ok, true)
  assert.equal(health.service, 'face-off', 'the game uses this to tell the server from a plain website')
  assert.equal(health.protocol, PROTOCOL)
  assert.equal(response.headers.get('access-control-allow-origin'), '*', 'readable from the game page on another website')

  // The status page shows the exact address to type, even behind a proxy such as Render's.
  const page = await (await fetch(`${base}/status`, { headers: { 'x-forwarded-proto': 'https', 'x-forwarded-host': 'my-game.onrender.com' } })).text()
  assert.match(page, /game server is running/)
  assert.match(page, /value="https:\/\/my-game\.onrender\.com"/)
  const hostile = await (await fetch(`${base}/status`, { headers: { 'x-forwarded-host': '"><script>alert(1)</script>' } })).text()
  assert.ok(!hostile.includes('<script>alert(1)'), 'request headers are escaped')

  // A deployment without the built game (the recommended Render setup).
  const backend = await launch({ DIST_DIR: '/nonexistent-dist' })
  try {
    assert.match(backend.log(), /backend-only mode/)
    const front = await fetch(`http://127.0.0.1:${backend.port}/`)
    assert.equal(front.status, 200)
    assert.match(await front.text(), /game server is running/)
    assert.equal((await fetch(`http://127.0.0.1:${backend.port}/nothing`)).status, 404)
    // ...and it still runs real rooms.
    const client = await new Promise<WebSocket>(r => { const ws = new WebSocket(`ws://127.0.0.1:${backend.port}/ws`); ws.on('open', () => r(ws)) })
    client.send(JSON.stringify({ type: 'create', v: PROTOCOL, character: 2 }))
    const reply: ServerMessage = await new Promise(r => client.once('message', d => r(JSON.parse(String(d)))))
    assert.equal(reply.type, 'welcome')
    assert.match((reply as Extract<ServerMessage, { type: 'welcome' }>).room.code, /^[A-HJ-NP-Z2-9]{5}$/)
    client.close()
  } finally { backend.child.kill() }
})

test('ALLOWED_ORIGINS admits listed websites only, ignoring case and a trailing slash', async () => {
  const guarded = await launch({ ALLOWED_ORIGINS: 'https://My-Game.example/, https://other.example' })
  try {
    const attempt = (origin: string) => new Promise<string>(resolve => {
      const ws = new WebSocket(`ws://127.0.0.1:${guarded.port}/ws`, { origin })
      ws.on('open', () => { ws.close(); resolve('open') })
      ws.on('unexpected-response', (_req, res) => resolve(`http ${res.statusCode}`))
      ws.on('error', () => {})
    })
    assert.equal(await attempt('https://my-game.example'), 'open')
    assert.equal(await attempt('https://other.example'), 'open')
    assert.equal(await attempt('https://evil.example'), 'http 403')
    assert.match(guarded.log(), /Refused a WebSocket from "https:\/\/evil\.example"/, 'the server log says why, for the owner')
    // The health check stays open: the game can still tell "refused" from "not a game server".
    assert.equal((await (await fetch(`http://127.0.0.1:${guarded.port}/health`)).json()).service, 'face-off')
  } finally { guarded.child.kill() }
})
