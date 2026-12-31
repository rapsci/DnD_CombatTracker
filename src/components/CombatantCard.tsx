import { useEffect, useId, useRef, useState } from 'react'
import * as combat from '../domain/combat'
import { conditionName, isBuff, searchConditions } from '../domain/conditions'
import { creatureTypeOf, describe, healthState, roleOf } from '../domain/identity'
import { CLASS_NAMES, CREATURE_TYPES, type ClassName, type Combat, type Combatant, type CreatureType } from '../domain/types'
import { NumberField } from './NumberField'
import { SelectField } from './SelectField'
import { SideToggle } from './SideToggle'
import { Token } from './Token'

type Change = (fn: (c: Combat) => Combat) => void

interface Props {
  c: Combatant
  state: Combat
  change: Change
}

export function CombatantCard({ c, state, change }: Props) {
  const [amount, setAmount] = useState('')
  // Beim Tippen steht der Würfelwert im Feld, sonst die Summe. null = nichts geändert
  const [draft, setDraft] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [panel, setPanel] = useState<'conditions' | 'edit' | null>(null)
  const [open, setOpen] = useState(false)
  const card = useRef<HTMLLIElement>(null)
  const bodyId = useId()

  const active = state.activeId === c.id
  const expanded = active || open
  const health = healthState(c)
  const down = health === 'down'
  const value = Math.floor(Number(amount))

  // Mit jedem Zug beginnt die Liste wieder aufgeräumt
  useEffect(() => {
    setOpen(false)
    setPanel(null)
    setAmount('')
  }, [state.activeId, state.round])

  const wasActive = useRef(active)
  useEffect(() => {
    if (active && !wasActive.current) card.current?.scrollIntoView({ block: 'nearest' })
    wasActive.current = active
  }, [active])

  const apply = (fn: typeof combat.damage) => {
    if (value > 0) change((s) => fn(s, c.id, value))
    setAmount('')
  }
  const commitRoll = () => {
    if (draft !== null) {
      const roll = draft.trim() === '' ? null : Math.trunc(Number(draft))
      change((s) => combat.setRoll(s, c.id, roll))
    }
    setDraft(null)
    setEditing(false)
  }

  return (
    <li
      ref={card}
      className={`card ${roleOf(c)} ${health} ${active ? 'active' : ''} ${expanded ? 'open' : ''}`}
      aria-current={active || undefined}
    >
      <div className="card-head">
        <div className="init">
          <input
            className="initiative"
            type="number"
            aria-label={`Initiative roll of ${c.name}`}
            title={`Enter the roll, the bonus ${signed(c.initiativeBonus)} is added`}
            placeholder={signed(c.initiativeBonus)}
            value={draft ?? (editing ? c.roll : c.initiative) ?? ''}
            onFocus={(e) => {
              setEditing(true)
              // alten Wurf markieren, damit Tippen ihn ersetzt
              const input = e.currentTarget
              setTimeout(() => document.activeElement === input && input.select())
            }}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commitRoll}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          />
          {c.roll !== undefined && (
            <small>
              ({c.roll} {c.initiativeBonus < 0 ? '−' : '+'} {Math.abs(c.initiativeBonus)})
            </small>
          )}
        </div>
        {active ? (
          <div className="summary"><Summary c={c} expanded /></div>
        ) : (
          <button className="summary" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen(!open)}>
            <Summary c={c} expanded={open} />
          </button>
        )}
      </div>

      <div className="hpbar">
        <div style={{ width: `${c.maxHp > 0 ? (c.hp / c.maxHp) * 100 : 0}%` }} />
      </div>

      {expanded && (
        <div className="card-body" id={bodyId}>
          {c.conditions.length > 0 && (
            <div className="chips">
              {c.conditions.map((k) => (
                <button
                  key={k.name}
                  className={isBuff(k.name) ? 'chip buff' : 'chip'}
                  title="Remove"
                  onClick={() => change((s) => combat.removeCondition(s, c.id, k.name))}
                >
                  {k.name}
                  {k.level !== undefined && ` ${k.level}`}
                  {k.rounds === undefined ? ' ∞' : ` (${k.rounds} rd)`} ✕
                </button>
              ))}
            </div>
          )}

          {c.kind === 'pc' && down && (
            <div className="saves">
              {(['successes', 'failures'] as const).map((key) => (
                <div key={key}>
                  <span>{key === 'successes' ? 'Successes' : 'Failures'}</span>
                  {[1, 2, 3].map((n) => (
                    <input
                      key={n}
                      type="checkbox"
                      aria-label={`${key} ${n}`}
                      checked={c.deathSaves[key] >= n}
                      onChange={(e) => change((s) => combat.setDeathSaves(s, c.id, key, e.target.checked ? n : n - 1))}
                    />
                  ))}
                </div>
              ))}
            </div>
          )}

          <div className="actions">
            <input
              className="amount"
              type="number"
              inputMode="numeric"
              min="0"
              placeholder="HP"
              aria-label={`Amount for ${c.name}`}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && apply(combat.damage)}
            />
            <button className="damage" onClick={() => apply(combat.damage)}>Damage</button>
            <button className="heal" onClick={() => apply(combat.heal)}>Heal</button>
            <button
              title="Set temporary HP to this amount"
              onClick={() => {
                if (amount !== '') change((s) => combat.setTempHp(s, c.id, value))
                setAmount('')
              }}
            >
              Temp
            </button>
          </div>

          <div className="actions secondary">
            <button aria-expanded={panel === 'conditions'} onClick={() => setPanel(panel === 'conditions' ? null : 'conditions')}>
              + Condition
            </button>
            <button aria-expanded={panel === 'edit'} onClick={() => setPanel(panel === 'edit' ? null : 'edit')}>Edit</button>
            {combat.canMove(state, c.id, -1) && (
              <button aria-label="Move up (tie)" onClick={() => change((s) => combat.move(s, c.id, -1))}>↑</button>
            )}
            {combat.canMove(state, c.id, 1) && (
              <button aria-label="Move down (tie)" onClick={() => change((s) => combat.move(s, c.id, 1))}>↓</button>
            )}
            <button className="remove" onClick={() => change((s) => combat.removeCombatant(s, c.id))}>Remove</button>
          </div>

          {panel === 'conditions' && <ConditionPicker c={c} change={change} />}
          {panel === 'edit' && <EditForm c={c} change={change} onDone={() => setPanel(null)} />}
        </div>
      )}
    </li>
  )
}

