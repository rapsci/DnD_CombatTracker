import { useState } from 'react'
import { awardXp, pendingAward } from '../domain/encounters'
import { levelUpOf } from '../domain/levels'
import { findTreasures, hiddenAt, lootOf, merge, emptyPocket, pocketText } from '../domain/loot'
import type { Adventure, Encounter } from '../domain/types'
import { count, membersOf, nameList, number } from './text'

interface ToastProps {
  adventure: Adventure
  encounter: Encounter
  setAdventure: (fn: (a: Adventure) => Adventure) => void
  onArea: (area: 'party' | 'loot') => void
  onClose: () => void
}

/**
 * Bietet nach dem Kampf die XP an, sagt, wer aufsteigt, und bietet dann den Loot an. Später geht alles noch am Encounter,
 * in der Party und unter Loot.
 */
export function AwardToast({ adventure, encounter, setAdventure, onArea, onClose }: ToastProps) {
  const [step, setStep] = useState<'xp' | 'level' | 'loot' | 'found'>('xp')
  const award = step === 'xp' ? pendingAward(adventure, encounter) : null
  const rising = step === 'level'
    ? membersOf(adventure, encounter.awarded?.members ?? []).filter((m) => levelUpOf(m) !== null)
    : []
  const treasures = hiddenAt(lootOf(adventure), 'encounter', encounter.id)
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
            <button onClick={() => setStep('loot')}>Not now</button>
            <button
              className="primary"
              onClick={() => {
                setAdventure((a) => awardXp(a, encounter.id))
                setStep('level')
              }}
            >
              Award XP
            </button>
          </div>
        </>
      ) : rising.length > 0 ? (
        <>
          <span><strong>Level up:</strong> {nameList(rising)}</span>
          <div className="row">
            <button onClick={() => setStep('loot')}>Close</button>
            <button
              onClick={() => {
                onArea('party')
                setStep('loot')
              }}
            >
              Show party
            </button>
          </div>
        </>
      ) : step === 'found' ? (
        <>
          <span><strong>The loot is ready to hand out</strong></span>
          <div className="row">
            <button onClick={onClose}>Close</button>
            <button
              onClick={() => {
                onArea('loot')
                onClose()
              }}
            >
              Hand out
            </button>
          </div>
        </>
      ) : treasures.length > 0 && (
        <>
          <span><strong>Loot: {nameList(treasures)}</strong> <small>{pocketText(treasures.reduce(merge, emptyPocket))}</small></span>
          <div className="row">
            <button onClick={onClose}>Not now</button>
            <button
              className="primary"
              onClick={() => {
                setAdventure((a) => ({ ...a, loot: findTreasures(lootOf(a), treasures.map((t) => t.id)) }))
                setStep('found')
              }}
            >
              Found
            </button>
          </div>
        </>
      )}
    </div>
  )
}
