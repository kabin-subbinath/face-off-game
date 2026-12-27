import { useCallback, useEffect, useState } from 'react'
import { AnimatePresence, MotionConfig } from 'framer-motion'
import { audio } from './game/audio'
import type { Mode } from './game/session'
import { load, store } from './preferences'
import type { Preferences } from './preferences'
import Menu from './ui/Menu'
import Cinematic from './ui/Cinematic'
import Game from './ui/Game'
import Online from './ui/Online'
import { online } from './online/client'

type Screen = 'menu' | 'intro' | 'game' | 'online'

export default function App() {
  const [prefs, setPrefs] = useState(load)
  // A reload during an online match goes straight back to it.
  const [screen, setScreen] = useState<Screen>(() => online.hasSeat() ? 'online' : 'menu')
  const [mode, setMode] = useState<Mode | null>(null)
  const change = useCallback((patch: Partial<Preferences>) => {
    setPrefs(current => ({ ...current, ...patch }))
  }, [])

  useEffect(() => {
    store(prefs)
    audio.levels(prefs.muted, prefs.music, prefs.effects)
  }, [prefs])

  useEffect(() => {
    // Signboard text is painted on canvas, so fetch the Tamil font early.
    void document.fonts?.load('700 48px "Noto Sans Tamil"', 'தமிழ்')
    const intro = matchMedia('(max-aspect-ratio: 4/5)').matches ? 'lab-vertical' : 'heist'
    const images = ['skyline', intro, 'awaken'].map(art => {
      const image = new Image()
      image.src = `/art/${art}.webp`
      return image
    })
    return () => {
      images.length = 0
      audio.dispose()
    }
  }, [])

  useEffect(() => {
    const update = () => {
      if (document.hidden) audio.setTheme('silent')
      else if (screen === 'online') audio.setTheme(online.get().match ? 'run' : 'menu')
      else if (screen !== 'game') audio.setTheme(screen === 'menu' ? 'menu' : 'story')
    }
    update()
    document.addEventListener('visibilitychange', update)
    return () => document.removeEventListener('visibilitychange', update)
  }, [screen])

  const start = (next: Mode | null) => {
    audio.unlock()
    audio.play('start')
    setMode(next)
    setScreen(next && prefs.seenStory ? 'game' : 'intro')
  }
  const endIntro = () => {
    change({ seenStory: true })
    setScreen(mode ? 'game' : 'menu')
  }
  const home = () => {
    audio.play('select')
    setScreen('menu')
  }

  return <MotionConfig reducedMotion="user">
    <AnimatePresence mode="wait">
      {screen === 'menu' && <Menu key="menu" {...{ prefs, change, start }} watch={() => start(null)} online={() => { audio.unlock(); audio.play('open'); setScreen('online') }}/>}
      {screen === 'online' && <Online key="online" {...{ prefs, change, home }}/>}
      {screen === 'intro' && <Cinematic key="story" onEnd={endIntro}/>}
      {screen === 'game' && mode && <Game key="race" {...{ mode, prefs, change, home }}/>}
    </AnimatePresence>
  </MotionConfig>
}