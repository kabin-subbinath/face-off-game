// Messages shared by the browser and the game server. JSON over one WebSocket.
import type { Move, Player } from '../game/session'
import type { PlayerNames } from '../game/names'

export const PROTOCOL = 2 // v2 carries the girl character's custom name
export const CODE_LENGTH = 5
// No 0/O or 1/I, so codes are easy to read aloud and type on a phone.
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const isRoomCode = (code: string) => code.length === CODE_LENGTH && [...code].every(c => CODE_ALPHABET.includes(c))
export const cleanCode = (value: string) => value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH)

export const GRACE_SECONDS = 30 // how long a dropped player keeps their seat
export const RESUME_DELAY_MS = 3000

// A move made after `tick` simulation steps.
export type Input = [tick: number, move: Move]
export type Seat = { character: Player; name: string; host: boolean; connected: boolean; rematch: boolean }
export type RoomView = { code: string; stage: 'lobby' | 'racing' | 'over'; players: Seat[] }
export type RacerResult = { character: Player; name: string; score: number; distance: number; coins: number }
export type Result = { winner: Player | null; reason: 'crash' | 'left' | 'timeout'; racers: RacerResult[] }
export type RacerState = { character: Player; tick: number; inputs: Input[] }

export type ClientMessage =
  | { type: 'create'; v: number; character: Player; name?: string }
  | { type: 'join'; v: number; code: string; character: Player; name?: string }
  | { type: 'resume'; v: number; code: string; token: string }
  | { type: 'name'; name: string }
  | { type: 'start' }
  | { type: 'progress'; match: number; tick: number; inputs: Input[] }
  | { type: 'rematch' }
  | { type: 'leave' }
  | { type: 'ping'; at: number }

export type ErrorCode = 'no-room' | 'full' | 'taken' | 'expired' | 'not-host' | 'not-ready' | 'bad-request' | 'busy' | 'version'

export type ServerMessage =
  | { type: 'welcome'; token: string; you: Player; room: RoomView }
  | { type: 'room'; room: RoomView }
  | { type: 'start'; match: number; seed: number; names: PlayerNames }
  | { type: 'rival'; match: number; tick: number; inputs: Input[] }
  // The other player dropped: both devices stop until they return.
  | { type: 'hold'; match: number; seconds: number }
  | { type: 'go'; match: number; delay: number }
  // The server's authoritative copy of both runners (reconnects and corrections).
  | { type: 'sync'; match: number; seed: number; held: boolean; delay: number; runners: RacerState[]; names: PlayerNames }
  | { type: 'result'; match: number; result: Result }
  | { type: 'error'; code: ErrorCode; message: string }
  | { type: 'pong'; at: number }

const moves: readonly string[] = ['left', 'right', 'jump', 'slide']
const isCharacter = (v: unknown): v is Player => v === 1 || v === 2
const isTick = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < 1e8

// Server-side validation: anything that does not match exactly is rejected.
export function parseClientMessage(raw: string): ClientMessage | null {
  let m: Record<string, unknown>
  try { m = JSON.parse(raw) } catch { return null }
  if (!m || typeof m !== 'object') return null
  switch (m.type) {
    case 'create':
      return typeof m.v === 'number' && isCharacter(m.character) && (m.name === undefined || typeof m.name === 'string' && m.name.length <= 60)
        ? { type: 'create', v: m.v, character: m.character, ...(m.name === undefined ? {} : { name: m.name }) } : null
    case 'join':
      return typeof m.v === 'number' && isCharacter(m.character) && typeof m.code === 'string' && m.code.length <= 16
        && (m.name === undefined || typeof m.name === 'string' && m.name.length <= 60)
        ? { type: 'join', v: m.v, code: m.code, character: m.character, ...(m.name === undefined ? {} : { name: m.name }) } : null
    case 'name':
      return typeof m.name === 'string' && m.name.length <= 60 ? { type: 'name', name: m.name } : null
    case 'resume':
      return typeof m.v === 'number' && typeof m.code === 'string' && typeof m.token === 'string' && m.token.length <= 64
        ? { type: 'resume', v: m.v, code: m.code, token: m.token } : null
    case 'progress': {
      const inputs = m.inputs
      if (!isTick(m.match) || !isTick(m.tick) || !Array.isArray(inputs) || inputs.length > 64) return null
      let last = 0
      for (const input of inputs) {
        if (!Array.isArray(input) || input.length !== 2 || !isTick(input[0]) || !moves.includes(input[1])) return null
        if (input[0] < last || input[0] > m.tick) return null
        last = input[0]
      }
      return { type: 'progress', match: m.match, tick: m.tick, inputs: inputs as Input[] }
    }
    case 'start': case 'rematch': case 'leave':
      return { type: m.type }
    case 'ping':
      return typeof m.at === 'number' ? { type: 'ping', at: m.at } : null
    default:
      return null
  }
}
