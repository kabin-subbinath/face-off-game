import type { Player } from './game/session'
import { DEFAULT_FEMALE_NAME, validFemaleName, cleanFemaleName } from './game/names'

export type Preferences = {
  muted: boolean
  effects: number
  music: number
  buttons: boolean
  detailed: boolean
  player: Player
  femaleName: string
  seenStory: boolean
  best: number
}

const defaults: Preferences = {
  muted: false, effects: 0.7, music: 0.4, buttons: false, detailed: true,
  player: 1, femaleName: DEFAULT_FEMALE_NAME, seenStory: false, best: 0,
}
const key = 'face-off.escape.v1'

export function load(): Preferences {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || '{}')
    const prefs = { ...defaults, ...saved }
    prefs.player = prefs.player === 2 ? 2 : 1
    // Older saves have no femaleName: they start fresh at the default Mamitha.
    prefs.femaleName = validFemaleName(saved.femaleName) ? cleanFemaleName(saved.femaleName) : DEFAULT_FEMALE_NAME
    return prefs
  } catch { return defaults }
}

export function store(prefs: Preferences) {
  try { localStorage.setItem(key, JSON.stringify(prefs)) } catch { /* Private storage can be disabled. */ }
}