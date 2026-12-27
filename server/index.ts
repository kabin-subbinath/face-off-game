// Game server: serves the built game from dist/ and the multiplayer WebSocket
// on the same port, so one deployment is enough. Run: npx tsx server/index.ts
import { createServer } from 'node:http'
import type { IncomingMessage } from 'node:http'
import type { TLSSocket } from 'node:tls'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { WebSocketServer } from 'ws'
import type { WebSocket } from 'ws'
import { parseClientMessage, PROTOCOL } from '../src/online/protocol'
import { Rooms } from './rooms'
import type { Connection } from './rooms'

const PORT = Number(process.env.PORT) || 8787
const HOST = process.env.HOST || '0.0.0.0'
// Optional comma-separated list of web origins allowed to connect.
const ALLOWED = (process.env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim().replace(/\/$/, '').toLowerCase()).filter(Boolean)
// The built game is optional: without dist/ this is a backend-only server.
const root = process.env.DIST_DIR ? resolve(process.env.DIST_DIR) + sep : fileURLToPath(new URL('../dist/', import.meta.url))
const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp',
  '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.ico': 'image/x-icon',
}
const compressed = new Map<string, Buffer>()
const rooms = new Rooms()

const started = Date.now()
const CORS = { 'access-control-allow-origin': '*' }
const esc = (text: string) => text.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string))

// The address players type into the game, worked out from how the request arrived.
function publicAddress(request: IncomingMessage) {
  const first = (value: string | string[] | undefined) => String(Array.isArray(value) ? value[0] : value || '').split(',')[0].trim()
  const host = first(request.headers['x-forwarded-host']) || String(request.headers.host || 'localhost')
  const proto = first(request.headers['x-forwarded-proto']) || ((request.socket as TLSSocket).encrypted ? 'https' : 'http')
  return `${proto}://${host}`
}

