import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { motion } from 'framer-motion'
import { Check, ChevronDown, Copy, Crown, DoorOpen, LoaderCircle, LogIn, Plus, RotateCcw, Server, Wifi, WifiOff } from 'lucide-react'
import { audio } from '../game/audio'
import { KABIN_NAME, labelFor } from '../game/names'
import type { Player } from '../game/session'
import { online } from '../online/client'
import type { Link, OnlineState } from '../online/client'
import { CODE_LENGTH, cleanCode } from '../online/protocol'
import type { Preferences } from '../preferences'
import { Action, Dialog } from './Controls'
import { MenuArt, Models } from './Menu'
import { FemaleNameField } from './FemaleName'
import OnlineGame from './OnlineGame'

type Props = {
  prefs: Preferences
  change: (patch: Partial<Preferences>) => void
  home: () => void
}
type Page = 'choose' | 'create' | 'join'

export function ConnectionPill({ link, latency }: { link: Link; latency: number | null }) {
  if (link === 'idle') return null
  const label = link === 'online' ? `Connected${latency === null ? '' : ` · ${latency} ms`}`
    : link === 'connecting' ? 'Connecting…' : link === 'reconnecting' ? 'Reconnecting…' : 'Offline'
  return <span className={`link-pill link-${link}`} role="status">
    {link === 'failed' ? <WifiOff/> : <Wifi/>}{label}
  </span>
}

function Picker({ value, choose, femaleName, onFemaleName, onValidity }: {
  value: Player
  choose: (p: Player) => void
  femaleName: string
  onFemaleName: (name: string) => void
  onValidity: (valid: boolean) => void
}) {
  return <>
    <div className="roster compact" role="group" aria-label="Your character">
      <Models selected={value}/>
      {([1, 2] as const).map(id => <button key={id} type="button" className="player-info" aria-pressed={id === value}
        onClick={() => { audio.play('select'); choose(id) }}>
        <strong className="given-name">{id === 1 ? femaleName : KABIN_NAME}</strong>{id === value && <span className="selected-check"><Check size={17} strokeWidth={4}/></span>}
      </button>)}
    </div>
    {value === 1 && <FemaleNameField compact value={femaleName} onChange={onFemaleName} onValidity={onValidity}
      hint="Used in the lobby, during the race and on the results screen."/>}
  </>
}

function Waiting({ children }: { children: ReactNode }) {
  return <p className="waiting" role="status"><LoaderCircle className="spin"/>{children}</p>
}

function ServerStatus({ state }: { state: OnlineState }) {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    setSlow(false)
    if (state.link !== 'connecting') return
    const timer = window.setTimeout(() => setSlow(true), 4000)
    return () => clearTimeout(timer)
  }, [state.link])
  return <>
    {state.link === 'connecting' && <Waiting>{slow ? 'Waking the game server… free hosting can take about a minute.' : 'Connecting…'}</Waiting>}
    {state.error && <p className="online-error" role="alert">{state.error.message}</p>}
  </>
}

// Lets the player point the game at their own server (the deployed backend, or
// the game server running on another computer on the same Wi-Fi).
function ServerBox({ autoOpen = false }: { autoOpen?: boolean }) {
  const [open, setOpen] = useState(autoOpen)
  const [value, setValue] = useState(() => online.savedServerAddress())
  const [note, setNote] = useState<{ ok: boolean | null; text: string }>({ ok: null, text: '' })
  const [testing, setTesting] = useState(false)
  const [copied, setCopied] = useState(false)
  useEffect(() => { if (autoOpen) setOpen(true) }, [autoOpen])
  const save = async () => {
    const saved = online.setServerUrl(value)
    if (value.trim() && !saved) {
      setNote({ ok: false, text: 'That doesn’t look like an address. Example: https://your-name.onrender.com' })
      return
    }
    setTesting(true)
    setNote({ ok: null, text: saved ? 'Testing… a free server that was asleep can take up to a minute to wake up.' : 'Using automatic detection. Testing…' })
    const result = await online.check()
    setTesting(false)
    setNote({ ok: result.ok, text: result.message })
  }
  const saved = online.savedServerAddress()
  return <div className="server-box">
    <button type="button" className="server-toggle" aria-expanded={open} onClick={() => setOpen(o => !o)}>
      <Server size={15}/> Server settings <ChevronDown size={15} className={open ? 'flip' : ''}/>
    </button>
    {open && <>
      <p className="server-current">Address in use: {online.serverTarget() || 'automatic'}</p>
      <label htmlFor="server-url">Server address</label>
      <input id="server-url" value={value} onChange={e => setValue(e.target.value)}
        placeholder="https://your-name.onrender.com" autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false}/>
      <div className="server-row">
        <button type="button" className="server-save" disabled={testing} onClick={() => void save()}>{testing ? 'Testing…' : 'Save & test'}</button>
        {value && <button type="button" className="server-clear" disabled={testing} onClick={() => { setValue(''); online.setServerUrl(''); setNote({ ok: null, text: 'Using automatic detection.' }) }}>Automatic</button>}
      </div>
      {note.text && <p className={`server-note ${note.ok === true ? 'ok' : note.ok === false ? 'bad' : ''}`} role="status">{note.text}</p>}
      {note.ok && saved && <button type="button" className="server-copy" onClick={e => {
        const link = `${location.origin}${location.pathname}?server=${encodeURIComponent(saved)}`
        void copyText(link, e.currentTarget.parentElement!).then(done => { if (done) { setCopied(true); window.setTimeout(() => setCopied(false), 1800) } })
      }}>{copied ? <><Check size={14}/> Link copied</> : <><Copy size={14}/> Copy setup link for another device</>}</button>}
      <p className="server-help">Enter the address of your <b>game server</b> (for example your Render address) — not the address of this game page. Leave it empty for automatic detection.</p>
    </>}
  </div>
}

