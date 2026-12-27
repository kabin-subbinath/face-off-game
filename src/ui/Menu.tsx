import { useEffect, useId, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Check, CircleHelp, Clapperboard,
  Globe, Music2, Pencil, Settings, Shirt, Smartphone, Sparkles, Volume2, VolumeX,
} from 'lucide-react'
import { audio } from '../game/audio'
import { powers, powerInfo } from '../game/course'
import { MAX_NAME_LENGTH, KABIN_NAME, cleanFemaleName, limitName, nameError, namesFor } from '../game/names'
import { FemaleNameField } from './FemaleName'
import type { Mode, Player } from '../game/session'
import type { Preferences } from '../preferences'
import { Studio } from '../three/studio'
import { hasWebGL } from '../three/viewport'
import { Action, Dialog, IconButton, PlayIcon, PlayersIcon, PowerIcon } from './Controls'
import { Logo, TrophyIcon } from './Logo'

type MenuPage = 'characters' | 'versus' | 'help' | 'settings' | null
type Config = { prefs: Preferences; change: (values: Partial<Preferences>) => void }
type MenuProps = Config & { start: (mode: Mode) => void; watch: () => void; online: () => void }
type Dismiss = { dismiss: () => void }

const flecks = Array.from({ length: 36 }, (_, i) => ({
  left: `${(i * 47.71) % 102}%`, bottom: `${(i * 3.83) % 26}%`,
  animationDelay: `${(i * -0.913) % 7}s`, animationDuration: `${2.14 + (i * 1.682) % 4.9}s`,
  '--distance': `${(i % 2 ? -1 : 1) * (24 + (i * 23.9) % 164)}px`,
}) as CSSProperties)

export function MenuArt() {
  return <div className="menu-art" aria-hidden="true">
    <div className="art-scene">
      <img src="/art/chase.webp" alt="" fetchPriority="high" draggable={false}/>
      <i className="diamond-light"/>
    </div>
    <div className="art-shade"/>
    <div className="embers">{flecks.map((style, i) => <i key={i} style={style}/>)}</div>
  </div>
}

function SettingsPanel({ prefs, change, dismiss }: Config & Dismiss) {
  return <Dialog title="Settings" className="settings-panel" dismiss={dismiss}>
    <div className="settings-list">
      {(['music', 'effects'] as const).map(id => <label className="setting-row" key={id}>
        {id === 'music' ? <Music2/> : <Volume2/>}
        <span>{id === 'music' ? 'Music' : 'Sound effects'}</span>
        <input type="range" min="0" max="100" value={Math.round(100 * prefs[id])}
          style={{'--level': (prefs.muted ? 0 : prefs[id] * 100) + '%'} as CSSProperties}
          onPointerUp={() => audio.play('select')}
          onChange={e => { audio.unlock(); change({ muted: false, [id]: Number(e.currentTarget.value) / 100 }) }}/>
      </label>)}
      {(['buttons', 'detailed'] as const).map(id => <button key={id} role="switch" aria-checked={prefs[id]}
        className="setting-row" onClick={() => { audio.play('select'); change({ [id]: !prefs[id] }) }}>
        {id === 'buttons' ? <Smartphone/> : <Sparkles/>}
        <span>{id === 'buttons' ? 'On-screen buttons' : 'High graphics'}</span>
        <span className="toggle" aria-hidden="true"><i/></span>
      </button>)}
      <button className="setting-row" role="switch" aria-checked={prefs.muted}
        onClick={() => { change({ muted: !prefs.muted }); audio.play('select') }}>
        <VolumeX/><span>Mute all</span><span className="toggle" aria-hidden="true"><i/></span>
      </button>
    </div>
    <Action onClick={dismiss}>Done</Action>
  </Dialog>
}

