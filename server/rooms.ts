// Room-based matchmaking and the authoritative match. Transport-agnostic: the
// WebSocket layer in index.ts passes messages in and sends replies out.
import { randomBytes, randomInt } from 'node:crypto'
import { countdown, stepTime } from '../src/game/session'
import type { Player } from '../src/game/session'
import { DEFAULT_FEMALE_NAME, KABIN_NAME, cleanFemaleName, labelFor, nameError } from '../src/game/names'
import type { PlayerNames } from '../src/game/names'
import { CODE_ALPHABET, CODE_LENGTH, cleanCode, isRoomCode, GRACE_SECONDS, PROTOCOL, RESUME_DELAY_MS } from '../src/online/protocol'
import type { ClientMessage, ErrorCode, Input, Result, RoomView, ServerMessage } from '../src/online/protocol'
import { Replay, replay } from '../src/online/replay'

export type Connection = {
  send(message: ServerMessage): void
  close(code: number, reason: string): void
}

type Member = { token: string; character: Player; name: string; connection: Connection | null; heard: number; goneAt: number; rematch: boolean }
type Match = {
  id: number
  seed: number
  names: PlayerNames // frozen at match start so both devices show the same names
  racers: Map<Player, Replay>
  reported: Map<Player, number> // when each browser last reported progress
  zero: number // wall-clock time of simulation tick 0, shifted by pauses
  heldSince: number | null
  result: Result | null
}
type Room = { code: string; members: Member[]; host: string; match: Match | null; touched: number }

const ticksPerSecond = Math.round(1 / stepTime)
// A client may not run ahead of the server clock by more than this.
const MAX_AHEAD = Math.round(1.5 * ticksPerSecond)
// Total silence this long during a race means the network dropped (healthy
// clients send something at least every second), so the race pauses.
const SILENT_MS = 4500
// Still connected but not playing (a hidden tab): the server runs them on.
const STALL_MS = 6000
const IDLE_LIMIT = 30 * 60_000

export class Rooms {
  private rooms = new Map<string, Room>()
  private seats = new Map<Connection, { room: Room; member: Member }>()
  private matches = 0
  private readonly now: () => number
  private readonly maxRooms: number

  constructor(now: () => number = Date.now, maxRooms = 500) {
    this.now = now
    this.maxRooms = maxRooms
  }

  get size() { return this.rooms.size }

  private fail(connection: Connection, code: ErrorCode, message: string) {
    connection.send({ type: 'error', code, message })
  }

  receive(connection: Connection, message: ClientMessage) {
    const seat = this.seats.get(connection)
    if (seat) seat.member.heard = this.now()
    if (message.type === 'ping') return connection.send({ type: 'pong', at: message.at })
    if ('v' in message && message.v !== PROTOCOL) {
      return this.fail(connection, 'version', 'The game server needs updating for custom names. Deploy the latest FACE-OFF server (see DEPLOY.md).')
    }
    if (message.type === 'resume') {
      if (seat) return this.fail(connection, 'busy', 'This device is already in a room.')
      return this.resume(connection, message.code, message.token)
    }
    if (message.type === 'create' || message.type === 'join') {
      if (seat) return this.fail(connection, 'busy', 'This device is already in a room.')
      const chosen = this.memberName(message.character, message.name)
      if ('error' in chosen) return this.fail(connection, 'bad-request', chosen.error)
      if (message.type === 'create') return this.create(connection, message.character, chosen.name)
      return this.join(connection, message.code, message.character, chosen.name)
    }
    if (!seat) return this.fail(connection, 'no-room', 'You are not in a room.')
    const { room, member } = seat
    room.touched = this.now()
    if (message.type === 'start') this.start(connection, room, member)
    else if (message.type === 'progress') this.progress(room, member, message.match, message.tick, message.inputs)
    else if (message.type === 'rematch') this.rematch(room, member)
    else if (message.type === 'name') {
      if (member.character !== 1) return // KABIN never changes
      if (room.match && !room.match.result) return this.fail(connection, 'busy', 'Names cannot change during a race.')
      const chosen = this.memberName(1, message.name)
      if ('error' in chosen) return this.fail(connection, 'bad-request', chosen.error)
      member.name = chosen.name
      this.broadcast(room)
    } else {
      this.seats.delete(connection)
      this.remove(room, member, 'left')
    }
  }

