import { useId, useRef, useState } from 'react'
import { crOf } from '../domain/challenge'
import {
  findMonster, hasMonster, legendaryCounters, mergeMonsters, searchMonsters, SRD_MONSTERS, type Monster,
} from '../domain/monsters'
import {
  CLASS_NAMES, CREATURE_TYPES, type ChallengeRating, type ClassName, type CreatureType, type Kind, type Side, type Template,
} from '../domain/types'
import { ChallengeFields, readXp } from './ChallengeFields'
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
  const listId = useId()
  const [name, setName] = useState('')
  /** aus der Liste gewählt; bekommt es danach einen anderen Namen, gilt seine Karte weiter */
  const [picked, setPicked] = useState<Monster | null>(null)
  const [hp, setHp] = useState('')
  const [ac, setAc] = useState('')
  const [bonus, setBonus] = useState('')
  const [count, setCount] = useState('1')
  const [kind, setKind] = useState<Kind>('monster')
  const [type, setType] = useState<CreatureType | ''>('')
  const [cr, setCr] = useState<ChallengeRating | ''>('')
  const [xp, setXp] = useState('')
  const [className, setClassName] = useState<ClassName | ''>('')
  const [side, setSide] = useState<Side>('enemy')
  const [open, setOpen] = useState(false)
  const [cursor, setCursor] = useState(0)
  const [message, setMessage] = useState('')
  /** Wie oft das gewählte Monster schon hinzugefügt wurde, damit jeder weitere Klick sichtbar ist */
  const [added, setAdded] = useState(0)
  const nameInput = useRef<HTMLInputElement>(null)

  const monsters = mergeMonsters(SRD_MONSTERS, ownMonsters)
  const hits = open && kind === 'monster' ? searchMonsters(monsters, name) : []

  const pick = (m: Monster) => {
    setPicked(m)
    setName(m.name)
    setHp(String(m.hp))
    setAc(String(m.ac))
    setBonus(String(m.init))
    setType(m.type ?? '')
    setCr(crOf(m) ?? '')
    setXp(m.xp?.toString() ?? '')
    setAdded(0)
    setOpen(false)
  }

  const clear = () => {
    setPicked(null)
    setName('')
    setHp('')
    setAc('')
    setBonus('')
    setType('')
    setCr('')
    setXp('')
    setClassName('')
    setCount('1')
    setMessage('')
    setAdded(0)
  }

  const untouched = !(name || hp || ac || bonus || type || cr || xp) && count === '1' && side === 'enemy'
  const reset = () => {
    clear()
    setSide('enemy')
  }

  // Werte eines Monsters sollen nicht versehentlich bei einem Spieler landen und umgekehrt
  const switchKind = (next: Kind) => {
    if (next === kind) return
    setKind(next)
    clear()
  }

  const enteredXp = readXp(xp)
  const known = findMonster(name.trim(), ownMonsters)
  const origin = known ?? picked
  const basedOn = known ? known.basedOn : (picked?.basedOn ?? picked?.name)
  const entered: Monster = {
    name: name.trim(),
    hp: Math.trunc(Number(hp)) || 0,
    ac: Math.trunc(Number(ac)) || 0,
    init: Math.trunc(Number(bonus)) || 0,
    ...(kind === 'monster' && type ? { type } : {}),
    ...(kind === 'monster' && cr ? { cr } : {}),
    ...(kind === 'monster' && enteredXp !== undefined ? { xp: enteredXp } : {}),
    ...(kind === 'monster' && basedOn ? { basedOn } : {}),
  }

  /** null, wenn Pflichtangaben fehlen */
  const readForm = (): Monster | null => {
    if (entered.name && entered.hp > 0) return entered
    setMessage('Name and HP are required.')
    return null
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
    const counters = kind === 'monster' && origin ? legendaryCounters(origin) : []
    onAdd(
      {
        name: m.name, kind, maxHp: m.hp, ac: m.ac, initiativeBonus: m.init,
        ...(kind === 'monster' ? { side } : {}),
        ...(m.type ? { type: m.type } : {}),
        ...(m.cr ? { cr: m.cr } : {}),
        ...(m.xp !== undefined ? { xp: m.xp } : {}),
        ...(m.basedOn ? { basedOn: m.basedOn } : {}),
        ...(counters.length ? { counters } : {}),
        ...(kind === 'pc' && className ? { class: className } : {}),
      },
      n,
    )
    const total = added + n
    if (kind === 'pc') clear()
    setMessage(`Added ${n > 1 ? `${n} × ` : ''}${m.name}${added ? ` (${total} so far)` : ''}.`)
    if (kind === 'pc') return
    // Das Monster bleibt gewählt, damit man gleich weitere hinzufügen kann
    setCount('1')
    setAdded(total)
    if (document.activeElement === nameInput.current) nameInput.current?.select()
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
            ref={nameInput}
            value={name}
            placeholder={kind === 'monster' ? 'Type to search' : 'Character name'}
            autoComplete="off"
            role="combobox"
            aria-expanded={hits.length > 0}
            aria-controls={listId}
            onChange={(e) => {
              setName(e.target.value)
              setOpen(true)
              setCursor(0)
              setMessage('')
              setAdded(0)
            }}
            // Lostippen ersetzt das zuletzt gewählte Monster
            onFocus={(e) => e.target.select()}
            onBlur={() => setOpen(false)}
            onKeyDown={onKeyDown}
          />
          {hits.length > 0 && (
            <ul className="dropdown" id={listId} role="listbox">
              {hits.map((m, i) => (
                <li
                  key={m.name}
                  role="option"
                  aria-selected={i === cursor}
                  ref={i === cursor ? (li) => li?.scrollIntoView({ block: 'nearest' }) : undefined}
                  // verhindert, dass onBlur die Liste vor dem Klick schließt
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={(e) => {
                    e.preventDefault()
                    pick(m)
                  }}
                >
                  <Token c={{ ...m, kind: 'monster', side }} />
                  <span>{m.name}</span>
                  <small>{ownMonsters.includes(m) && 'Own · '}AC {m.ac} · HP {m.hp}{crOf(m) && ` · CR ${crOf(m)}`}</small>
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
        {kind === 'monster' && <ChallengeFields cr={cr} onCr={setCr} xp={xp} onXp={setXp} />}
        <div className="row">
          <button type="submit" className="primary">Add to combat</button>
        </div>
        {kind === 'monster' && (
          <div className="row">
            <button type="button" disabled={hasMonster(monsters, entered)} onClick={saveOwn}>Save monster</button>
            <button type="button" disabled={untouched} onClick={reset}>Clear</button>
          </div>
        )}
        {message && <small role="status">{message}</small>}
      </form>
    </section>
  )
}
