import { useState } from 'react'
import * as combat from '../domain/combat'
import { CONDITION_NAMES, type Combat, type Combatant, type ConditionName } from '../domain/types'
import { NumberField } from './NumberField'
import { SideToggle } from './SideToggle'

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

  const active = state.activeId === c.id
  const down = c.hp === 0
  const role = c.kind === 'pc' ? 'Player' : combat.sideOf(c) === 'ally' ? 'Ally' : 'Enemy'
  const value = Math.floor(Number(amount))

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
    <li className={`card ${role.toLowerCase()} ${active ? 'active' : ''} ${down ? 'down' : ''}`} aria-current={active || undefined}>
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
        <div className="who">
          <strong>{c.name}</strong>
          <small>
            <span className="badge">{role}</span> AC {c.ac} · Init {signed(c.initiativeBonus)}
            {down && <b className="bad"> · Down</b>}
          </small>
        </div>
        <div className="hp">
          <strong>{c.hp}</strong>
          <small> / {c.maxHp} HP</small>
          {c.tempHp > 0 && <small className="temp"> +{c.tempHp} temp</small>}
        </div>
      </div>

      <div className="hpbar">
        <div style={{ width: `${c.maxHp > 0 ? (c.hp / c.maxHp) * 100 : 0}%` }} />
      </div>

      {c.conditions.length > 0 && (
        <div className="chips">
          {c.conditions.map((k) => (
            <button
              key={k.name}
              className="chip"
              title="Remove"
              onClick={() => change((s) => combat.removeCondition(s, c.id, k.name))}
            >
              {k.name}
              {k.level !== undefined && ` ${k.level}`}
              {k.rounds !== undefined && ` (${k.rounds} rd)`} ✕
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
    </li>
  )
}

const signed = (n: number) => (n >= 0 ? `+${n}` : `${n}`)

function ConditionPicker({ c, change }: { c: Combatant; change: Change }) {
  const [rounds, setRounds] = useState('')
  const exhaustion = c.conditions.find((k) => k.name === 'Exhaustion')?.level ?? 0

  const toggle = (name: ConditionName) => {
    const has = c.conditions.some((k) => k.name === name)
    // Exhaustion wird pro Antippen eine Stufe höher, nach 6 wieder entfernt
    if (name === 'Exhaustion' ? exhaustion >= 6 : has) {
      change((s) => combat.removeCondition(s, c.id, name))
    } else {
      change((s) => combat.setCondition(s, c.id, name, { rounds: Math.floor(Number(rounds)), level: exhaustion + 1 }))
    }
  }

  return (
    <div className="panel-inline">
      <NumberField label="Rounds (empty = until removed)" value={rounds} onChange={setRounds} />
      <small className="hint">Counts down at the end of this creature's turn.</small>
      <div className="chips">
        {CONDITION_NAMES.map((name) => (
          <button
            key={name}
            className="chip"
            aria-pressed={c.conditions.some((k) => k.name === name)}
            onClick={() => toggle(name)}
          >
            {name}
            {name === 'Exhaustion' && exhaustion > 0 && ` ${exhaustion}`}
          </button>
        ))}
      </div>
    </div>
  )
}

function EditForm({ c, change, onDone }: { c: Combatant; change: Change; onDone: () => void }) {
  const [name, setName] = useState(c.name)
  const [maxHp, setMaxHp] = useState(String(c.maxHp))
  const [ac, setAc] = useState(String(c.ac))
  const [bonus, setBonus] = useState(String(c.initiativeBonus))
  const [side, setSide] = useState(combat.sideOf(c))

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
            ...(c.kind === 'monster' ? { side } : {}),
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
      <div className="row">
        <NumberField label="Max HP" value={maxHp} onChange={setMaxHp} />
        <NumberField label="AC" value={ac} onChange={setAc} />
        <NumberField label="Init bonus" value={bonus} onChange={setBonus} />
      </div>
      <button type="submit">Save</button>
    </form>
  )
}