  // The boy is always KABIN even if a modified client sends another name.
  private memberName(character: Player, raw: string | undefined): { name: string } | { error: string } {
    if (character === 2) return { name: KABIN_NAME }
    if (raw === undefined) return { name: DEFAULT_FEMALE_NAME }
    const error = nameError(raw)
    return error ? { error } : { name: cleanFemaleName(raw) }
  }

  private newMember(connection: Connection, character: Player, name: string): Member {
    return { token: randomBytes(18).toString('base64url'), character, name, connection, heard: this.now(), goneAt: 0, rematch: false }
  }

  private welcome(room: Room, member: Member) {
    const connection = member.connection!
    this.seats.set(connection, { room, member })
    connection.send({ type: 'welcome', token: member.token, you: member.character, room: this.view(room) })
  }

  private create(connection: Connection, character: Player, name: string) {
    if (this.rooms.size >= this.maxRooms) return this.fail(connection, 'busy', 'The server is full. Try again in a few minutes.')
    let code = ''
    do code = Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('')
    while (this.rooms.has(code))
    const member = this.newMember(connection, character, name)
    const room: Room = { code, members: [member], host: member.token, match: null, touched: this.now() }
    this.rooms.set(code, room)
    this.welcome(room, member)
  }

  private join(connection: Connection, rawCode: string, character: Player, name: string) {
    const code = cleanCode(rawCode)
    const room = isRoomCode(code) ? this.rooms.get(code) : undefined
    if (!room) return this.fail(connection, 'no-room', `Room ${code || '?'} does not exist. Check the code and try again.`)
    if (room.members.length >= 2) return this.fail(connection, 'full', `Room ${code} is full. Ask your friend for a new room.`)
    const other = room.members[0]
    if (other && other.character === character) {
      return this.fail(connection, 'taken', character === 2 ? 'KABIN is already chosen by the other player.' : `The girl (${other.name}) is already chosen by the other player.`)
    }
    const member = this.newMember(connection, character, name)
    room.members.push(member)
    room.touched = this.now()
    this.welcome(room, member)
    this.broadcast(room)
  }

  private resume(connection: Connection, rawCode: string, token: string) {
    const room = this.rooms.get(cleanCode(rawCode))
    const member = room?.members.find(m => m.token === token)
    if (!room || !member) return this.fail(connection, 'expired', 'Your seat in that room has expired.')
    // The newest connection wins, so one player never occupies two sockets.
    const previous = member.connection
    if (previous) {
      this.seats.delete(previous)
      previous.close(4001, 'replaced')
    }
    member.connection = connection
    member.heard = this.now()
    member.goneAt = 0
    room.touched = this.now()
    this.welcome(room, member)
    this.broadcast(room)
    const match = room.match
    if (!match) return
    if (match.result) {
      connection.send({ type: 'result', match: match.id, result: match.result })
      return
    }
    const everyone = room.members.every(m => m.connection)
    let delay = 0
    if (everyone && match.heldSince !== null) {
      delay = RESUME_DELAY_MS
      match.zero += this.now() - match.heldSince + delay
      match.heldSince = null
      for (const character of match.racers.keys()) match.reported.set(character, this.now() + delay)
    } else if (!everyone && match.heldSince === null) {
      match.heldSince = this.now()
    }
    this.sync(match, member, delay)
    if (delay) this.send(this.other(room, member), { type: 'go', match: match.id, delay })
  }

