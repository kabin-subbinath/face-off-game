import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { audio } from '../game/audio'
import { SkipButton } from './Controls'

const shots = [
  { art: 'heist', caption: 'Beneath Chennai, two best friends stumble into a secret lab.', duration: 3450 },
  { art: 'heist', caption: "One curious touch, and they've stolen a mysterious diamond.", duration: 3150 },
  { art: 'awaken', caption: 'Deep in the lab, the diamond\'s guardian awakens.', duration: 3020 },
  { art: 'chase', caption: 'Now it wants the diamond back. Run!', duration: 2520 },
]

export default function Cinematic({ onEnd }: { onEnd: () => void }) {
  const [index, setIndex] = useState(0)
  const end = useRef(onEnd)
  useEffect(() => { end.current = onEnd }, [onEnd])
  const shot = shots[index]
  useEffect(() => {
    const advance = () => {
      if (index === shots.length - 1) end.current()
      else setIndex(index + 1)
    }
    const timer = window.setTimeout(advance, shot.duration)
    const key = (e: KeyboardEvent) => {
      if (e.repeat) return
      if (['Escape', 'Space', 'Enter'].includes(e.code)) {
        e.preventDefault()
        end.current()
      }
    }
    window.addEventListener('keydown', key)
    const cue = window.setTimeout(() => audio.play((['power', 'alarm', 'roar', 'start'] as const)[index]), 90)
    return () => {
      window.removeEventListener('keydown', key)
      clearTimeout(timer)
      clearTimeout(cue)
    }
  }, [index, shot.duration])
  return <motion.main className="story absolute inset-0 overflow-hidden" initial={{opacity: 0}} animate={{opacity: 1}} exit={{opacity: 0}}>
    <div className={`shot shot-${index}`} key={index}>
      <picture>
        {shot.art === 'heist' && <source media="(max-aspect-ratio: 4/5)" srcSet="/art/lab-vertical.webp"/>}
        <motion.img src={`/art/${shot.art}.webp`} alt="" className="absolute inset-0 w-full h-full object-cover"
          initial={{ scale: index === 1 ? 1.91 : index === 2 ? 1.2 : 1 }}
          animate={{ scale: index === 1 ? 2.48 : index === 2 ? 1.02 : 1.145 }}
          transition={{ duration: shot.duration / 1000, ease: 'linear' }}/>
      </picture>
      <div className="shot-overlay"/>
      <motion.p initial={{ y: 9, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>{shot.caption}</motion.p>
    </div>
    <SkipButton onSkip={onEnd}/>
    <div className="film-track" aria-hidden="true">{shots.map((s, id) => <i key={id}>
      {id <= index && <motion.span initial={{scaleX: 0}} animate={{scaleX: 1}} transition={{ duration: id < index ? 0 : s.duration / 1000, ease: 'linear'}}/>}
    </i>)}</div>
  </motion.main>
}