function HowTo({ dismiss, watch, femaleName }: Dismiss & { watch: () => void; femaleName: string }) {
  const [tab, setTab] = useState<'controls' | 'powers'>('controls')
  return <Dialog title="How to play" dismiss={dismiss} className="help-panel">
    <div className="tabbar">
      <button className={tab === 'controls' ? 'active' : ''} onClick={() => setTab('controls')}>Controls</button>
      <button className={tab === 'powers' ? 'active' : ''} onClick={() => setTab('powers')}>Power-ups</button>
    </div>
    {tab === 'controls' ? <>
      <p className="explain">Switch lanes to dodge vehicles, jump barriers and slide under pink gates. Follow the coins to find a path.</p>
      <div className="control-grid">
        <b>Action</b><b>{namesFor(femaleName)[1]}</b><b>{KABIN_NAME}</b><b>Swipe</b>
        <span>Move</span><span><kbd>A</kbd><kbd>D</kbd></span><span><kbd><ArrowLeft/></kbd><kbd><ArrowRight/></kbd></span><span>Left / right</span>
        <span>Jump</span><span><kbd>W</kbd></span><span><kbd><ArrowUp/></kbd></span><span>Up</span>
        <span>Slide</span><span><kbd>S</kbd></span><span><kbd><ArrowDown/></kbd></span><span>Down</span>
        <span>Pause</span><span className="col-span-2"><kbd>Space</kbd></span><span>Tap pause</span>
      </div>
      <p className="explain">Solo and online accept both key sets. On a shared screen, swipe on your half. The last runner standing wins.</p>
    </> : <>
      <p className="explain">Run through a glowing token to activate it. A shield lasts until you hit an obstacle.</p>
      <div className="power-list">
        {powers.map(id => <div className="flex items-center" key={id}>
          <PowerIcon kind={id}/><div className="flex-1"><b>{powerInfo[id].name}</b><p>{powerInfo[id].tip}</p></div>
          {id !== 'shield' && <strong>{powerInfo[id].duration}s</strong>}
        </div>)}
      </div>
      <p className="explain">Earn 10 points per metre and 25 more for every coin.</p>
    </>}
    <button className="watch-button" onClick={watch}><Clapperboard/> Watch intro</button>
  </Dialog>
}

export function Models({ selected }: {selected?: Player}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const player = useRef(selected)
  const [failed, setFailed] = useState(false)
  useEffect(() => { player.current = selected }, [selected])
  useEffect(() => {
    const canvas = ref.current!
    let view: Studio | undefined, id = 0
    let last = 0
    const draw = (now: number) => {
      if (now - last > 1000 / 36) {
        last = now
        try {
          if (!view && !hasWebGL(canvas, true)) { setFailed(true); return }
          if (!view) view = new Studio(canvas)
          view.render(now * 0.001, player.current)
        } catch { setFailed(true); return }
      }
      id = requestAnimationFrame(draw)
    }
    id = requestAnimationFrame(draw)
    return () => { cancelAnimationFrame(id); view?.dispose() }
  }, [])
  return failed ? <div className="model-fallback" aria-hidden="true"><i/><i/></div> : <canvas aria-hidden="true" ref={ref} className="models"/>
}

function Characters({ vs, prefs, change, start, dismiss }: Config & Dismiss & {vs: boolean; start: MenuProps['start']}) {
  // Used only by the Characters screen (vs === false). Local Multiplayer (vs === true)
  // keeps its existing name field below the cards.
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(prefs.femaleName)
  const inputId = useId()
  const error = nameError(draft)

  const beginEdit = (e: React.MouseEvent) => {
    e.stopPropagation()
    audio.play('select')
    setDraft(prefs.femaleName)
    setEditing(true)
  }
  const saveEdit = () => {
    if (nameError(draft)) return
    audio.play('select')
    change({ femaleName: cleanFemaleName(draft) })
    setEditing(false)
  }
  const cancelEdit = () => {
    audio.play('select')
    setDraft(prefs.femaleName)
    setEditing(false)
  }

  return <Dialog title={vs ? 'Multiplayer' : 'Characters'} dismiss={dismiss} className="character-panel">
    <p className="explain">{vs ? 'Local split-screen. Last runner standing wins.' : 'Choose your runner for solo play.'}</p>
    <div className={`roster ${vs ? 'local' : ''}`}>
      <Models selected={vs ? undefined : prefs.player}/>
      {([1, 2] as const).map(id => vs ? <div className="player-info" key={id}>
        <strong>{namesFor(prefs.femaleName)[id]}</strong>
        <span className="key-list">{id === 1 ? ['W', 'A', 'S', 'D'].map(k => <kbd key={k}>{k}</kbd>) :
          [ArrowUp, ArrowLeft, ArrowDown, ArrowRight].map((Icon, i) => <kbd key={i}><Icon/></kbd>)}</span>
      </div> : id === 1 ? (
        <div className="player-info solo-girl-card" key={id} aria-pressed={prefs.player === 1}
          onClick={() => { change({ player: 1 }); audio.play('select') }}>
          <div className="girl-name-row">
            <strong>{prefs.femaleName}</strong>
            {!editing && <button type="button" className="name-edit-btn" title="Edit name" onClick={beginEdit}><Pencil size={11}/>Edit</button>}
          </div>
          {prefs.player === 1 && <span className="selected-check"><Check size={17} strokeWidth={4}/></span>}
        </div>
      ) : (
        <button key={id} onClick={() => { change({ player: id }); audio.play('select') }}
          aria-pressed={id === prefs.player} className="player-info">
          <strong>{namesFor(prefs.femaleName)[id]}</strong>{id === prefs.player && <span className="selected-check"><Check size={17} strokeWidth={4}/></span>}
        </button>
      ))}
    </div>
    {vs ? <FemaleNameField compact value={prefs.femaleName} onChange={femaleName => change({ femaleName })}
      hint="The girl is always Player 1 on WASD. The boy is always KABIN."/>
    : editing ? <div className="female-name compact solo-name-editor">
      <div className="female-name-label">
        <label htmlFor={inputId}><Pencil size={13}/> Girl’s name</label>
        <span>{[...draft.trim()].length}/{MAX_NAME_LENGTH}</span>
      </div>
      <div className={`female-name-input ${error ? 'invalid' : ''}`}>
        <input id={inputId} aria-label="Female character name" value={draft} type="text" maxLength={15}
          placeholder="Mamitha" autoComplete="off" autoCorrect="off" spellCheck={false} autoFocus
          onChange={e => setDraft(limitName(e.target.value))}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); saveEdit() } }}/>
      </div>
      {error && <p className="name-error" role="alert">{error}</p>}
      <div className="solo-name-actions">
        <button type="button" className="name-save-btn" onClick={saveEdit}>Save</button>
        <button type="button" className="name-cancel-btn" onClick={cancelEdit}>Cancel</button>
      </div>
    </div> : null}
    {vs && <p className="touch-tip">On touchscreens, swipe on your half to move.</p>}
    <Action icon={vs ? <PlayersIcon/> : <PlayIcon/>} onClick={() => start(vs ? 'versus' : 'solo')}>{vs ? 'Start match' : 'Play'}</Action>
  </Dialog>
}

