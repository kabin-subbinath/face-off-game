import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_FEMALE_NAME, KABIN_NAME, MAX_NAME_LENGTH, cleanFemaleName, labelFor, limitName, nameError, namesFor, tidyName } from '../src/game/names'
import { parseClientMessage, PROTOCOL } from '../src/online/protocol'
import { Rooms } from '../server/rooms'
import type { Connection } from '../server/rooms'
import type { ClientMessage, ServerMessage } from '../src/online/protocol'

test('names: Mamitha is default for the girl; KABIN is permanent for the boy', () => {
  assert.deepEqual(namesFor(), { 1: 'Mamitha', 2: 'KABIN' })
  assert.equal(DEFAULT_FEMALE_NAME, 'Mamitha')
  assert.equal(KABIN_NAME, 'KABIN')
  for (const custom of ['SHARMI', 'PRIYA', 'Priya', 'ANU', 'Meena Devi', 'மீனா', 'Asha Rose']) {
    assert.deepEqual(namesFor(custom), { 1: custom, 2: 'KABIN' })
    assert.equal(labelFor(1, custom), custom)
  }
  // Even if code tries to set the boy's name, it stays KABIN.
  assert.equal(labelFor(2, 'Bob'), 'KABIN')
  assert.equal(labelFor(2, 'Mamitha'), 'KABIN')
  assert.equal(labelFor(2), 'KABIN')
  assert.equal(namesFor('KABIN')[2], 'KABIN')
  assert.notEqual(namesFor('KABIN')[1], 'KABIN')
})

test('names: validation rejects empty, symbols-only, too-long and KABIN names, keeps case and Tamil', () => {
  assert.equal(nameError('Mamitha'), '')
  assert.equal(nameError('SHARMI'), '')
  assert.equal(nameError('  Anu   Devi  '), '')
  assert.equal(cleanFemaleName('  Anu   Devi  '), 'Anu Devi')
  for (const bad of ['', '   ', '\t\n', '***', '💥💥', 'A'.repeat(MAX_NAME_LENGTH + 1), 'KABIN', 'kabin', null, undefined, 12]) {
    assert.notEqual(nameError(bad), '', `should reject ${JSON.stringify(bad)}`)
  }
  assert.equal(MAX_NAME_LENGTH, 15)
  assert.equal(limitName('12345678901234567890').length, 15)
  assert.equal([...limitName('😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀😀')].length, 15)
  assert.equal(tidyName('  Priya   Rao '), 'Priya Rao')
  assert.equal(labelFor(1, ''), 'Mamitha')
  assert.equal(labelFor(1, undefined), 'Mamitha')
})

test('protocol v2 carries names and ignores malformed message shapes', () => {
  assert.equal(PROTOCOL, 2)
  assert.deepEqual(parseClientMessage(JSON.stringify({ type: 'create', v: 2, character: 1, name: 'Priya' })),
    { type: 'create', v: 2, character: 1, name: 'Priya' })
  assert.deepEqual(parseClientMessage(JSON.stringify({ type: 'join', v: 2, code: 'ABCDE', character: 1, name: 'அனு' })),
    { type: 'join', v: 2, code: 'ABCDE', character: 1, name: 'அனு' })
  assert.deepEqual(parseClientMessage(JSON.stringify({ type: 'name', name: 'Anu' })), { type: 'name', name: 'Anu' })
  assert.equal(parseClientMessage(JSON.stringify({ type: 'name', name: 123 })), null)
  assert.equal(parseClientMessage(JSON.stringify({ type: 'join', v: 2, code: 'ABCDE', character: 1, name: 'x'.repeat(70) })), null)
})

function makeRooms() {
  const rooms = new Rooms(() => 1_000_000)
  const wrap = (): { conn: Connection; inbox: ServerMessage[]; sent: ClientMessage[] } => {
    const inbox: ServerMessage[] = []
    return {
      inbox,
      sent: [],
      conn: { send: m => inbox.push(m), close: () => {} },
    }
  }
  const last = <T extends ServerMessage['type']>(box: { inbox: ServerMessage[] }, type: T) =>
    [...box.inbox].reverse().find(m => m.type === type) as Extract<ServerMessage, { type: T }> | undefined
  return { rooms, wrap, last }
}