/** Alles, was man auch bei zugeklappter Karte sehen muss. Nur spans, weil es in einem Button steht. */
function Summary({ c, expanded }: { c: Combatant; expanded: boolean }) {
  const health = healthState(c)
  const { successes, failures } = c.deathSaves
  return (
    <>
      <Token c={c} down={health === 'down'} />
      <span className="who">
        <strong>{c.name}</strong>
        <small>
          <span className="role">{describe(c)}</span>
          {health !== 'healthy' && <b className="bad"> · {health === 'down' ? 'Down' : 'Bloodied'}</b>}
        </small>
        {!expanded && c.kind === 'pc' && health === 'down' && (
          <small>Death saves: {successes} passed, {failures} failed</small>
        )}
        {!expanded && c.conditions.length > 0 && (
          <span className="tags">
            {c.conditions.map((k) => (
              <span key={k.name} className={isBuff(k.name) ? 'tag buff' : 'tag'}>
                {k.name}{k.level !== undefined && ` ${k.level}`}{k.rounds !== undefined && ` (${k.rounds})`}
              </span>
            ))}
          </span>
        )}
      </span>
      <span className="ac">
        <small>AC</small>
        <strong>{c.ac}</strong>
      </span>
      <span className="hp">
        <span><strong>{c.hp}</strong><small>/{c.maxHp}</small></span>
        {c.tempHp > 0 ? <small className="temp">+{c.tempHp} temp</small> : <small className="hp-label">HP</small>}
      </span>
    </>
  )
}

const signed = (n: number) => (n >= 0 ? `+${n}` : `${n}`)