async function copyText(text: string, holder: HTMLElement) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // Plain-http pages (testing on a local network) have no clipboard API.
    const area = document.createElement('textarea')
    area.value = text
    area.className = 'clipboard-helper'
    holder.append(area)
    area.select()
    const done = document.execCommand('copy')
    area.remove()
    return done
  }
}

function Lobby({ state, leave, femaleName }: { state: OnlineState; leave: () => void; femaleName: string }) {
  const { room, you, lastResult } = state
  const [copied, setCopied] = useState(false)
  if (!room || !you) return null
  const me = room.players.find(p => p.character === you)
  const rival = room.players.find(p => p.character !== you)
  const ready = room.players.length === 2 && room.players.every(p => p.connected)
  const over = room.stage === 'over'
  return <Dialog title="Room" className="online-panel lobby">
    <ConnectionPill link={state.link} latency={state.latency}/>
    <div className="room-code">
      <strong aria-label={`Room code ${room.code.split('').join(' ')}`}>{room.code}</strong>
      <button type="button" onClick={e => {
        void copyText(room.code, e.currentTarget.parentElement!).then(ok => {
          if (!ok) return
          setCopied(true)
          audio.play('select')
          window.setTimeout(() => setCopied(false), 1800)
        })
      }}>{copied ? <><Check/> Copied</> : <><Copy/> Copy code</>}</button>
    </div>
    {over && lastResult && <p className="explain">{lastResult.winner ? `${labelFor(lastResult.winner, lastResult.racers.find(r => r.character === lastResult.winner)?.name)} won the last race.` : 'The last race was a draw.'}</p>}
    <ul className="seats">
      {room.players.map(p => <li key={p.character} className={p.connected ? '' : 'away'}>
        <i className={`portrait portrait-${p.character}`} aria-hidden="true"/>
        <b>{labelFor(p.character, p.name)}</b>
        <span>{p.host && <><Crown/>Host · </>}{p.character === you ? 'You' : p.connected ? 'Connected' : 'Reconnecting…'}</span>
      </li>)}
      {!rival && <li className="empty">
        <i className="portrait" aria-hidden="true"/>
        <b>{you === 2 ? femaleName : KABIN_NAME}</b>
        <span>Not joined yet</span>
      </li>}
    </ul>
    {!rival && <Waiting>Waiting for another player. Send them the code, then they tap Join room.</Waiting>}
    {state.error && <p className="online-error" role="alert">{state.error.message}</p>}
    {over && rival ? <>
      <Action icon={<RotateCcw/>} disabled={me?.rematch} onClick={() => { audio.unlock(); online.rematch() }}>
        {me?.rematch ? 'Waiting…' : 'Rematch'}
      </Action>
      {rival.rematch && !me?.rematch && <p className="explain">{labelFor(rival.character, rival.name)} wants a rematch!</p>}
    </> : me?.host ? <Action disabled={!ready} onClick={() => { audio.unlock(); audio.play('start'); online.start() }}>Start match</Action>
      : rival && <Waiting>Waiting for {labelFor(rival.character, rival.name)} to start the match.</Waiting>}
    <button type="button" className="text-button" onClick={leave}><DoorOpen/> Leave room</button>
  </Dialog>
}

