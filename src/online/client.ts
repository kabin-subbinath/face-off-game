// Connection to the game server: room requests, heartbeats and automatic
// reconnection. React reads it with useSyncExternalStore.
import type { Player } from '../game/session'
import { labelFor } from '../game/names'
import { OnlineMatch } from './match'
import { GRACE_SECONDS, PROTOCOL } from './protocol'
import type { ClientMessage, ErrorCode, Result, RoomView, ServerMessage } from './protocol'
import { hostOf, httpBase, isLocalHost, reach } from './reach'
import type { Reach } from './reach'

export type Link = 'idle' | 'connecting' | 'online' | 'reconnecting' | 'failed'
export type OnlineState = {
  link: Link
  latency: number | null
  you: Player | null
  room: RoomView | null
  match: OnlineMatch | null
  lastResult: Result | null
  error: { code: ErrorCode | 'network'; message: string } | null
}

const idle: OnlineState = { link: 'idle', latency: null, you: null, room: null, match: null, lastResult: null, error: null }
// sessionStorage only remembers this tab's seat so a reload can reconnect.
// All game state comes from the server.
const KEY = 'face-off.online-seat'
type Seat = { code: string; token: string }

function readSeat(): Seat | null {
  try { return JSON.parse(sessionStorage.getItem(KEY) || 'null') } catch { return null }
}

const URL_KEY = 'face-off.server-url'

