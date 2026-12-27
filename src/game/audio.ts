import type { GameSound } from './session'

type Sound = GameSound | 'select' | 'open' | 'alarm' | 'roar' | 'start'
type Theme = 'menu' | 'run' | 'story' | 'silent'

// A small Web Audio sequencer. Audio is only initialized inside user gestures.
export class Soundtrack {
  private ctx?: AudioContext
  private music?: GainNode
  private sfx?: GainNode
  private noise?: AudioBuffer
  private timer?: number
  private beat = 0
  private at = 0
  private theme: Theme = 'menu'
  private muted = false
  private musicLevel = 0.45
  private effectLevel = 0.7
  private lastCoin = 0
  private pitch = 0

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {})
      return
    }
    try {
      const ctx = new AudioContext()
      this.ctx = ctx
      const master = ctx.createDynamicsCompressor()
      master.threshold.value = -16
      master.connect(ctx.destination)
      this.music = ctx.createGain()
      this.sfx = ctx.createGain()
      this.music.connect(master)
      this.sfx.connect(master)
      const noise = this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
      const data = noise.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
      this.at = ctx.currentTime
      this.timer = window.setInterval(() => this.schedule(), 64)
      this.levels(this.muted, this.musicLevel, this.effectLevel)
      if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
    } catch { /* The game is also playable on browsers without audio. */ }
  }

  levels(muted: boolean, music: number, effects: number) {
    this.muted = muted
    this.musicLevel = music
    this.effectLevel = effects
    const now = this.ctx?.currentTime ?? 0
    this.music?.gain.setTargetAtTime(muted || this.theme === 'silent' ? 0 : music * 0.72, now, 0.027)
    this.sfx?.gain.setTargetAtTime(muted ? 0 : effects, now, 0.015)
  }

  setTheme(theme: Theme) {
    if (this.theme === theme) return
    this.theme = theme
    this.beat = 0
    this.at = this.ctx?.currentTime ?? 0
    this.levels(this.muted, this.musicLevel, this.effectLevel)
  }

  private tone(f: number, end: number, t: number, length: number, volume: number, type: OscillatorType = 'sine', music = false) {
    const ctx = this.ctx!
    const osc = ctx.createOscillator(), env = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(f, t)
    osc.frequency.exponentialRampToValueAtTime(end, t + length)
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(volume, t + Math.min(length * 0.22, 0.012))
    env.gain.exponentialRampToValueAtTime(0.0001, t + length)
    osc.connect(env).connect(music ? this.music! : this.sfx!)
    osc.start(t)
    osc.stop(t + length)
  }

  private rush(hz: number, end: number, t: number, length: number, volume: number, music = false) {
    const ctx = this.ctx!
    const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), env = ctx.createGain()
    src.buffer = this.noise!
    filter.type = 'bandpass'
    filter.frequency.setValueAtTime(hz, t)
    filter.frequency.exponentialRampToValueAtTime(end, t + length)
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(volume, t + length * 0.13)
    env.gain.exponentialRampToValueAtTime(0.0001, t + length)
    src.connect(filter).connect(env).connect(music ? this.music! : this.sfx!)
    src.start(t)
    src.stop(t + length)
  }

  private schedule() {
    if (!this.ctx || this.ctx.state !== 'running' || this.muted || !this.musicLevel || this.theme === 'silent') return
    const now = this.ctx.currentTime
    if (this.at < now - 0.15) this.at = now
    const running = this.theme === 'run'
    const story = this.theme === 'story'
    const step = 15 / (running ? 139 : 104)
    while (this.at < now + 0.18) {
      const n = this.beat % 16, part = Math.floor(this.beat / 16) % 4, t = this.at
      const bass = [73.416, 58.27, 87.31, 65.41][part]
      const chord = [1, part ? 1.26 : 1.189, 1.498, 2, 2.997]
      if (n === 0) for (const pitch of chord.slice(0, 3)) {
        this.tone(2 * bass * pitch, 2.003 * bass * pitch, t, step * 19, 0.113, 'triangle', true)
      }
      if (n % 4 === 0 || (running && n % 4 === 3)) this.tone(bass, bass * 0.998, t, step * 4.38, 0.225, 'triangle', true)
      if (n % (running ? 4 : 8) === 0) this.tone(151, 36, t, 0.39, 0.327, 'sine', true)
      if (running && n % 8 === 4) this.rush(1694, 366, t, 0.22, 0.187, true)
      if (running && n % 2 === 0) this.rush(7900, 5843, t, n % 4 === 0 ? 0.06 : 0.143, 0.088, true)
      if (!story && (n % 2 === 0 || (running && n % 8 === 7))) {
        const pitch = bass * 4 * chord[[0, 2, 3, 1, 2, 3, 4, 3][Math.floor(n / 2)]]
        this.tone(pitch, pitch * 0.999, t, step * 3.17, running ? 0.058 : 0.032, 'triangle', true)
        this.tone(pitch, pitch * 0.995, t + step * 3, step * 3, 0.014, 'sine', true)
      }
      this.at += step
      this.beat++
    }
  }

  play = (sound: Sound) => {
    if (!this.ctx || !this.sfx || this.muted || !this.effectLevel) return
    const t = this.ctx.currentTime
    switch (sound) {
      case 'select': this.tone(637, 456, t, 0.113, 0.121, 'triangle'); break
      case 'open': this.tone(476, 908, t, 0.136, 0.178); break
      case 'left': case 'right': this.rush(832, 318, t, 0.21, 0.256); break
      case 'jump': this.rush(270, 1940, t, 0.36, 0.278); this.tone(188, 557, t, 0.264, 0.115, 'triangle'); break
      case 'slide': this.rush(1490, 89, t, 0.573, 0.39); break
      case 'coin': {
        if (t - this.lastCoin < 0.044 && this.lastCoin) return
        this.pitch = t - this.lastCoin > 0.54 ? 0 : (this.pitch + 1) % 5
        this.lastCoin = t
        const f = [831, 987, 1109, 1318, 1480][this.pitch]
        this.tone(f, f, t, 0.152, 0.109)
        this.tone(f * 1.5, f * 1.5, t + 0.034, 0.164, 0.051)
        break
      }
      case 'tick': this.tone(441, 438, t, 0.213, 0.202, 'triangle'); break
      case 'go': case 'start':
        this.rush(310, 1381, t, 0.54, 0.282)
        this.tone(884, 875, t, 0.421, 0.214, 'triangle'); break
      case 'zone': case 'power': case 'win': {
        const win = sound === 'win'
        const notes = win ? [440, 554, 659, 880, 659, 880, 1108] : [554, 659, 880, 1108]
        notes.forEach((f, i) => this.tone(f, f, t + i * (win ? 0.117 : 0.056), 0.481, 0.162, 'triangle'))
        break
      }
      case 'alarm': this.tone(263, 198, t, 0.65, 0.177, 'sawtooth'); this.tone(263, 198, t + 0.69, 0.54, 0.117, 'sawtooth'); break
      case 'smash': case 'roar': case 'crash':
        this.rush(1802, 74, t, 0.721, 0.684)
        this.tone(142, 31, t, 0.774, 0.486)
        if (sound !== 'smash') {
          this.tone(107, 34, t + 0.11, 1.241, 0.168, 'sawtooth')
          this.tone(85, 29, t + 0.094, 1.646, 0.144, 'sawtooth')
          this.rush(204, 81, t + 0.134, 0.814, 0.871)
        }
    }
  }

  dispose() {
    window.clearInterval(this.timer)
    void this.ctx?.close().catch(() => {})
    this.ctx = undefined
  }
}

export const audio = new Soundtrack()