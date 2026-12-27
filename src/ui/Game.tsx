import { useCallback, useEffect, useRef, useState } from 'react'
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Check, Home, RotateCcw, Volume2, VolumeX } from 'lucide-react'
import { motion } from 'framer-motion'
import { audio } from '../game/audio'
import { locations, powers, powerInfo } from '../game/course'
import { namesFor } from '../game/names'
import type { PlayerNames } from '../game/names'
import { countdown, LocalMatch } from '../game/session'
import type { GameState, Mode, Move, Player, Session, Stats } from '../game/session'
import type { Preferences } from '../preferences'
import { RaceView } from '../three/race'
import { PortableView } from '../three/portable'
import { hasWebGL } from '../three/viewport'
import { Action, CoinIcon, Dialog, IconButton, PauseButton, PlayIcon, PowerIcon } from './Controls'
import { TrophyIcon } from './Logo'

type Props = {
  mode: Mode
  prefs: Preferences
  change: (patch: Partial<Preferences>) => void
  home: () => void
}

const bindings: Record<string, [Player, Move]> = {
  KeyA: [1, 'left'], KeyD: [1, 'right'], KeyW: [1, 'jump'], KeyS: [1, 'slide'],
  ArrowLeft: [2, 'left'], ArrowRight: [2, 'right'], ArrowUp: [2, 'jump'], ArrowDown: [2, 'slide'],
}
const arrows = { left: ArrowLeft, right: ArrowRight, jump: ArrowUp, slide: ArrowDown }
const points = (num: number) => num.toLocaleString('en-US')

export function SwipeArea({ player, move, buttons, name }: { player: Player; move: (p: Player, m: Move) => void; buttons: boolean; name?: string }) {
  const who = name ?? namesFor()[player]
  const touches = useRef(new Map<number, { x: number; y: number }>())
  const onStart = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
  }
  const track = (e: ReactPointerEvent<HTMLDivElement>) => {
    const start = touches.current.get(e.pointerId)
    if (!start) return
    const dx = e.clientX - start.x, dy = e.clientY - start.y
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 20) return
    touches.current.delete(e.pointerId)
    move(player, Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'slide' : 'jump'))
  }
  return <>
    <div className="swipe-area absolute inset-0" aria-label={`${who} swipe area`}
      onPointerDown={onStart} onPointerMove={track} onPointerUp={e => { track(e); touches.current.delete(e.pointerId) }}
      onPointerCancel={e => touches.current.delete(e.pointerId)} />
    {buttons && <div className="screen-buttons">
      {(Object.keys(arrows) as Move[]).map(id => {
        const Icon = arrows[id]
        return <button aria-label={`${who} ${id}`} key={id} onPointerDown={e => { e.preventDefault(); move(player, id) }}
          onClick={e => { if (e.detail === 0) move(player, id) }}><Icon/></button>
      })}
    </div>}
  </>
}

function openingHint(r: Stats) {
  // Only prompt inside the time window in which the move clears the obstacle.
  if (r.distance >= 46 && r.distance <= 52 && r.lane === 0) return 'Jump'
  if (r.distance >= 80 && r.distance <= 86 && r.lane !== -1) return r.lane === 0 ? 'Slide' : 'Jump'
  if (r.distance >= 99 && r.distance < 117 && r.lane !== -1) return 'Move left'
  return ''
}

export function Readout({ stats: r, split, playing, name }: { stats: Stats; split: boolean; playing: boolean; name?: string }) {
  const who = name ?? namesFor()[r.player]
  const active = powers.filter(id => r.timers[id] > 0)
  const tip = split ? '' : openingHint(r)
  const message = r.zoneFlash > 0 ? locations[r.zone] : r.powerFlash > 0 && r.lastPower ? powerInfo[r.lastPower].name : ''
  return <div className="readout pointer-events-none absolute inset-0">
    <div className="run-stats">
      <div className="score-block">
        <span className="given-name">{split ? who : `${who} · Score`}</span>
        <strong aria-label={`Score ${r.score}`}>{points(r.score)}</strong>
      </div>
      <div className="run-data">
        <span aria-label={`${r.coins} coins`} className={r.coinFlash > 0.085 ? 'coin-bump' : ''}><CoinIcon/>{points(r.coins)}</span>
        <span>{points(r.distance)}<small>m</small></span>
      </div>
    </div>
    {playing && <>
      <div className="active-powers">
        {active.map(p => <div key={p} title={powerInfo[p].name} style={{ '--accent': powerInfo[p].color } as CSSProperties}>
          <PowerIcon kind={p}/>
          {p === 'shield' ? <Check size={18} strokeWidth={3}/> : <span>{Math.ceil(r.timers[p])}s</span>}
        </div>)}
      </div>
      {!!r.timers.boost && <div className="boost-burst"/>}
      {!!r.timers.slow && <div className="slow-burst"/>}
      {message && <div key={message} className="announcement">{message}</div>}
      {tip && !message && <div className="tutorial-hint">
        {tip === 'Jump' ? <ArrowUp/> : tip === 'Slide' ? <ArrowDown/> : <ArrowLeft/>}{tip}
      </div>}
    </>}
  </div>
}

