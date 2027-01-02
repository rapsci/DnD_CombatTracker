import { useState } from 'react'
import {
  addDie, DICE, emptyPool, fits, formulaOf, isDropped, MAX_DICE, MAX_MODIFIER, modeOf, reroll, ROLL_MODES, rollPool, sizeOf,
  solidsOf, totalOf, valueOf, type DieKind, type Pool, type RollMode, type Throw,
} from '../domain/dice'
import { DiceTray, DieIcon } from './DiceTray'
import { signed } from './text'

export interface DiceRollerProps {
  /** liegt in App, damit die Auswahl beim Schließen bleibt */
  pool: Pool
  setPool: (pool: Pool) => void
}

const MODES: Record<RollMode, string> = { normal: 'Normal', advantage: 'Advantage', disadvantage: 'Disadvantage' }

/** Würfel auswählen und werfen, auf der Seite "Dice" und als Dialog über Adventure und Kampf */
export function DiceRoller({ pool, setPool }: DiceRollerProps) {
  const [thrown, setThrown] = useState<Throw | null>(null)
  const [rolling, setRolling] = useState(false)
  const roll = (next: Throw) => {
    setThrown(next)
    setRolling(true)
  }
  const again = (id: number) => thrown && roll(reroll(thrown, id))
  const mode = modeOf(pool)
  const hasD20 = !!pool.counts.d20
  const full = DICE.some((kind) => !fits(addDie(pool, kind, 1)))
  const setModifier = (modifier: number) => setPool({ ...pool, modifier })

  return (
    <div className="dice">
      <div className="throw">
        <div className="tray">
          <DiceTray thrown={thrown} rolling={rolling} onSettled={() => setRolling(false)} onPick={again} />
          {!thrown && <p>Choose your dice and roll.</p>}
        </div>
        <div className="outcome">
          <div role="status">
            {rolling ? <small>Rolling…</small> : thrown && (
              <>
                <strong>{totalOf(thrown)}</strong>
                <small>{formulaOf(thrown)}</small>
              </>
            )}
          </div>
          <button className="primary" disabled={!sizeOf(pool)} onClick={() => roll(rollPool(pool))}>Roll</button>
        </div>
      </div>

      <div className="choose">
        <ul className="dice-kinds">
          {DICE.map((kind) => (
            <DieCount key={kind} kind={kind} pool={pool} setPool={setPool} />
          ))}
          <li><button className="clear" onClick={() => setPool(emptyPool)}>Clear</button></li>
        </ul>
        {full && <small role="status">The tray holds up to {MAX_DICE} dice.</small>}
        <div className="modes" role="group" aria-label="d20 rolls">
          {ROLL_MODES.map((m) => (
            <button
              key={m} aria-pressed={mode === m} disabled={!hasD20 || !fits({ ...pool, mode: m })}
              onClick={() => setPool({ ...pool, mode: m })}
            >
              {MODES[m]}
            </button>
          ))}
        </div>
        <small>
          {!hasD20 ? 'Advantage needs a d20.'
            : mode === 'normal' ? 'Each d20 is rolled once.'
            : `Each d20 is rolled twice, the ${mode === 'advantage' ? 'higher' : 'lower'} one counts.`}
        </small>
        <div className="modifier">
          <span>Modifier</span>
          <span className="stepper">
            <button aria-label="Lower modifier" disabled={pool.modifier <= -MAX_MODIFIER} onClick={() => setModifier(pool.modifier - 1)}>−</button>
            <span>{signed(pool.modifier)}</span>
            <button aria-label="Raise modifier" disabled={pool.modifier >= MAX_MODIFIER} onClick={() => setModifier(pool.modifier + 1)}>+</button>
          </span>
        </div>
      </div>

      {thrown && (
        <div className="rolled">
          <small>Tap a die to roll only that one again.</small>
          <div className="chips">
            {thrown.dice.map((die) => {
              const dropped = !rolling && isDropped(die, thrown)
              const value = rolling && thrown.fresh.includes(die.id) ? '…' : valueOf(die)
              return (
                <button
                  key={die.id} className={dropped ? 'chip dropped' : 'chip'} disabled={rolling}
                  aria-label={`Roll ${die.kind} again, now ${value}${dropped ? ', not counted' : ''}`}
                  onClick={() => again(die.id)}
                >
                  {die.kind} <b>{value}</b>
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

function DieCount({ kind, pool, setPool }: DiceRollerProps & { kind: DieKind }) {
  const count = pool.counts[kind] ?? 0
  const more = addDie(pool, kind, 1)
  return (
    <li className={count ? 'some' : undefined}>
      <button aria-label={`Add ${kind}, ${count} chosen`} disabled={!fits(more)} onClick={() => setPool(more)}>
        <DieIcon solid={solidsOf(kind)[0]} />
        <span>{count > 0 && <b>{count}</b>}{kind}</span>
      </button>
      <button className="less" aria-label={`Remove ${kind}`} disabled={!count} onClick={() => setPool(addDie(pool, kind, -1))}>−</button>
    </li>
  )
}
