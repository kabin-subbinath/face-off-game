import { useCallback, useEffect, useRef, useState } from 'react'
import { Crown, DoorOpen, Home, LogOut, RotateCcw } from 'lucide-react'
import { motion } from 'framer-motion'
import { audio } from '../game/audio'
import { labelFor } from '../game/names'
import type { Move, Player } from '../game/session'
import { online } from '../online/client'
import type { OnlineState } from '../online/client'
import type { OnlineMatch } from '../online/match'
import type { Preferences } from '../preferences'
import { playerColor } from '../three/opponent'
import { PortableView } from '../three/portable'
import { RaceView } from '../three/race'
import { hasWebGL } from '../three/viewport'
import { Action, CoinIcon, Dialog, IconButton, PlayIcon } from './Controls'
import { Readout, Ready, SwipeArea, VictorySparks } from './Game'
import { TrophyIcon } from './Logo'
import { ConnectionPill } from './Online'

type Props = {
  match: OnlineMatch
  state: OnlineState
  prefs: Preferences
  change: (patch: Partial<Preferences>) => void
  onQuit: () => void
}

// Online players have their own device, so both key sets steer their runner.
const keys: Record<string, Move> = {
  KeyA: 'left', KeyD: 'right', KeyW: 'jump', KeyS: 'slide',
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'jump', ArrowDown: 'slide',
}
const points = (n: number) => n.toLocaleString('en-US')
const read = (match: OnlineMatch) => ({
  game: match.snapshot(), standings: match.standings(), phase: match.phase, clock: match.clock,
  hold: match.hold, holdLeft: Math.ceil(match.holdLeft), result: match.result,
})