  disconnect(connection: Connection) {
    const seat = this.seats.get(connection)
    if (!seat) return
    this.seats.delete(connection)
    const { room, member } = seat
    member.connection = null
    member.goneAt = this.now()
    member.rematch = false
    const match = room.match
    if (match && !match.result) {
      match.heldSince ??= this.now()
      this.send(this.other(room, member), { type: 'hold', match: match.id, seconds: GRACE_SECONDS })
    }
    this.broadcast(room)
  }

  private start(connection: Connection, room: Room, member: Member) {
    if (room.host !== member.token) return this.fail(connection, 'not-host', 'Only the host can start the match.')
    if (room.match && !room.match.result) return
    if (room.members.length < 2 || !room.members.every(m => m.connection)) {
      return this.fail(connection, 'not-ready', 'Wait for the other player to connect.')
    }
    this.begin(room)
  }

  private rematch(room: Room, member: Member) {
    if (!room.match?.result) return
    member.rematch = true
    if (room.members.length === 2 && room.members.every(m => m.connection && m.rematch)) this.begin(room)
    else this.broadcast(room)
  }

  private begin(room: Room) {
    const seed = randomInt(2 ** 32 - 1)
    const match: Match = {
      id: ++this.matches, seed, heldSince: null, result: null,
      names: Object.freeze({ 1: labelFor(1, room.members.find(m => m.character === 1)?.name), 2: KABIN_NAME }),
      zero: this.now() + countdown * 1000,
      racers: new Map(room.members.map(m => [m.character, new Replay(m.character, seed)])),
      reported: new Map(room.members.map(m => [m.character, this.now() + countdown * 1000])),
    }
    room.match = match
    for (const m of room.members) m.rematch = false
    this.broadcast(room)
    for (const m of room.members) this.send(m, { type: 'start', match: match.id, seed, names: match.names })
  }

  private clock(match: Match) {
    const now = match.heldSince ?? this.now()
    return Math.max(0, Math.floor((now - match.zero) / 1000 * ticksPerSecond))
  }

  private progress(room: Room, member: Member, id: number, tick: number, inputs: Input[]) {
    const match = room.match
    // Still accepted while held: moves made just before the hold notice arrived
    // must count. The frozen clock stops anyone running on during a hold.
    if (!match || match.id !== id || match.result) return
    const racer = match.racers.get(member.character)!
    match.reported.set(member.character, this.now())
    const limit = this.clock(match) + MAX_AHEAD
    let corrected = tick > limit
    const accepted: Input[] = []
    for (const [at, move] of inputs) {
      // Inputs can never rewrite the past or jump ahead of the server clock.
      const applied = Math.min(Math.max(at, racer.tick), limit)
      if (applied !== at) corrected = true
      const input: Input = [Math.max(applied, racer.inputs.at(-1)?.[0] ?? 0), move]
      racer.inputs.push(input)
      accepted.push(input)
    }
    if (racer.inputs.length > 20_000) return this.remove(room, member, 'left')
    racer.advanceTo(Math.min(tick, limit))
    this.send(this.other(room, member), { type: 'rival', match: match.id, tick: racer.tick, inputs: accepted })
    if (corrected) this.sync(match, member, 0)
    this.judge(room)
  }

  private sync(match: Match, member: Member, delay: number) {
    this.send(member, {
      type: 'sync', match: match.id, seed: match.seed, held: match.heldSince !== null, delay,
      runners: [...match.racers].map(([character, r]) => ({ character, tick: r.tick, inputs: r.inputs })), names: match.names,
    })
  }

  // Last runner standing. A crash only wins the match for the other player once
  // the server has seen that player survive past the same simulation tick.
  private judge(room: Room) {
    const match = room.match
    if (!match || match.result) return
    const [a, b] = [...match.racers.values()]
    if (a.diedAt !== null && b.diedAt !== null) {
      const winner = a.diedAt === b.diedAt ? null : a.diedAt > b.diedAt ? a : b
      this.finish(room, winner?.runner.player ?? null, 'crash', Math.min(a.diedAt, b.diedAt))
    } else if (a.diedAt !== null && b.tick >= a.diedAt) this.finish(room, b.runner.player, 'crash', a.diedAt)
    else if (b.diedAt !== null && a.tick >= b.diedAt) this.finish(room, a.runner.player, 'crash', b.diedAt)
  }

