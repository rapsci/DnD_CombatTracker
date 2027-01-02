import { useState } from 'react'
import { crOf, xpOf } from '../domain/challenge'
import { budgetOf, DIFFICULTIES, difficultyOf, fitting } from '../domain/levels'
import { filterMonsters, mergeMonsters, SRD_MONSTERS, templateOf, type Monster } from '../domain/monsters'
import { CREATURE_TYPES, type Adventure, type Combat, type CreatureType, type Template } from '../domain/types'
import { NumberField } from './NumberField'
import { SelectField } from './SelectField'
import { number } from './text'
import { Token } from './Token'

interface Props {
  adventure: Adventure
  combat: Combat
  ownMonsters: Monster[]
  onAdd: (template: Template, count: number) => void
}

/** So viele stehen in der Liste, der Kreaturentyp grenzt sie weiter ein */
const MAX_SHOWN = 30

/** Monster, die zum XP-Budget der Gruppe noch dazupassen */
export function SuggestPanel({ adventure, combat, ownMonsters, onAdd }: Props) {
  /** null = zugeklappt */
  const [goal, setGoal] = useState<(typeof DIFFICULTIES)[number] | null>(null)
  const [count, setCount] = useState('1')
  const [type, setType] = useState<CreatureType | ''>('')
  const budget = budgetOf(adventure, combat)
  const n = Math.max(1, Math.min(30, Math.trunc(Number(count)) || 1))
  const used = difficultyOf(adventure, combat)?.weighted ?? 0

  const list = () => {
    if (!goal || !budget) return null
    const limit = budget.budgets[DIFFICULTIES.indexOf(goal)]
    const fits = fitting(adventure, combat, goal, filterMonsters(mergeMonsters(SRD_MONSTERS, ownMonsters), { type }), n)
    return (
      <>
        <p role="status">
          <strong>{number(Math.max(0, limit - used))} XP left</strong>{' '}
          <small>of {number(limit)} for {goal}{used > 0 && `, ${number(used)} used`}</small>
        </p>
        <div className="row">
          <SelectField label="Creature type" value={type} onChange={setType} options={CREATURE_TYPES} none="All" />
          <NumberField label="Count" value={count} onChange={setCount} />
        </div>
        {fits.length === 0 && <p className="hint">Nothing fits. Many enemies at once count for more than their XP, so try fewer of them or a higher difficulty.</p>}
        <ul className="list suggestions">
          {fits.slice(0, MAX_SHOWN).map((m) => (
            <li key={m.name}>
              <Token c={{ ...m, kind: 'monster' }} />
              <span className="entry">
                <strong>{m.name}</strong>
                <small>{crOf(m) && `CR ${crOf(m)} · `}{number((xpOf(m) ?? 0) * n)} XP · AC {m.ac} · HP {m.hp}</small>
              </span>
              <button aria-label={`Add ${n} × ${m.name}`} onClick={() => onAdd(templateOf(m, 'enemy'), n)}>
                Add{n > 1 && ` ${n}`}
              </button>
            </li>
          ))}
        </ul>
        {fits.length > MAX_SHOWN && (
          <small className="hint">The {MAX_SHOWN} strongest of {fits.length}. Choose a creature type to see others.</small>
        )}
      </>
    )
  }

  return (
    <section className="panel">
      <h2>Fits the party</h2>
      {!budget ? (
        <p className="hint">Add characters to the party to get suggestions for their level.</p>
      ) : budget.noLevel.length ? (
        <p className="hint">Set the level of {budget.noLevel.join(', ')} in the party to get suggestions.</p>
      ) : (
        <>
          <small className="hint">Monsters that keep this fight within</small>
          <div className="row" role="group" aria-label="Difficulty">
            {DIFFICULTIES.map((d) => (
              <button key={d} aria-pressed={goal === d} onClick={() => setGoal(goal === d ? null : d)}>{d}</button>
            ))}
          </div>
          {list()}
        </>
      )}
    </section>
  )
}