export default function Online({ prefs, change, home }: Props) {
  const state = useSyncExternalStore(online.subscribe, online.get)
  const { room, match, you } = state
  const [page, setPage] = useState<Page>('choose')
  const [character, setCharacter] = useState<Player>(prefs.player)
  const [femaleName, setFemaleName] = useState(prefs.femaleName)
  const [nameValid, setNameValid] = useState(true)
  const [code, setCode] = useState('')
  const editFemale = useCallback((name: string) => { setFemaleName(name); change({ femaleName: name }) }, [change])
  const busy = state.link === 'connecting'
  // Once a connection has failed, keep the server settings on screen: saving a new
  // address clears the failure, and the box must not disappear while it tests.
  const [boxShown, setBoxShown] = useState(false)
  useEffect(() => { if (state.link === 'failed') setBoxShown(true) }, [state.link])

  useEffect(() => { online.resume() }, [])
  // The host's character is taken: switch to the free one for the next try.
  useEffect(() => {
    if (state.error?.code === 'taken') setCharacter(c => c === 1 ? 2 : 1)
  }, [state.error])

  const go = (next: Page) => { online.clearError(); audio.play('open'); setBoxShown(false); setPage(next) }
  const quit = () => { online.leave(); home() }
  const leaveRoom = () => { audio.play('select'); online.leave(); setPage('choose') }
  const join = (event: FormEvent) => {
    event.preventDefault()
    if (code.length !== CODE_LENGTH || busy || !nameValid) return
    audio.unlock()
    online.join(code, character, femaleName)
  }

  if (room && you && match) return <OnlineGame key={match.id} {...{ match, state, prefs, change }} onQuit={quit}/>

  return <motion.main className="menu-screen online-screen absolute inset-0 overflow-hidden"
    initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.19 }}>
    <MenuArt/>
    {room ? <Lobby key="lobby" state={state} femaleName={femaleName} leave={leaveRoom}/>
      : state.link === 'reconnecting' ? <Dialog key="back" title="Online" className="online-panel">
        <Waiting>Rejoining your room…</Waiting>
        <button type="button" className="text-button" onClick={leaveRoom}>Cancel</button>
      </Dialog>
      : page === 'choose' ? <Dialog key="choose" title="Online multiplayer" className="online-panel" dismiss={quit}>
        <p className="explain">Race a friend from anywhere. Each of you plays on your own phone or laptop.</p>
        {state.error && <p className="online-error" role="alert">{state.error.message}</p>}
        <Action icon={<Plus strokeWidth={3}/>} onClick={() => go('create')}>Create room</Action>
        <Action tone="blue" icon={<LogIn strokeWidth={3}/>} onClick={() => go('join')}>Join room</Action>
        <ServerBox/>
      </Dialog>
      : page === 'create' ? <Dialog key="create" title="Create room" className="online-panel" dismiss={() => { online.leave(); go('choose') }}>
        <p className="explain">Choose your character.</p>
        <Picker value={character} choose={setCharacter} femaleName={femaleName} onFemaleName={editFemale} onValidity={setNameValid}/>
        <ServerStatus state={state}/>
        {boxShown && <ServerBox autoOpen/>}
        <Action disabled={busy || (character === 1 && !nameValid)} onClick={() => { audio.unlock(); online.create(character, femaleName) }}>Create room</Action>
      </Dialog>
      : <Dialog key="join" title="Join room" className="online-panel" dismiss={() => { online.leave(); go('choose') }}>
        <form onSubmit={join} className="join-form">
          <label htmlFor="room-code">Room code</label>
          <input id="room-code" value={code} onChange={e => { setCode(cleanCode(e.target.value)); online.clearError() }}
            maxLength={12} autoCapitalize="characters" autoComplete="off" autoCorrect="off" spellCheck={false}
            enterKeyHint="go" placeholder="ABCDE"/>
          <Picker value={character} choose={setCharacter} femaleName={femaleName} onFemaleName={editFemale} onValidity={setNameValid}/>
          <ServerStatus state={state}/>
          <Action type="submit" disabled={code.length !== CODE_LENGTH || busy || (character === 1 && !nameValid)}>Join room</Action>
        </form>
        {boxShown && <ServerBox autoOpen/>}
      </Dialog>}
  </motion.main>
}
