import { useEffect, useId, useRef, useState } from 'react'
import { Sparkles, UserPen } from 'lucide-react'
import { MAX_NAME_LENGTH, limitName, nameError } from '../game/names'

// The only input that edits the girl character's name. There is deliberately no
// matching input for KABIN anywhere in the game.
export function FemaleNameField({ value, onChange, onValidity, compact = false, hint }: {
  value: string
  onChange: (name: string) => void
  onValidity?: (valid: boolean) => void
  compact?: boolean
  hint?: string
}) {
  const id = useId()
  const [draft, setDraft] = useState(value)
  const focused = useRef(false)
  const error = nameError(draft)
  const valid = error === ''

  useEffect(() => { onValidity?.(valid) }, [valid, onValidity])
  useEffect(() => { if (!focused.current) setDraft(value) }, [value])

  return <div className={`female-name ${compact ? 'compact' : ''}`}>
    <div className="female-name-label">
      <label htmlFor={id}><UserPen size={15}/> Girl’s name <small>(she is Player 1)</small></label>
      <span className={draft.trim().length > 0 && draft.trim().length <= MAX_NAME_LENGTH ? '' : 'bad'}>{[...draft.trim()].length}/{MAX_NAME_LENGTH}</span>
    </div>
    <div className={`female-name-input ${!valid && draft !== value ? 'invalid' : ''}`}>
      <Sparkles size={17} aria-hidden="true"/>
      <input id={id} value={draft} type="text" maxLength={15} aria-label="Female character name" aria-invalid={!valid}
        placeholder="Mamitha" autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="done"
        onFocus={() => { focused.current = true }}
        onChange={e => {
          const next = limitName(e.target.value)
          setDraft(next)
          const problem = nameError(next)
          if (!problem) onChange(next.trim())
        }}
        onBlur={() => {
          focused.current = false
          if (valid) {
            const clean = draft.trim().replace(/\s+/gu, ' ')
            setDraft(clean)
            onChange(clean)
          } else setDraft(value)
        }}
        onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }}/>
    </div>
    {!valid && draft !== value
      ? <p className="name-error">{error}</p>
      : hint ? <p className="name-hint">{hint}</p> : null}
  </div>
}
