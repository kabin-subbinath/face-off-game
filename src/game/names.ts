import type { Player } from './session'

// Player ids stay numeric: 1 is the female character (black jacket, sunglasses),
// 2 is the boy in the blue jacket. Names never touch models or gameplay.
export type PlayerNames = Record<Player, string>

export const KABIN_NAME = 'KABIN'
export const DEFAULT_FEMALE_NAME = 'Mamitha'
export const MAX_NAME_LENGTH = 15

export const namesFor = (femaleName: string = DEFAULT_FEMALE_NAME): PlayerNames => ({
  1: validFemaleName(femaleName) ? cleanFemaleName(femaleName) : DEFAULT_FEMALE_NAME,
  2: KABIN_NAME,
})

// Used only as a harmless fallback where a name was not supplied.
export const characterName: PlayerNames = { 1: DEFAULT_FEMALE_NAME, 2: KABIN_NAME }

// A label for any seat or result. Male is always KABIN, never whatever a client sends.
export function labelFor(character: Player, custom?: string): string {
  if (character === 2) return KABIN_NAME
  return typeof custom === 'string' && validFemaleName(custom) ? cleanFemaleName(custom) : DEFAULT_FEMALE_NAME
}

const lettersOrNumbers = /[\p{L}\p{N}]/u
const nameCharacters = /^[\p{L}\p{M}\p{N} .'’\-]+$/u

export const limitName = (value: string) => [...value].slice(0, MAX_NAME_LENGTH).join('')

export function tidyName(value: string) {
  return limitName(value.normalize('NFC').replace(/\s+/gu, ' ').trim())
}

export function validFemaleName(value: unknown): value is string {
  return typeof value === 'string' && nameError(value) === ''
}

export function cleanFemaleName(value: unknown): string {
  return typeof value === 'string' ? tidyName(value) : DEFAULT_FEMALE_NAME
}

// Returns '' when the name is fine, otherwise a short message for the player.
export function nameError(value: unknown): string {
  if (typeof value !== 'string') return 'Please enter a name.'
  const trimmed = value.trim()
  if (!trimmed || !lettersOrNumbers.test(trimmed)) return 'Enter a name with 1 to 15 characters.'
  if ([...trimmed].length > MAX_NAME_LENGTH) return `Names can be at most ${MAX_NAME_LENGTH} characters.`
  if (!nameCharacters.test(trimmed)) return 'Use letters and numbers (spaces, hyphens and apostrophes are fine).'
  if (trimmed.toUpperCase() === KABIN_NAME) return 'KABIN belongs to the boy character. Choose another name.'
  return ''
}
