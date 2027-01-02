import { useRef, useState } from 'react'
import { crOf } from '../domain/challenge'
import {
  findMonster, hasMonster, mergeMonsters, SRD_MONSTERS, templateOf, type Monster,
} from '../domain/monsters'
import {
  CLASS_NAMES, CREATURE_TYPES, type ChallengeRating, type ClassName, type CreatureType, type Kind, type Side, type Template,
} from '../domain/types'
import { ChallengeFields, readXp } from './ChallengeFields'
import { MonsterField } from './MonsterField'
import { NumberField } from './NumberField'
import { SelectField } from './SelectField'
import { SideToggle } from './SideToggle'

interface Props {
  ownMonsters: Monster[]
  onAdd: (template: Template, count: number) => void
  onSaveMonster: (monster: Monster) => void
}

export function AddPanel({ ownMonsters, onAdd, onSaveMonster }: Props) {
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
  const [message, setMessage] = useState('')
  /** Wie oft das gewählte Monster schon hinzugefügt wurde, damit jeder weitere Klick sichtbar ist */
  const [added, setAdded] = useState(0)
  const nameInput = useRef<HTMLInputElement>(null)

  const monsters = mergeMonsters(SRD_MONSTERS, ownMonsters)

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
    onAdd(
      kind === 'monster'
        ? templateOf(m, side, origin ?? m)
        : { name: m.name, kind, maxHp: m.hp, ac: m.ac, initiativeBonus: m.init, ...(className ? { class: className } : {}) },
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
        <MonsterField
          label="Name" value={name} search={kind === 'monster'} side={side} ownMonsters={ownMonsters} inputRef={nameInput}
          placeholder={kind === 'monster' ? 'Type to search' : 'Character name'} onPick={pick}
          onText={(text) => {
            setName(text)
            setMessage('')
            setAdded(0)
          }}
        />
        {kind === 'monster' ? (
          <SelectField label="Creature type" value={type} onChange={setType} options={CREATURE_TYPES} none="Not set" />
        ) : (
          <SelectField label="Class" value={className} onChange={setClassName} options={CLASS_NAMES} none="Not set" />
        )}
        <div className="row">
          <NumberField label="AC" value={ac} onChange={setAc} />
          <NumberField label="HP" value={hp} onChange={setHp} />
          <NumberField label="Init bonus" value={bonus} onChange={setBonus} signed />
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