test('server: names arrive, KABIN cannot be overridden, bad names rejected, frozen in match and shown in results', () => {
  const { rooms, wrap, last } = makeRooms()
  const a = wrap(), b = wrap()
  // Male sends a fake name -> server still writes KABIN.
  rooms.receive(a.conn, { type: 'create', v: PROTOCOL, character: 2, name: 'NOT_KABIN' } as ClientMessage)
  const welcome = last(a, 'welcome')!
  const code = welcome.room.code
  assert.equal(welcome.room.players[0].name, 'KABIN')

  for (const bad of ['', '   ', '💥💥', 'x'.repeat(16), 'KABIN', 'kabin']) {
    const c = wrap()
    rooms.receive(c.conn, { type: 'join', v: PROTOCOL, code, character: 1, name: bad })
    assert.equal(last(c, 'error')?.code, 'bad-request', `bad name ${JSON.stringify(bad)} rejected`)
    assert.equal(last(c, 'welcome'), undefined)
  }

  rooms.receive(b.conn, { type: 'join', v: PROTOCOL, code, character: 1, name: '  Anu   Priya ' })
  assert.equal(last(b, 'welcome')!.room.players.find(p => p.character === 1)?.name, 'Anu Priya')
  assert.ok(last(a, 'room')!.room.players.some(p => p.name === 'Anu Priya'))

  // Girl can refine before starting; male trying to rename himself is ignored.
  rooms.receive(b.conn, { type: 'name', name: 'அனு' })
  assert.ok(last(a, 'room')!.room.players.some(p => p.name === 'அனு'))
  rooms.receive(a.conn, { type: 'name', name: 'changed' })
  assert.ok(last(a, 'room')!.room.players.find(p => p.character === 2)?.name === 'KABIN')

  rooms.receive(a.conn, { type: 'start' })
  const startA = last(a, 'start')!, startB = last(b, 'start')!
  assert.deepEqual(startA.names, { 1: 'அனு', 2: 'KABIN' })
  assert.deepEqual(startB.names, startA.names)

  // A name message mid-race cannot alter the names everyone is racing with.
  rooms.receive(b.conn, { type: 'name', name: 'Other' })
  assert.equal(last(a, 'room')!.room.players.find(p => p.character === 1)?.name, 'அனு')
  // Leaving ends the match -> winner is KABIN, and both results carry the fixed names.
  rooms.receive(b.conn, { type: 'leave' })
  const rA = last(a, 'result')!.result
  assert.deepEqual(rA.racers.map(r => r.name).sort(), ['KABIN', 'அனு'])
  assert.equal(rA.winner, 2)
})

test('preferences: default Mamitha, persists across reloads, corrupt saves fall back cleanly', async () => {
  const storeMap = new Map<string, string>()
  const fakeStorage = {
    getItem: (k: string) => storeMap.get(k) ?? null,
    setItem: (k: string, v: string) => { storeMap.set(k, v) },
    removeItem: (k: string) => { storeMap.delete(k) },
  }
  Object.defineProperty(globalThis, 'localStorage', { value: fakeStorage, configurable: true })
  const { load, store } = await import('../src/preferences')
  assert.equal(load().femaleName, 'Mamitha')
  store({ ...load(), femaleName: 'Sharmi' })
  assert.equal(load().femaleName, 'Sharmi', 'survives reload')
  storeMap.set('face-off.escape.v1', JSON.stringify({ femaleName: '' }))
  assert.equal(load().femaleName, 'Mamitha')
  storeMap.set('face-off.escape.v1', JSON.stringify({ femaleName: 'KABIN' }))
  assert.equal(load().femaleName, 'Mamitha')
})

test('the floating 3D name tag draws the custom name for the girl and KABIN for the boy', async () => {
  const painted: string[] = []
  const context2d = new Proxy({
    measureText: (t: string) => ({ width: [...t].length * 22 }),
    fillText: (t: string) => painted.push(t),
  } as Record<string, unknown>, {
    get: (target, key: string) => key in target ? target[key] : (typeof key === 'string' && /Data$/.test(key) ? (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) : key === 'measureText' || key === 'fillText' ? target[key] : () => {}),
  })
  const prevDoc = (globalThis as Record<string, unknown>).document
  ;(globalThis as Record<string, unknown>).document = { createElement: () => ({ width: 0, height: 0, getContext: () => context2d }) }
  try {
    const [{ Kit }, { nameTag }] = await Promise.all([import('../src/three/kit'), import('../src/three/opponent')])
    const kit = new Kit()
    nameTag(kit, 1, 'Priya Rao')
    nameTag(kit, 2, 'someone-trying-to-rename-KABIN')
    assert.ok(painted.includes('Priya Rao'), `painted: ${painted.join(', ')}`)
    assert.ok(painted.includes('KABIN'))
    assert.ok(!painted.includes('someone-trying-to-rename-KABIN'))
    kit.dispose()
  } finally {
    ;(globalThis as Record<string, unknown>).document = prevDoc
  }
})