export function Ready({ game, tip }: { game: GameState; tip?: string }) {
  const count = game.phase === 'countdown' ? Math.ceil(3 - game.clock * 3 / countdown) : 0
  if (!count && !(game.phase === 'running' && game.clock < 0.58)) return null
  return <div className="ready pointer-events-none">
    <div className={`countdown ${count < 2 ? 'go' : ''}`} key={count}>{count || 'Run!'}</div>
    {count > 0 && <span className="countdown-tip">{tip ?? (game.runners.length === 2 ? 'Last runner standing wins' : <>
      <span className="key-tip">WASD or arrow keys to move</span><span className="swipe-tip">Swipe to move, jump and slide</span>
    </>)}</span>}
  </div>
}

export function VictorySparks() {
  return <div className="confetti" aria-hidden="true">
    {Array.from({ length: 44 }, (_, i) => <i key={i} style={{
      left: `${(i * 41.6) % 100}%`, animationDuration: `${1.22 + (i * 0.17 % 1.02)}s`,
      animationDelay: `${i * 0.089 % 0.67}s`, '--drift': `${(i % 2 ? -1 : 1) * (42 + i % 6 * 19)}px`,
    } as CSSProperties}/>) }
  </div>
}

function Results({ state, previous, retry, home, names }: { state: GameState; previous: number; retry: () => void; home: () => void; names: PlayerNames }) {
  const solo = state.runners.length === 1
  const best = Math.max(...state.runners.map(r => r.score), previous)
  const title = solo ? 'Game over' : state.winner ? <span className="given-name">{names[state.winner]} wins!</span> : 'Draw!'
  return <Dialog title={title} className={`results ${solo ? 'solo-end' : 'duel-end'}`}>
    <span className="result-tag">{solo ? `${names[state.runners[0].player]} was caught by the mutant` : state.winner ? 'Last runner standing' : 'Both runners fell together'}</span>
    <div className="score-cards">
      {state.runners.map(r => <div key={r.player} className={`final-stats ${r.player === state.winner ? 'victor' : ''}`}>
        {!solo && <span className="player-tag">{r.player === state.winner && <TrophyIcon/>}<span className="given-name">{names[r.player]}</span></span>}
        <span>Final score</span><strong>{points(r.score)}</strong>
        <div className="final-data">
          <div><b>{points(r.distance)} m</b><span>Distance</span></div>
          <div><b><CoinIcon/>{points(r.coins)}</b><span>Coins</span></div>
        </div>
      </div>)}
    </div>
    <div className="best-line">{best > previous ? 'New best score!' : 'Best score'} <b>{points(best)}</b></div>
    <div className="panel-actions">
      <Action icon={<RotateCcw/>} onClick={retry}>Retry</Action>
      <Action icon={<Home/>} tone="blue" onClick={home}>Main menu</Action>
    </div>
  </Dialog>
}