function ConditionPicker({ c, change }: { c: Combatant; change: Change }) {
  const [rounds, setRounds] = useState('')
  const [text, setText] = useState('')
  const [open, setOpen] = useState(false)
  // -1 = nichts gewählt, damit Enter im leeren Feld nichts setzt
  const [cursor, setCursor] = useState(-1)
  const listId = useId()

  const active = c.conditions.map((k) => k.name)
  const hits = searchConditions(text, active)
  const own = conditionName(text, active)
  const options = open ? (own && !hits.includes(own) ? [...hits, own] : hits) : []

  const apply = (name: string) => {
    // Exhaustion wird bei jeder Wahl eine Stufe höher
    const level = (c.conditions.find((k) => k.name === name)?.level ?? 0) + 1
    change((s) => combat.setCondition(s, c.id, name, { rounds: Math.floor(Number(rounds)), level }))
    setText('')
    setRounds('')
    setCursor(-1)
    setOpen(false)
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' && !open) setOpen(true)
    else if (!options.length) return
    else if (e.key === 'ArrowDown') setCursor((cursor + 1) % options.length)
    else if (e.key === 'ArrowUp') setCursor(cursor <= 0 ? options.length - 1 : cursor - 1)
    else if (e.key === 'Enter' && options[cursor]) apply(options[cursor])
    else if (e.key === 'Escape') setOpen(false)
    else return
    e.preventDefault()
  }

  return (
    <div className="panel-inline">
      <div className="row">
        <NumberField label="Rounds" value={rounds} onChange={setRounds} placeholder="No entry = ∞" />
        <label className="field">
          <span>Condition or effect</span>
          <input
            value={text}
            placeholder="Type to search"
            maxLength={40}
            autoComplete="off"
            role="combobox"
            aria-expanded={options.length > 0}
            aria-controls={listId}
            aria-activedescendant={options[cursor] ? `${listId}-${cursor}` : undefined}
            onFocus={() => setOpen(true)}
            onClick={() => setOpen(true)}
            onChange={(e) => {
              setText(e.target.value)
              setOpen(true)
              setCursor(e.target.value.trim() ? 0 : -1)
            }}
            onBlur={() => {
              setOpen(false)
              setCursor(text.trim() ? 0 : -1)
            }}
            onKeyDown={onKeyDown}
          />
        </label>
      </div>
      {options.length > 0 && (
        <ul className="dropdown inline" id={listId} role="listbox">
          {options.map((name, i) => (
            <li
              key={name}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === cursor}
              ref={i === cursor ? (li) => li?.scrollIntoView({ block: 'nearest' }) : undefined}
              // verhindert, dass onBlur die Liste vor dem Klick schließt
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => apply(name)}
            >
              <span>{hits.includes(name) ? name : `Add "${name}"`}</span>
              {active.includes(name) && <small>active</small>}
            </li>
          ))}
        </ul>
      )}
      <small className="hint">Counts down at the end of this creature's turn.</small>
    </div>
  )
}

function EditForm({ c, change, onDone }: { c: Combatant; change: Change; onDone: () => void }) {
  const [name, setName] = useState(c.name)
  const [maxHp, setMaxHp] = useState(String(c.maxHp))
  const [ac, setAc] = useState(String(c.ac))
  const [bonus, setBonus] = useState(String(c.initiativeBonus))
  const [side, setSide] = useState(combat.sideOf(c))
  const [type, setType] = useState<CreatureType | ''>(creatureTypeOf(c) ?? '')
  const [className, setClassName] = useState<ClassName | ''>(c.class ?? '')

  return (
    <form
      className="panel-inline form"
      onSubmit={(e) => {
        e.preventDefault()
        change((s) =>
          combat.editCombatant(s, c.id, {
            name: name.trim() || c.name,
            maxHp: Math.max(1, Math.trunc(Number(maxHp)) || c.maxHp),
            ac: Math.trunc(Number(ac)) || 0,
            initiativeBonus: Math.trunc(Number(bonus)) || 0,
            ...(c.kind === 'monster' ? { side, type: type || undefined } : { class: className || undefined }),
          }),
        )
        onDone()
      }}
    >
      <label className="field">
        <span>Name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      {c.kind === 'monster' && <SideToggle value={side} onChange={setSide} />}
      {c.kind === 'monster' ? (
        <SelectField label="Creature type" value={type} onChange={setType} options={CREATURE_TYPES} none="Not set" />
      ) : (
        <SelectField label="Class" value={className} onChange={setClassName} options={CLASS_NAMES} none="Not set" />
      )}
      <div className="row">
        <NumberField label="AC" value={ac} onChange={setAc} />
        <NumberField label="Max HP" value={maxHp} onChange={setMaxHp} />
        <NumberField label="Init bonus" value={bonus} onChange={setBonus} />
      </div>
      <button type="submit">Save</button>
    </form>
  )
}
