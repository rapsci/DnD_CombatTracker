import { useState } from 'react'
import { awardXp, pendingAward } from '../domain/encounters'
import { levelUpOf } from '../domain/levels'
import type { Adventure, Encounter } from '../domain/types'
import { count, membersOf, nameList, number } from './text'

interface ToastProps {
  adventure: Adventure
  encounter: Encounter
  setAdventure: (fn: (a: Adventure) => Adventure) => void
  onShowParty: () => void
  onClose: () => void
}

/** Bietet nach dem Kampf die XP an und sagt danach, wer aufsteigt. Später geht beides noch am Encounter und im Party-Reiter. */
export function AwardToast({ adventure, encounter, setAdventure, onShowParty, onClose }: ToastProps) {
  const [step, setStep] = useState<'offer' | 'awarded'>('offer')
  const award = step === 'offer' ? pendingAward(adventure, encounter) : null
  const rising = step === 'awarded'
    ? membersOf(adventure, encounter.awarded?.members ?? []).filter((m) => levelUpOf(m) !== null)
    : []
  return (
    <div className="toast" role="status">
      {award ? (
        <>
          <span><strong>{number(award.each)} XP each</strong> <small>for {nameList(award.members)}</small>
            {award.unknown > 0 && (
              <small>{count(award.unknown, 'defeated enemy', 'defeated enemies')} without XP</small>
            )}
          </span>
          <div className="row">
            <button onClick={onClose}>Not now</button>
            <button
              className="primary"
              onClick={() => {
                setAdventure((a) => awardXp(a, encounter.id))
                setStep('awarded')
              }}
            >
              Award XP
            </button>
          </div>
        </>
      ) : rising.length > 0 && (
        <>
          <span><strong>Level up:</strong> {nameList(rising)}</span>
          <div className="row">
            <button onClick={onClose}>Close</button>
            <button
              onClick={() => {
                onShowParty()
                onClose()
              }}
            >
              Show party
            </button>
          </div>
        </>
      )}
    </div>
  )
}