  private finish(room: Room, winner: Player | null, reason: Result['reason'], end: number) {
    const match = room.match!
    match.result = {
      winner, reason,
      // Both scores are taken at the same moment: the tick the match ended.
      // A player who left is scored only as far as they actually got.
      racers: [...match.racers].map(([character, r]) => {
        const final = replay(character, match.seed, r.inputs, Math.min(end, r.tick)).runner
        return { character, name: match.names[character], score: final.score, distance: Math.floor(final.distance), coins: final.coins }
      }),
    }
    this.broadcast(room)
    for (const m of room.members) this.send(m, { type: 'result', match: match.id, result: match.result })
  }

  private remove(room: Room, member: Member, reason: 'left' | 'timeout') {
    const match = room.match
    const rival = this.other(room, member)
    if (match && !match.result && rival) {
      this.finish(room, rival.character, reason, Math.max(...[...match.racers.values()].map(r => r.tick)))
    }
    room.members = room.members.filter(m => m !== member)
    if (room.members.length === 0) {
      this.rooms.delete(room.code)
      return
    }
    if (room.host === member.token) room.host = room.members[0].token
    for (const m of room.members) m.rematch = false
    this.broadcast(room)
  }

  // Runs a few times a second: stalled runners, expired seats and idle rooms.
  tick() {
    const now = this.now()
    for (const room of [...this.rooms.values()]) {
      for (const member of [...room.members]) {
        if (!member.connection && now - member.goneAt > GRACE_SECONDS * 1000) this.remove(room, member, 'timeout')
      }
      if (!this.rooms.has(room.code)) continue
      const match = room.match
      if (match && !match.result && match.heldSince === null) {
        for (const member of room.members) {
          const connection = member.connection
          if (!connection || now - member.heard <= SILENT_MS) continue
          this.disconnect(connection)
          connection.close(4000, 'silent')
        }
        if (match.heldSince === null) this.runStalled(room, match)
        room.touched = now
      }
      if (now - room.touched > IDLE_LIMIT) {
        for (const member of room.members) {
          if (member.connection) {
            this.fail(member.connection, 'expired', 'The room closed after 30 minutes without activity.')
            this.seats.delete(member.connection)
          }
        }
        this.rooms.delete(room.code)
      }
    }
  }

  // A frozen tab keeps running on the server, at real speed and with no inputs.
  private runStalled(room: Room, match: Match) {
    const now = this.now()
    for (const member of room.members) {
      const racer = match.racers.get(member.character)
      const silent = now - (match.reported.get(member.character) ?? now)
      if (!racer || racer.diedAt !== null || silent <= STALL_MS) continue
      racer.advanceTo(Math.min(this.clock(match), racer.tick + Math.floor((silent - STALL_MS) / 1000 * ticksPerSecond)))
      match.reported.set(member.character, now - STALL_MS)
      this.send(this.other(room, member), { type: 'rival', match: match.id, tick: racer.tick, inputs: [] })
      this.sync(match, member, 0)
    }
    this.judge(room)
  }

  private other(room: Room, member: Member) {
    return room.members.find(m => m !== member)
  }

  private send(member: Member | undefined, message: ServerMessage) {
    member?.connection?.send(message)
  }

  private view(room: Room): RoomView {
    return {
      code: room.code,
      stage: !room.match ? 'lobby' : room.match.result ? 'over' : 'racing',
      players: room.members.map(m => ({ character: m.character, name: labelFor(m.character, m.name), host: m.token === room.host, connected: !!m.connection, rematch: m.rematch })),
    }
  }

  private broadcast(room: Room) {
    const view = this.view(room)
    for (const member of room.members) this.send(member, { type: 'room', room: view })
  }
}