// Accepts "name.onrender.com", "https://name.onrender.com", "ws://192.168.1.20:8787", ...
// Returns the WebSocket address, or null when the text is not an address.
export function normalizeServerUrl(value: string): string | null {
  let text = value.trim()
  // An address never contains spaces; browsers would quietly turn them into %20.
  if (!text || /\s/.test(text)) return null
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(text)) {
    // No scheme typed: local addresses use ws, public ones use wss.
    const host = text.split('/')[0].replace(/:\d+$/, '')
    text = (isLocalHost(host) ? 'ws://' : 'wss://') + text
  }
  let url: URL
  try { url = new URL(text) } catch { return null }
  if (!url.hostname || !['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol)) return null
  if (!/^[a-z0-9.-]+$/i.test(url.hostname) && !url.hostname.startsWith('[')) return null
  // Browsers block ws:// from https pages, so remote servers use wss://.
  const secure = url.protocol === 'https:' || url.protocol === 'wss:' ||
    (location.protocol === 'https:' && !isLocalHost(url.hostname))
  url.protocol = secure ? 'wss:' : 'ws:'
  const path = url.pathname.replace(/\/+$/, '')
  url.pathname = path.endsWith('/ws') ? path : path + '/ws'
  url.search = ''
  url.hash = ''
  return url.toString()
}

function readSavedUrl(): string | null {
  try { return normalizeServerUrl(localStorage.getItem(URL_KEY) || '') } catch { return null }
}
function storeSavedUrl(url: string) {
  try { localStorage.setItem(URL_KEY, url) } catch { /* storage can be disabled */ }
}

// An address the player or the build chose on purpose, if there is one.
function chosenUrl(): string | null {
  const configured = import.meta.env.VITE_SERVER_URL?.trim()
  return readSavedUrl() ?? (configured ? normalizeServerUrl(configured) : null)
}

// Where to look. A chosen address is used on its own, so any problem is
// reported about that address. With nothing chosen, the usual places are tried.
export function serverCandidates(): string[] {
  const chosen = chosenUrl()
  if (chosen) return [chosen]
  const urls: string[] = []
  const { protocol, hostname, host } = location
  // Testing locally or on the same Wi-Fi: the game server listens on 8787.
  if (isLocalHost(hostname)) urls.push(`ws://${hostname}:8787/ws`)
  if (protocol === 'http:' || protocol === 'https:') urls.push(`${protocol === 'https:' ? 'wss' : 'ws'}://${host}/ws`)
  return urls
}

function noServerMessage(failure: Reach | null) {
  if (failure && !failure.ok && failure.kind !== 'website') return failure.message
  if (isLocalHost(location.hostname)) {
    return 'No game server found on this computer. Start it with “npx tsx server/index.ts”, or enter your server address below.'
  }
  return `No game server found. This page (${location.host}) is only a website, and websites cannot run online rooms. Deploy the FACE-OFF game server (see DEPLOY.md), then enter its address below.`
}

function refusedMessage(url: string) {
  return `${hostOf(url)} is running but refused the online connection. If you set ALLOWED_ORIGINS on the server, it must include ${location.origin}.`
}

function openOnce(url: string, ms: number): Promise<boolean> {
  return new Promise(resolve => {
    let socket: WebSocket
    try { socket = new WebSocket(url) } catch { resolve(false); return }
    const finish = (ok: boolean) => {
      clearTimeout(timer)
      socket.onopen = socket.onclose = socket.onerror = null
      socket.close()
      resolve(ok)
    }
    const timer = setTimeout(() => finish(false), ms)
    socket.onopen = () => finish(true)
    socket.onclose = () => finish(false)
    socket.onerror = () => finish(false)
  })
}

class OnlineClient {
  private state = idle
  private listeners = new Set<() => void>()
  private socket: WebSocket | null = null
  private target: string | null = null
  private opened = false
  private gen = 0 // bumps whenever the connection is dropped, cancelling any attempt in flight
  private request: ClientMessage | null = null
  private seat = readSeat()
  private retries = 0
  private lostAt = 0
  private heard = 0
  private timers: number[] = []
  private retry = 0

  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }
  get = () => this.state
  hasSeat() { return !!this.seat }

  private set(patch: Partial<OnlineState>) {
    this.state = { ...this.state, ...patch }
    this.listeners.forEach(f => f())
  }

  private forget() {
    this.seat = null
    this.lostAt = this.retries = 0
    try { sessionStorage.removeItem(KEY) } catch { /* storage can be disabled */ }
  }

  // The address in use, as the player would type it.
  serverTarget() { return httpBase(this.target ?? serverCandidates()[0] ?? '') }
  // What the player typed earlier ('' when using automatic detection).
  savedServerAddress() {
    const url = readSavedUrl()
    return url ? httpBase(url) : ''
  }

  // Save a server address typed by the player ('' clears it). Returns the
  // normalized address, '' when cleared, or null when it cannot be understood.
  setServerUrl(value: string): string | null {
    if (!value.trim()) {
      try { localStorage.removeItem(URL_KEY) } catch { /* ignore */ }
      this.target = null
      if (this.state.link === 'failed') this.set({ link: 'idle', error: null })
      return ''
    }
    const url = normalizeServerUrl(value)
    if (!url) return null
    storeSavedUrl(url)
    this.target = url
    if (this.state.link === 'failed') this.set({ link: 'idle', error: null })
    return url
  }

  // A link like https://your-game/?server=https://name.onrender.com sets up
  // whichever device opens it, with nothing to type and no rebuild.
  adoptLink() {
    try {
      const params = new URLSearchParams(location.search)
      const value = params.get('server')
      if (value === null) return
      this.setServerUrl(value)
      params.delete('server')
      const query = params.toString()
      history.replaceState(null, '', location.pathname + (query ? `?${query}` : '') + location.hash)
    } catch { /* a link that cannot be read is simply ignored */ }
  }

  // Finds a working game server, or explains why not. Does not join a room.
  private async locate(cancelled: () => boolean, patient: boolean): Promise<{ url: string } | { message: string }> {
    const urls = serverCandidates()
    if (!urls.length) return { message: 'Online play is not available when the game is opened as a file. Open it from a web address.' }
    const chosen = chosenUrl() !== null
    let failure: Reach | null = null
    for (const url of urls) {
      this.target = url
      // A chosen address may be a free server that is asleep: wait for it.
      // Guesses and reconnects must not keep the player waiting.
      const found = await reach(url, chosen && patient ? 75_000 : chosen ? 12_000 : 4_000, cancelled)
      if (cancelled()) return { message: '' }
      if (found.ok) return { url }
      failure = found
      if (chosen) return { message: found.message }
    }
    return { message: noServerMessage(failure) }
  }

  // The Server settings box: is the address right, and does it accept rooms?
  async check(): Promise<{ ok: boolean; message: string }> {
    const found = await this.locate(() => false, true)
    if (!('url' in found)) return { ok: false, message: found.message }
    return (await openOnce(found.url, 12_000))
      ? { ok: true, message: `Connected to ${hostOf(found.url)}. Now tap Create room or Join room.` }
      : { ok: false, message: refusedMessage(found.url) }
  }

  create(character: Player, name?: string) {
    this.ask({ type: 'create', v: PROTOCOL, character, ...(character === 1 ? { name: labelFor(1, name) } : {}) })
  }
  join(code: string, character: Player, name?: string) {
    this.ask({ type: 'join', v: PROTOCOL, code, character, ...(character === 1 ? { name: labelFor(1, name) } : {}) })
  }
  start() { this.send({ type: 'start' }) }
  rematch() { this.send({ type: 'rematch' }) }
  closeResults() { this.set({ match: null }) }
  clearError() { if (this.state.error) this.set({ error: null }) }

  // After a page reload, take the same seat back.
  resume() {
    if (!this.seat || this.socket || this.retry) return
    this.set({ link: 'reconnecting', error: null })
    this.open()
  }

  leave() {
    this.send({ type: 'leave' })
    this.forget()
    this.request = null
    this.drop()
    this.set(idle)
  }

  private ask(request: ClientMessage) {
    this.forget()
    this.drop()
    this.request = request
    this.set({ ...idle, link: 'connecting' })
    this.open()
  }

  private send(message: ClientMessage) {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message))
  }

  private teardown() {
    this.timers.forEach(t => clearTimeout(t))
    this.timers = []
    const socket = this.socket
    this.socket = null
    if (!socket) return
    socket.onopen = socket.onmessage = socket.onclose = null
    socket.close()
  }

  private drop() {
    this.gen++
    this.teardown()
    clearTimeout(this.retry)
    this.retry = 0
  }

  private open() {
    this.drop()
    void this.attempt(this.gen)
  }

  private async attempt(gen: number) {
    const found = await this.locate(() => gen !== this.gen, !this.seat)
    if (gen !== this.gen) return
    if ('url' in found) this.connect(found.url)
    else this.lost(1006, found.message)
  }

  // Only called for an address that has already answered as the game server.
  private connect(url: string) {
    let socket: WebSocket
    try { socket = new WebSocket(url) } catch { this.lost(1006, refusedMessage(url)); return }
    this.socket = socket
    this.opened = false
    this.timers.push(window.setTimeout(() => { if (!this.opened) this.lost(1006, refusedMessage(url)) }, 15_000))
    socket.onopen = () => {
      this.opened = true
      this.timers.forEach(t => clearTimeout(t))
      this.heard = performance.now()
      this.timers = [window.setInterval(() => {
        // Mid-race, silence means the network dropped: notice it quickly.
        const racing = this.state.match?.phase === 'running'
        if (performance.now() - this.heard > (racing ? 4000 : 9000)) return this.lost(1006)
        this.send({ type: 'ping', at: performance.now() })
      }, 1000)]
      const first = this.request ?? (this.seat ? { type: 'resume', v: PROTOCOL, ...this.seat } as const : null)
      this.request = null
      if (first) this.send(first)
      this.send({ type: 'ping', at: performance.now() })
    }
    socket.onmessage = event => {
      this.heard = performance.now()
      this.handle(JSON.parse(event.data) as ServerMessage)
    }
    socket.onclose = event => {
      if (this.opened) this.lost(event.code)
      else this.lost(1006, refusedMessage(url))
    }
  }

  private lost(code: number, message = `Can’t reach the game server${this.target ? ` at ${hostOf(this.target)}` : ''}. Check your connection and try again.`) {
    this.drop()
    this.request = null
    if (code === 4001) {
      this.forget()
      this.set({ ...idle, error: { code: 'busy', message: 'This seat was opened in another tab.' } })
      return
    }
    if (!this.seat) {
      this.set({ ...idle, link: 'failed', error: { code: 'network', message } })
      return
    }
    this.lostAt ||= Date.now()
    if (Date.now() - this.lostAt > (GRACE_SECONDS + 5) * 1000) {
      this.forget()
      this.set({ ...idle, link: 'failed', error: { code: 'network', message: 'Connection lost, and your seat has expired.' } })
      return
    }
    this.state.match?.pause('self')
    this.set({ link: 'reconnecting', latency: null })
    this.retry = window.setTimeout(() => { this.retry = 0; this.open() }, Math.min(4000, 500 * 2 ** this.retries++))
  }

  private handle(message: ServerMessage) {
    const { match } = this.state
    const current = match && 'match' in message && match.id === message.match
    switch (message.type) {
      case 'welcome':
        this.seat = { code: message.room.code, token: message.token }
        try { sessionStorage.setItem(KEY, JSON.stringify(this.seat)) } catch { /* reload will not reconnect */ }
        this.lostAt = this.retries = 0
        this.set({ link: 'online', you: message.you, room: message.room, error: null })
        break
      case 'room':
        this.set({ room: message.room, error: null })
        break
      case 'start':
        this.set({ match: new OnlineMatch(message.match, message.seed, this.state.you!, m => this.send(m), message.names), lastResult: null, error: null })
        break
      case 'rival':
        if (current) match.receiveRival(message.tick, message.inputs)
        break
      case 'hold':
        if (current) match.pause('rival')
        break
      case 'go':
        if (current) match.resume(message.delay)
        break
      case 'sync': {
        const race = current ? match : new OnlineMatch(message.match, message.seed, this.state.you!, m => this.send(m), message.names)
        race.sync(message)
        this.set({ match: race })
        break
      }
      case 'result':
        if (current) match.finish(message.result)
        this.set({ lastResult: message.result })
        break
      case 'error':
        if (message.code === 'expired') {
          this.forget()
          this.drop()
          this.set({ ...idle, error: message })
        } else if (!this.state.room) {
          this.drop()
          this.set({ ...idle, error: message })
        } else this.set({ error: message })
        break
      case 'pong':
        this.set({ latency: Math.round(performance.now() - message.at) })
    }
  }
}

export const online = new OnlineClient()
// Read a setup link (…/?server=https://name.onrender.com) before anything is drawn.
online.adoptLink()