export default function Game({ mode, prefs, change, home }: Props) {
  const { player, detailed } = prefs
  const split = mode === 'versus'
  const names = namesFor(prefs.femaleName)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [initial] = useState(() => new LocalMatch(mode, player, audio.play))
  const match = useRef<Session>(initial)
  const previous = useRef(prefs.best)
  const [state, setState] = useState(() => initial.snapshot())
  const [paused, setPaused] = useState(false)
  const [error, setError] = useState(false)
  const frozen = useRef(false)
  const redraw = useRef(true)

  const pause = useCallback((value: boolean) => {
    if (match.current.phase === 'results' || match.current.phase === 'finish') return
    if (value === frozen.current) return
    frozen.current = value
    setPaused(value)
    audio.setTheme(value ? 'silent' : 'run')
    if (!value) audio.unlock()
    audio.play('select')
  }, [])

  const retry = () => {
    audio.unlock()
    audio.play('start')
    audio.setTheme('run')
    previous.current = prefs.best
    const fresh = new LocalMatch(mode, player, audio.play)
    match.current = fresh
    frozen.current = false
    redraw.current = true
    setPaused(false)
    setState(fresh.snapshot())
  }

  const move = useCallback((id: Player, action: Move) => {
    if (frozen.current) return
    match.current.move(split ? id : player, action)
  }, [split, player])

  useEffect(() => {
    const surface = canvas.current!
    let view: RaceView | PortableView | undefined
    let frame = 0, last = 0, published = 0, stopped = false
    const render = (now: number) => {
      if (stopped) return
      const session = match.current
      const dt = last ? Math.max(0, (now - last) / 1000) : 0
      last = now
      if (redraw.current || (!frozen.current && session.phase !== 'results')) {
        const before = session.phase
        if (!frozen.current && !redraw.current) session.advance(dt)
        try {
          if (!view) {
            view = hasWebGL(surface, detailed) ? new RaceView(surface, detailed) : new PortableView(surface)
          }
          view.render(session, dt)
        } catch (err) {
          console.error('Could not draw the race:', err)
          setError(true)
          audio.setTheme('silent')
          return
        }
        if (now - published > 1000 / 24 || before !== session.phase || redraw.current) {
          setState(session.snapshot())
          published = now
        }
        redraw.current = false
        if (before === 'running' && session.phase === 'finish') audio.setTheme('silent')
        if (before !== 'results' && session.phase === 'results') {
          const high = Math.max(...session.runners.map(r => r.score))
          if (high > previous.current) change({ best: high })
        }
      }
      frame = requestAnimationFrame(render)
    }
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || match.current.phase === 'results') return
      if (e.code === 'Space' || e.code === 'Escape' || e.code === 'KeyP') {
        e.preventDefault()
        if (!e.repeat) pause(!frozen.current)
      } else if (bindings[e.code]) {
        e.preventDefault()
        if (!e.repeat) move(...bindings[e.code])
      }
    }
    const resize = () => { redraw.current = true }
    const blur = () => pause(true)
    const hidden = () => {
      last = 0
      if (document.hidden) blur()
    }
    const lost = (e: Event) => { e.preventDefault(); blur() }
    audio.setTheme('run')
    frame = requestAnimationFrame(render)
    window.addEventListener('keydown', key)
    window.addEventListener('resize', resize)
    window.addEventListener('blur', blur)
    document.addEventListener('visibilitychange', hidden)
    surface.addEventListener('webglcontextlost', lost)
    surface.addEventListener('webglcontextrestored', resize)
    return () => {
      stopped = true
      cancelAnimationFrame(frame)
      window.removeEventListener('keydown', key)
      window.removeEventListener('resize', resize)
      window.removeEventListener('blur', blur)
      document.removeEventListener('visibilitychange', hidden)
      surface.removeEventListener('webglcontextlost', lost)
      surface.removeEventListener('webglcontextrestored', resize)
      view?.dispose()
    }
  }, [change, detailed, move, pause])

  const ended = state.phase === 'results'
  const playControls = state.phase === 'running' || state.phase === 'countdown'
  return <motion.main className="game-screen absolute inset-0" role="application" aria-label="Face-Off run" data-phase={paused ? 'paused' : state.phase}
    initial={{opacity: 0}} animate={{opacity: 1}} exit={{opacity: 0}} transition={{duration: .2}}>
    <canvas className="absolute inset-0 w-full h-full" ref={canvas} aria-label={split ? 'Local two-player race' : 'Solo race'}/>
    <div className={`views absolute inset-0 ${split ? 'split' : ''}`}>
      {state.runners.map(r => <section key={r.player} className={`player-view runner-${r.player} relative overflow-hidden`}>
        {playControls && <>
          <SwipeArea player={r.player} move={move} buttons={prefs.buttons} name={names[r.player]}/>
          <Readout stats={r} split={split} playing={state.phase === 'running'} name={names[r.player]}/>
        </>}
        {state.phase === 'finish' && <>
          {!r.dead && <VictorySparks/>}
          <div className={`finish-label ${r.dead ? 'lost' : 'won'}`}>{r.dead ? 'Caught!' : 'Winner!'}</div>
        </>}
      </section>)}
    </div>
    {playControls && <><Ready game={state}/><PauseButton onPause={() => pause(true)}/></>}
    {paused && !error && <Dialog title="Paused" className="pause-panel" dismiss={() => pause(false)}>
      <div className="panel-actions">
        <Action icon={<PlayIcon/>} onClick={() => pause(false)}>Resume</Action>
        <Action icon={<RotateCcw/>} tone="blue" onClick={retry}>Restart</Action>
        <Action icon={<Home/>} tone="dark" onClick={home}>Main menu</Action>
      </div>
      <IconButton label={prefs.muted ? 'Unmute' : 'Mute'} className="pause-sound" onClick={() => change({ muted: !prefs.muted })}>
        {prefs.muted ? <VolumeX/> : <Volume2/>}
      </IconButton>
    </Dialog>}
    {ended && <Results state={state} previous={previous.current} retry={retry} home={home} names={names}/>}
    {error && <Dialog title="Graphics unavailable">
      <p className="explain">Unable to draw the track. Enable graphics acceleration or try an updated browser.</p>
      <Action onClick={home}>Main menu</Action>
    </Dialog>}
  </motion.main>
}