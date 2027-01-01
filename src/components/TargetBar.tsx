import { useState } from 'react'
import { damageMany, heal, setCondition, type Target } from '../domain/combat'
import type { Combat } from '../domain/types'
import { ConditionPicker } from './ConditionPicker'

export type Share = 'full' | 'half'

interface Props {
  state: Combat
  targets: Target[]
  change: (fn: (c: Combat) => Combat) => void
  /** beendet den Zielmodus */
  onDone: () => void
}

/** Wirkt auf alle gewählten Ziele in einem Schritt, ein Undo nimmt alles zurück. */
export function TargetBar({ state, targets, change, onDone }: Props) {
  const [amount, setAmount] = useState('')
  const [picking, setPicking] = useState(false)
  const value = Math.floor(Number(amount))
  const ready = targets.length > 0 && value > 0

  const apply = (fn: (c: Combat) => Combat) => {
    change(fn)
    onDone()
  }
  const dealDamage = () => apply((s) => damageMany(s, targets, value))

  return (
    <div className="target-bar" role="group" aria-label="Selected targets">
      <div className="group-head">
        {targets.length ? (
          <>
            <strong>{targets.length} {targets.length === 1 ? 'target' : 'targets'}</strong>
            <small className="hint">Half applies to damage only.</small>
          </>
        ) : (
          <strong className="hint-start">Tap Full or Half on each target</strong>
        )}
        <button onClick={onDone}>Cancel</button>
      </div>
      <div className="actions">
        <input
          className="amount"
          type="number"
          inputMode="numeric"
          min="0"
          placeholder="HP"
          aria-label="Amount for all targets"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && ready && dealDamage()}
        />
        <button className="damage" disabled={!ready} onClick={dealDamage}>Damage</button>
        <button
          className="heal"
          disabled={!ready}
          onClick={() => apply((s) => targets.reduce((acc, t) => heal(acc, t.id, value), s))}
        >
          Heal
        </button>
        <button aria-expanded={picking} disabled={!targets.length} onClick={() => setPicking(!picking)}>
          + Condition
        </button>
      </div>
      {picking && targets.length > 0 && (
        <ConditionPicker
          state={state}
          onPick={(name, duration) =>
            apply((s) => targets.reduce((acc, t) => setCondition(acc, t.id, name, duration), s))}
        />
      )}
    </div>
  )
}