function statusPage(request: IncomingMessage) {
  const address = publicAddress(request)
  const seconds = Math.round((Date.now() - started) / 1000)
  const up = seconds < 120 ? `${seconds} seconds` : `${Math.round(seconds / 60)} minutes`
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>FACE-OFF game server</title><style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#070b20;color:#e8eeff;font:16px/1.5 system-ui,sans-serif}
main{width:min(92vw,560px);padding:28px;border-radius:18px;background:#121a45;border:1px solid #3a4f9c}
h1{margin:0 0 4px;font-size:24px}.ok{color:#6dffb0}code,input{font:600 16px ui-monospace,monospace}
input{width:100%;box-sizing:border-box;margin:6px 0 14px;padding:12px;border-radius:10px;border:2px solid #ffcc15;background:#060b27;color:#ffe27a}
small{color:#9fb2e6}li{margin:4px 0}</style></head><body><main>
<h1><span class="ok">✔</span> FACE-OFF game server is running</h1>
<p>Online rooms are available. Rooms open now: <b>${rooms.size}</b> · running for ${up}.</p>
<p><b>Server address to enter in the game</b><br><small>Online multiplayer → Server settings → Server address</small></p>
<input readonly value="${esc(address)}" onclick="this.select()" aria-label="Server address">
<ol><li>Copy the address above exactly as shown.</li><li>Paste it into <b>Server address</b> in the game, on every device, then tap <b>Save &amp; test</b>.</li>
<li>Or open your game link with <code>?server=${esc(address)}</code> on the end.</li></ol>
<small>Health check: <a style="color:#8edcff" href="/health">/health</a> · protocol ${PROTOCOL} (supports custom names) · allowed websites: ${ALLOWED.length ? esc(ALLOWED.join(', ')) : 'any'}</small>
</main></body></html>`
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url || '/', 'http://localhost')
  if (url.pathname === '/health') {
    // Read by the game (from another website) to check this really is the game server.
    if (request.method === 'OPTIONS') return response.writeHead(204, { ...CORS, 'access-control-allow-methods': 'GET, OPTIONS' }).end()
    response.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store', ...CORS })
    return response.end(JSON.stringify({ ok: true, service: 'face-off', protocol: PROTOCOL, rooms: rooms.size }))
  }
  const showStatus = () => {
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' })
    response.end(request.method === 'HEAD' ? undefined : statusPage(request))
  }
  if (url.pathname === '/status') return showStatus()
  if (request.method !== 'GET' && request.method !== 'HEAD') return response.writeHead(405).end()
  try {
    const path = normalize(decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname))
    const file = join(root, path)
    if (!file.startsWith(root.endsWith(sep) ? root : root + sep)) return response.writeHead(403).end()
    let body: Buffer = await readFile(file)
    const headers: Record<string, string> = {
      'content-type': types[extname(file)] || 'application/octet-stream',
      'cache-control': extname(file) === '.html' ? 'no-cache' : 'public, max-age=3600',
      'x-content-type-options': 'nosniff',
    }
    // The single-file build is about 1.5 MB of text and compresses well.
    if (extname(file) === '.html' && /\bgzip\b/.test(String(request.headers['accept-encoding']))) {
      if (!compressed.has(file)) compressed.set(file, gzipSync(body))
      body = compressed.get(file)!
      headers['content-encoding'] = 'gzip'
    }
    response.writeHead(200, headers)
    response.end(request.method === 'HEAD' ? undefined : body)
  } catch {
    // Backend-only deployment: the front page is the status page.
    if (url.pathname === '/') return showStatus()
    response.writeHead(404, { 'content-type': 'text/plain' })
    response.end('Not found')
  }
})

const sockets = new WebSocketServer({ noServer: true, maxPayload: 4096 })
const alive = new WeakSet<WebSocket>()

server.on('upgrade', (request, socket, head) => {
  const path = new URL(request.url || '/', 'http://localhost').pathname
  const origin = String(request.headers.origin || '').replace(/\/$/, '')
  if (path !== '/ws' || (ALLOWED.length && !ALLOWED.includes(origin.toLowerCase()))) {
    if (path === '/ws') console.warn(`Refused a WebSocket from "${origin || 'no origin'}": it is not in ALLOWED_ORIGINS (${ALLOWED.join(', ')}).`)
    socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n')
    return socket.destroy()
  }
  sockets.handleUpgrade(request, socket, head, ws => sockets.emit('connection', ws, request))
})

sockets.on('connection', ws => {
  alive.add(ws)
  // Token bucket: play needs about 25 messages a second.
  let allowance = 120, checked = Date.now(), failedJoins = 0
  const connection: Connection = {
    send(message) {
      if (message.type === 'error' && message.code === 'no-room' && ++failedJoins > 12) return ws.close(1008, 'too many attempts')
      if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(message))
    },
    close: (code, reason) => ws.close(code, reason),
  }
  ws.on('pong', () => alive.add(ws))
  ws.on('message', (data, binary) => {
    const now = Date.now()
    allowance = Math.min(120, allowance + (now - checked) * 0.06)
    checked = now
    if (--allowance < 0) return ws.close(1008, 'too many messages')
    const message = binary ? null : parseClientMessage(data.toString())
    if (!message) return connection.send({ type: 'error', code: 'bad-request', message: 'Invalid message.' })
    try { rooms.receive(connection, message) } catch (error) {
      console.error('Message failed:', error)
      ws.close(1011, 'server error')
    }
  })
  ws.on('close', () => rooms.disconnect(connection))
  ws.on('error', () => ws.terminate())
})

// Drop dead connections (lost Wi-Fi never sends a close frame).
const heartbeat = setInterval(() => {
  for (const ws of sockets.clients) {
    if (!alive.has(ws)) { ws.terminate(); continue }
    alive.delete(ws)
    ws.ping()
  }
}, 5000)
const clock = setInterval(() => rooms.tick(), 250)

server.listen(PORT, HOST, () => {
  console.log(`FACE-OFF server on http://${HOST}:${PORT}  (WebSocket path /ws)`)
  const external = process.env.RENDER_EXTERNAL_URL
  if (external) console.log(`Public address: ${external}  <- enter this in the game under Server settings`)
  console.log(`Allowed websites: ${ALLOWED.length ? ALLOWED.join(', ') : 'any'}`)
  console.log(`Game files: ${existsSync(join(root, 'index.html')) ? 'serving dist/' : 'none (backend-only mode)'}. Status page: /status`)
})

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    clearInterval(heartbeat)
    clearInterval(clock)
    for (const ws of sockets.clients) ws.close(1012, 'server restarting')
    server.close(() => process.exit(0))
    setTimeout(() => process.exit(0), 1000).unref()
  })
}