export default function OnlineGame({ match, state, prefs, change, onQuit }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [hud, setHud] = useState(() => read(match))
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState(false)
  const best = useRef(prefs.best)
  const { detailed } = prefs
  const me = match.you
  const them: Player = me === 1 ? 2 : 1
  const move = useCallback((_: Player, action: Move) => match.move(match.you, action), [match])

  useEffect(() => {
    const surface = canvas.current!
    let view: RaceView | PortableView | undefined
    let frame = 0, last = 0, published = 0, drawn = false
    const render = (now: number) => {
      const dt = last ? Math.max(0, (now - last) / 1000) : 0
      last = now
      const before = match.phase
      match.advance(dt)
      try {
        if (match.phase !== 'results' || !drawn) {
          view ??= hasWebGL(surface, detailed) ? new RaceView(surface, detailed) : new PortableView(surface)
          view.render(match, dt)
          drawn = true
        }
      } catch (err) {
        console.error('Could not draw the race:', err)
        setError(true)
        return
      }
      if (now - published > 50 || before !== match.phase) {
        setHud(read(match))
        published = now
      }
      if (before !== 'finish' && match.phase === 'finish') audio.setTheme('silent')
      if (before !== 'results' && match.phase === 'results') {
        const score = match.result!.racers.find(r => r.character === match.you)!.score
        if (score > best.current) change({ best: score })
      }
      frame = requestAnimationFrame(render)
    }
    // Once results are up, keep reading server updates (rematch requests).
    const lost = (e: Event) => e.preventDefault()
    audio.setTheme(match.phase === 'results' ? 'silent' : 'run')
    frame = requestAnimationFrame(render)
    surface.addEventListener('webglcontextlost', lost)
    return () => {
      cancelAnimationFrame(frame)
      surface.removeEventListener('webglcontextlost', lost)
      view?.dispose()
      audio.setTheme('menu')
    }
  }, [match, detailed, change])

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || match.phase === 'results') return
      if (e.code === 'Escape' || e.code === 'Space') {
        // There is no pause online: this opens the leave menu.
        e.preventDefault()
        if (!e.repeat) setConfirm(open => !open)
      } else if (keys[e.code]) {
        e.preventDefault()
        if (!e.repeat) match.move(match.you, keys[e.code])
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [match])

  const { phase, standings, hold, holdLeft, result } = hud
  const runner = hud.game.runners[0]
  const playing = phase === 'running' || phase === 'countdown'
  const names = match.names
  const resultName = (who: Player) => labelFor(who, result?.racers.find(r => r.character === who)?.name ?? names[who])
  const rivalName = names[them]
  const mySeat = state.room?.players.find(p => p.character === me)
  const rivalSeat = state.room?.players.find(p => p.character === them)

  return <motion.main className="game-screen online-race absolute inset-0" role="application" aria-label="Face-Off online race"
    data-phase={phase} data-hold={hold ?? ''} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: .2 }}>
    <canvas className="absolute inset-0 w-full h-full" ref={canvas} aria-label="Online race"/>
    <div className="views absolute inset-0">
      <section className={`player-view runner-${me} relative overflow-hidden`}>
        {playing && <>
          <SwipeArea player={me} move={move} buttons={prefs.buttons} name={names[me]}/>
          <Readout stats={runner} split={false} playing={phase === 'running'} name={names[me]}/>
        </>}
        {phase === 'finish' && <>
          {!runner.dead && <VictorySparks/>}
          <div className={`finish-label ${runner.dead ? 'lost' : 'won'}`}>{runner.dead ? 'Caught!' : 'Winner!'}</div>
          {!result && <div className="hold-note">{hold === 'rival' ? `Waiting for ${rivalName} to reconnect…` : 'Waiting for the result…'}</div>}
        </>}
      </section>
    </div>
    {playing && <>
      <Ready game={hud.game} tip="Last runner standing wins"/>
      <IconButton label="Leave match" className="pause-button" onClick={() => setConfirm(true)}><LogOut/></IconButton>
      <div className="scoreboard" aria-label="Standings">
        {([[me, standings.mine], [them, standings.theirs]] as const).map(([who, score]) =>
          <div key={who} className={standings.leader === who ? 'leading' : ''}>
            <Crown aria-label={standings.leader === who ? 'Leading' : undefined}/>
            <b style={{ color: playerColor[who] }}><span className="given-name">{names[who]}</span></b><strong data-racer={who}>{points(score)}</strong>
          </div>)}
        <span>{standings.gap === 0 ? 'Side by side' : `${rivalName} ${Math.abs(standings.gap)} m ${standings.gap > 0 ? 'ahead' : 'behind'}`}</span>
        <ConnectionPill link={state.link} latency={state.latency}/>
      </div>
      {hold === 'rival' && <div className="hold-card" role="alert"><strong>{rivalName} lost connection</strong>Race paused. Waiting {holdLeft}s for them to return.</div>}
      {hold === 'self' && <div className="hold-card" role="alert"><strong>Reconnecting…</strong>Your race is paused.</div>}
      {hold === 'resume' && <div className="countdown go" key={holdLeft}>{holdLeft || 'Run!'}</div>}
    </>}
    {confirm && playing && <Dialog title="Leave match?" className="pause-panel" dismiss={() => setConfirm(false)}>
      <p className="explain">The race keeps running while this is open. If you leave, {rivalName} wins.</p>
      <div className="panel-actions">
        <Action icon={<PlayIcon/>} onClick={() => setConfirm(false)}>Keep racing</Action>
        <Action icon={<DoorOpen/>} tone="dark" onClick={onQuit}>Leave match</Action>
      </div>
    </Dialog>}
    {phase === 'results' && result && <Dialog title={result.winner ? <span className="given-name">{resultName(result.winner)} wins!</span> : 'Draw!'} className="results duel-end">
      <span className="result-tag">{result.reason === 'left' ? `${resultName(result.winner === 1 ? 2 : 1)} left the match`
        : result.reason === 'timeout' ? `${resultName(result.winner === 1 ? 2 : 1)} did not reconnect`
          : result.winner ? 'Last runner standing' : 'Both runners fell together'}</span>
      <div className="score-cards">
        {[...result.racers].sort((a, b) => a.character - b.character).map(r => <div key={r.character} className={`final-stats ${r.character === result.winner ? 'victor' : ''}`}>
          <span className="player-tag">{r.character === result.winner && <TrophyIcon/>}<span className="given-name">{labelFor(r.character, r.name)}</span></span>
          <span>Final score</span><strong>{points(r.score)}</strong>
          <div className="final-data">
            <div><b>{points(r.distance)} m</b><span>Distance</span></div>
            <div><b><CoinIcon/>{points(r.coins)}</b><span>Coins</span></div>
          </div>
        </div>)}
      </div>
      <ConnectionPill link={state.link} latency={state.latency}/>
      {rivalSeat?.rematch && !mySeat?.rematch && <div className="best-line">{rivalName} wants a rematch!</div>}
      {!rivalSeat && <div className="best-line">{rivalName} left the room</div>}
      <div className="panel-actions">
        {rivalSeat
          ? <Action icon={<RotateCcw/>} disabled={mySeat?.rematch || !rivalSeat.connected} onClick={() => { audio.unlock(); online.rematch() }}>
            {mySeat?.rematch ? 'Waiting…' : 'Rematch'}
          </Action>
          : <Action icon={<RotateCcw/>} onClick={() => online.closeResults()}>Back to lobby</Action>}
        <Action icon={<Home/>} tone="blue" onClick={onQuit}>Main menu</Action>
      </div>
    </Dialog>}
    {error && <Dialog title="Graphics unavailable">
      <p className="explain">Unable to draw the track. Enable graphics acceleration or try an updated browser.</p>
      <Action onClick={onQuit}>Main menu</Action>
    </Dialog>}
  </motion.main>
}