export default function Menu({ prefs, change, start, watch, online }: MenuProps) {
  const [page, setPage] = useState<MenuPage>(null)
  const open = (target: MenuPage) => {
    audio.unlock()
    audio.play('open')
    setPage(target)
  }
  const dismiss = () => setPage(null)
  const toggleSound = () => {
    audio.unlock()
    audio.levels(!prefs.muted, prefs.music, prefs.effects)
    change({ muted: !prefs.muted })
    audio.play('select')
  }
  return <motion.main className="menu-screen absolute inset-0 overflow-hidden" exit={{opacity: 0}} transition={{duration: 0.19}}>
    <MenuArt/>
    <header className="menu-header flex items-center justify-between">
      <div className="record flex items-center">
        <TrophyIcon/>
        <div><span>Best score</span><strong>{prefs.best.toLocaleString('en-US')}</strong></div>
      </div>
      <div className="menu-tools flex">
        <IconButton label={prefs.muted ? 'Unmute' : 'Mute'} onClick={toggleSound}>{prefs.muted ? <VolumeX/> : <Volume2/>}</IconButton>
        <IconButton label="Settings" onClick={() => open('settings')}><Settings className="gear-icon"/></IconButton>
      </div>
    </header>
    <div className="menu-body">
      <motion.div className="logo-wrap" initial={{opacity: 0.3, x: -55, scale: 1.06}} animate={{opacity: 1, x: 0, scale: 1}} transition={{duration: 0.47, ease:[0.19, 1, 0.22, 1]}}>
        <Logo/>
      </motion.div>
      <motion.nav aria-label="Main menu" className="main-choices" initial={{opacity: 0.4, y: 19}} animate={{opacity: 1, y: 0}} transition={{delay: 0.08, duration: 0.44, ease:'easeOut'}}>
        <Action arrows icon={<PlayIcon/>} className="play-now" onClick={() => start('solo')}>Play</Action>
        <Action tone="blue" arrows icon={<PlayersIcon/>} className="multiplayer" onClick={() => open('versus')}>Multiplayer</Action>
        <Action tone="violet" arrows icon={<Globe strokeWidth={2.6}/>} className="online-choice" onClick={online}>Online multiplayer</Action>
        <div className="minor-choices">
          <button onClick={() => open('characters')}><Shirt/>Characters</button>
          <i/>
          <button onClick={() => open('help')}><CircleHelp/>How to play</button>
        </div>
      </motion.nav>
    </div>
    <AnimatePresence>
      {page === 'settings' && <SettingsPanel key="settings" {...{prefs, change, dismiss}} />}
      {page === 'help' && <HowTo key="help" {...{dismiss, watch}} femaleName={prefs.femaleName}/>}
      {(page === 'characters' || page === 'versus') && <Characters key={page} vs={page === 'versus'} {...{prefs, change, start, dismiss}}/>}
    </AnimatePresence>
  </motion.main>
}