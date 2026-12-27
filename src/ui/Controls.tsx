import { useEffect, useRef } from 'react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { motion } from 'framer-motion'
import { FastForward, Magnet, Pause, Shield, Timer, X, Zap } from 'lucide-react'
import type { Power } from '../game/course'
import { powerInfo } from '../game/course'
import { audio } from '../game/audio'

export function PlayIcon() {
  return <svg viewBox="0 0 36 40" fill="currentColor" aria-hidden="true"><path d="M3 5Q3-.6 8.2 1.8L33 16.2Q37.7 19.6 33 23.1L8.2 37.9Q3 40.5 3 35Z"/></svg>
}

export function PlayersIcon() {
  return <svg viewBox="0 0 46 36" fill="currentColor" aria-hidden="true">
    <circle cx="16.6" cy="9.8" r="8.4"/><path d="M.8 31.9Q1.3 20.5 16.6 20.5Q32 20.5 32.5 31.9Q32.5 34.4 29.9 34.4H3.4Q.8 34.4.8 31.9Z"/>
    <path d="M27.2 5.2C33 1 40 4.6 40 11.2C40 17.2 33 21.2 27 16.3A12.9 12.9 0 0 0 27.2 5.2ZM30 21.3Q45.6 20.7 45.6 31Q45.6 33.5 43.1 33.5H35.6Q35.8 25.7 30 21.3Z"/>
  </svg>
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement>
type ActionProps = ButtonProps & { tone?: 'yellow' | 'blue' | 'violet' | 'dark'; icon?: ReactNode; arrows?: boolean }

export function Action({ className = '', tone = 'yellow', icon, arrows = false, children, ...props }: ActionProps) {
  return <button type="button" className={`action action-${tone} ${className}`} {...props}>
    <span className="action-surface" aria-hidden="true">
      {arrows && <svg className="action-arrows" viewBox="0 0 43 43" fill="currentColor" aria-hidden="true">
        <path opacity=".6" d="M0 0 H11 L24 21.5 11 43 H0 L13 21.5Z"/>
        <path d="M17 0 H28 L41 21.5 28 43 H17 L30 21.5Z"/>
      </svg>}
    </span>
    {icon && <span className="action-icon">{icon}</span>}
    <span className="action-title">{children}</span>
  </button>
}

export function IconButton({ label, className = '', children, ...props }: ButtonProps & {label: string}) {
  return <button type="button" title={label} aria-label={label} className={'icon-button ' + className} {...props}>{children}</button>
}

export function PowerIcon({ kind }: { kind: Power }) {
  return <span className="power-icon" style={{color: powerInfo[kind].color}}>
    {kind === 'boost' && <Zap fill="currentColor" />}
    {kind === 'shield' && <Shield />}
    {kind === 'magnet' && <Magnet />}
    {kind === 'slow' && <Timer />}
    {kind === 'double' && <b>2x</b>}
  </span>
}

export function CoinIcon() {
  return <span aria-hidden="true" className="coin-icon" />
}

export function SkipButton({ onSkip }: { onSkip: () => void }) {
  return <button className="skip" onClick={onSkip}>Skip intro <FastForward size={18} fill="currentColor"/></button>
}

export function PauseButton({ onPause }: { onPause: () => void }) {
  return <IconButton label="Pause" onClick={onPause} className="pause-button"><Pause fill="currentColor"/></IconButton>
}

type DialogProps = { title: ReactNode; children: ReactNode; dismiss?: () => void; className?: string }

export function Dialog({ title, children, dismiss, className = '' }: DialogProps) {
  const holder = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = holder.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return <motion.dialog ref={holder} aria-label={typeof title === 'string' ? title : undefined} className="dialog-screen" initial={{ opacity: 0 }}
    animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}
    onCancel={e => { e.preventDefault(); dismiss?.() }}
    onClick={e => { if (e.target === e.currentTarget) dismiss?.() }}>
    <motion.section className={`panel ${className}`} initial={{ opacity: 0, y: 25, scale: 0.91 }}
      animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8, scale: 0.96 }}
      transition={{ duration: 0.24, ease: [0.18, 0.8, 0.24, 1] }}>
      {dismiss && <IconButton label="Close" className="close-button" onClick={() => { audio.play('select'); dismiss() }}><X /></IconButton>}
      <h2 className="panel-title">{title}</h2>
      {children}
    </motion.section>
  </motion.dialog>
}