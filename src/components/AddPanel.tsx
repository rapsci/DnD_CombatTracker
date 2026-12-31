import { useState } from 'react'
import { mergeMonsters, searchMonsters, SRD_MONSTERS, type Monster } from '../domain/monsters'
import { CLASS_NAMES, CREATURE_TYPES, type ClassName, type CreatureType, type Kind, type Side, type Template } from '../domain/types'
import { NumberField } from './NumberField'
import { SelectField } from './SelectField'
import { SideToggle } from './SideToggle'
import { Token } from './Token'

interface Props {
  ownMonsters: Monster[]
  onAdd: (template: Template, count: number) => void
  onSaveMonster: (monster: Monster) => void
}

export function AddPanel({ ownMonsters, onAdd, onSaveMonster }: Props) {
  const [name, setName] = useState('')
  const [hp, setHp] = useState('')
  const [ac, setAc] = useState('')
  const [bonus, setBonus] = useState('')
  const [count, setCount] = useState('1')
  const [kind, setKind] = useState<Kind>('monster')
  const [type, setType] = useState<CreatureType | ''>('')
  const [className, setClassName] = useState<ClassName | ''>('')
  const [side, setSide] = useState<Side>('enemy')
  const [open, setOpen] = useState(false)
  const [cursor, setCursor] = useState(0)
  const [message, setMessage] = useState('')

  const hits = open && kind === 'monster' ? searchMonsters(mergeMonsters(SRD_MONSTERS, ownMonsters), name) : []

  const pick = (m: Monster) => {
    setName(m.name)
    setHp(String(m.hp))
    setAc(String(m.ac))
    setBonus(String(m.init))
    setType(m.type ?? '')
    setOpen(false)
  }

  const clear = () => {
    setName('')
    setHp('')
    setAc('')
    setBonus('')
    setType('')
    setClassName('')
    setCount('1')
  }

  // Werte eines Monsters sollen nicht versehentlich bei einem Spieler landen und umgekehrt
  const switchKind = (next: Kind) => {
    if (next === kind) return
    setKind(next)
    clear()
    setMessage('')
  }

  /** null, wenn Pflichtangaben fehlen */
  const readForm = (): Monster | null => {
    const maxHp = Math.trunc(Number(hp))
    if (!name.trim() || !(maxHp > 0)) {
      setMessage('Name and HP are required.')
      return null
    }
    return {
      name: name.trim(), hp: maxHp, ac: Math.trunc(Number(ac)) || 0, init: Math.trunc(Number(bonus)) || 0,
      ...(kind === 'monster' && type ? { type } : {}),
    }
  }

  // Formular bleibt gefüllt, damit man das Monster direkt hinzufügen kann
  const saveOwn = () => {
    const m = readForm()
    if (!m) return
    onSaveMonster(m)
    setMessage(`Saved ${m.name} to your monsters.`)
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const m = readForm()
    if (!m) return
    const n = Math.max(1, Math.min(30, Math.trunc(Number(count)) || 1))
    onAdd(
      {
        name: m.name, kind, maxHp: m.hp, ac: m.ac, initiativeBonus: m.init,
        ...(kind === 'monster' ? { side } : {}),
        ...(m.type ? { type: m.type } : {}),
        ...(kind === 'pc' && className ? { class: className } : {}),
      },
      n,
    )
    setMessage(`Added ${n > 1 ? `${n} × ` : ''}${m.name}.`)
    clear()
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!hits.length) return
    if (e.key === 'ArrowDown') setCursor((cursor + 1) % hits.length)
    else if (e.key === 'ArrowUp') setCursor((cursor - 1 + hits.length) % hits.length)
    else if (e.key === 'Enter') pick(hits[cursor] ?? hits[0])
    else if (e.key === 'Escape') setOpen(false)
    else return
    e.preventDefault()
  }

  return (
    <section className="panel">
      <h2>Add combatant</h2>
      <form className="form" onSubmit={submit}>
        <div className="row">
          {(['monster', 'pc'] as const).map((k) => (
            <button type="button" key={k} aria-pressed={kind === k} onClick={() => switchKind(k)}>
              {k === 'pc' ? 'Player' : 'Monster'}
            </button>
          ))}
        </div>
        {kind === 'monster' && <SideToggle value={side} onChange={setSide} />}
        <label className="field combobox">
          <span>Name</span>
          <input
            value={name}
            placeholder={kind === 'monster' ? 'Type to search' : 'Character name'}
            autoComplete="off"
            role="combobox"
            aria-expanded={hits.length > 0}
            aria-controls="monster-hits"
            onChange={(e) => {
              setName(e.target.value)
              setOpen(true)
              setCursor(0)
              setMessage('')
            }}
            onBlur={() => setOpen(false)}
            onKeyDown={onKeyDown}
          />
          {hits.length > 0 && (
            <ul className="dropdown" id="monster-hits" role="listbox">
              {hits.map((m, i) => (
                <li
                  key={m.name}
                  role="option"
                  aria-selected={i === cursor}
                  // verhindert, dass onBlur die Liste vor dem Klick schließt
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={(e) => {
                    e.preventDefault()
                    pick(m)
                  }}
                >
                  <Token c={{ ...m, kind: 'monster', side }} />
                  <span>{m.name}</span>
                  <small>{ownMonsters.includes(m) && 'Own · '}AC {m.ac} · HP {m.hp}</small>
                </li>
              ))}
            </ul>
          )}
        </label>
        {kind === 'monster' ? (
          <SelectField label="Creature type" value={type} onChange={setType} options={CREATURE_TYPES} none="Not set" />
        ) : (
          <SelectField label="Class" value={className} onChange={setClassName} options={CLASS_NAMES} none="Not set" />
        )}
        <div className="row">
          <NumberField label="AC" value={ac} onChange={setAc} />
          <NumberField label="HP" value={hp} onChange={setHp} />
          <NumberField label="Init bonus" value={bonus} onChange={setBonus} />
          <NumberField label="Count" value={count} onChange={setCount} />
        </div>
        <div className="row">
          <button type="submit" className="primary">Add to combat</button>
          {kind === 'monster' && <button type="button" onClick={saveOwn}>Save monster</button>}
        </div>
        {message && <small role="status">{message}</small>}
      </form>
    </section>
  )
}
