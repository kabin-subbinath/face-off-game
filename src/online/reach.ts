// Before connecting, check that an address really is the FACE-OFF game server,
// and say in plain words what is wrong when it is not.
//
// The classic beginner mistake is pointing the game at the website that hosts
// it. A static website cannot run online rooms, so a WebSocket to it can never
// work. Asking the address for /health first tells the two cases apart, and
// also lets a sleeping free server wake up before we try to connect.

export type Reach =
  | { ok: true }
  | { ok: false; kind: 'website' | 'unreachable' | 'insecure' | 'unreadable'; message: string }

const sleep = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))
const loopback = (host: string) => host === 'localhost' || host === '[::1]' || host === '::1' || /^127\./.test(host)

// This computer, or a private home/office network address.
export function isLocalHost(host: string) {
  const h = host.toLowerCase().replace(/^\[|\]$/g, '')
  return h === 'localhost' || h.endsWith('.local') || h === '127.0.0.1' || h === '::1' ||
    /^10\./.test(h) || /^192\.168\./.test(h) || /^172\.(1[6-9]|2[0-9]|3[01])\./.test(h)
}

// "wss://name.onrender.com/ws" -> "https://name.onrender.com"
export const httpBase = (ws: string) => ws.replace(/^ws/, 'http').replace(/\/ws$/, '')
export const hostOf = (ws: string) => {
  try { return new URL(httpBase(ws)).host } catch { return ws }
}

type Seen = 'game' | 'website' | 'unreadable' | 'down'

async function get(url: string, mode: RequestMode, ms: number): Promise<Response | null> {
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), ms)
  try { return await fetch(url, { mode, cache: 'no-store', signal: abort.signal }) } catch { return null } finally { clearTimeout(timer) }
}

async function look(base: string, ms: number): Promise<{ seen: Seen; quick: boolean }> {
  const started = Date.now()
  const readable = await get(base + '/health', 'cors', ms)
  if (readable) {
    const body = await readable.json().catch(() => null)
    return { seen: body?.service === 'face-off' ? 'game' : 'website', quick: false }
  }
  // Not readable: either nothing is there, or some other site answered without
  // permission headers (or a sleeping server is showing its loading page).
  const opaque = await get(base + '/health', 'no-cors', 4000)
  return { seen: opaque ? 'unreadable' : 'down', quick: Date.now() - started < 3000 }
}

// Waits up to `budgetMs` for the game server at this address to answer.
export async function reach(ws: string, budgetMs: number, cancelled: () => boolean): Promise<Reach> {
  let url: URL
  try { url = new URL(httpBase(ws)) } catch { return { ok: false, kind: 'unreachable', message: `“${ws}” is not a valid address.` } }
  const host = url.host
  if (location.protocol === 'https:' && url.protocol === 'http:' && !loopback(url.hostname)) {
    return {
      ok: false, kind: 'insecure',
      message: `This page uses https, so the browser blocks the plain-http address ${host}. Use the https:// address of your server instead.`,
    }
  }
  const end = Date.now() + budgetMs
  let instantFails = 0
  let last: Seen = 'down'
  for (;;) {
    const { seen, quick } = await look(url.origin, 8000)
    if (cancelled()) return { ok: false, kind: 'unreachable', message: '' }
    if (seen === 'game') return { ok: true }
    if (seen === 'website') {
      return {
        ok: false, kind: 'website',
        message: `${host} is a website, not the FACE-OFF game server. Enter the address of your deployed game server (for example https://your-name.onrender.com), not the address of the game page.`,
      }
    }
    last = seen
    // Instant failures mean a typo or a server that is switched off. Slow or
    // unreadable answers may be a free server waking up, so those keep waiting.
    instantFails = seen === 'down' && quick ? instantFails + 1 : 0
    if (instantFails >= 5 || Date.now() + 3000 >= end) break
    await sleep(2500)
    if (cancelled()) return { ok: false, kind: 'unreachable', message: '' }
  }
  return last === 'unreadable'
    ? {
      ok: false, kind: 'unreadable',
      message: `${host} answered, but not like the FACE-OFF game server. Check that you copied the server’s own address (the .onrender.com one, not the dashboard page), then try again.`,
    }
    : {
      ok: false, kind: 'unreachable',
      message: `Can’t reach ${host}. Check the spelling and your internet connection. A free server that was asleep can take a minute to wake up, so try again shortly.` +
        (isLocalHost(url.hostname) && !isLocalHost(location.hostname)
          ? ' Note: browsers often stop a public website from reaching a server on your own computer or network. Use the https:// address of a deployed server instead.'
          : ''),
    }
}
