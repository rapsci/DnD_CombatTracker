import { useState } from 'react'
import { newId } from '../domain/id'
import { clampAmount } from '../domain/loot'
import { setUse, usesOf, withAbilities, type Use } from '../domain/sheet'
import { CLASS_FEATURES, refOf, SRD_INDEX } from '../domain/srd'
import type { Attack, ClassName, Feature, KnownSpell, OwnUse, PartyMember, Sheet } from '../domain/types'
import { EntryField, type KnownEntry } from './EntryField'
import { NumberField } from './NumberField'
import { TextField } from './TextField'
import { useSrd } from './useSrd'

const MAX_NAME = 80

/** undefined = leer */
const readAmount = (text: string) => (text.trim() ? clampAmount(Math.trunc(Number(text)) || 0) : undefined)

const TEXTS = [
  ['species', 'Species', 'e.g. Dwarf'], ['background', 'Background', 'e.g. Soldier'], ['speed', 'Speed', 'e.g. 30 feet'],
  ['senses', 'Senses', 'e.g. Darkvision 60 feet'], ['languages', 'Languages', 'e.g. Common, Dwarvish'],
] as const

interface DetailsProps {
  member: PartyMember
  onSave: (changes: Partial<Sheet>) => void
  onCancel: () => void
}

/** Was sonst noch auf dem Bogen steht, und ob er Modifikatoren oder Scores nennt */
export function DetailsForm({ member, onSave, onCancel }: DetailsProps) {
  const { sheet = {} } = member
  /** Auf vielen Bögen, auch im Starter-Set, steht nur der Modifikator */
  const [byModifier, setByModifier] = useState(!sheet.abilities || !!sheet.byModifier)
  const [restHp, setRestHp] = useState(sheet.restHp?.toString() ?? '')
  const [texts, setTexts] = useState(() => Object.fromEntries(TEXTS.map(([key]) => [key, sheet[key] ?? ''])))

  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault()
        onSave({
          ...Object.fromEntries(TEXTS.map(([key]) => [key, texts[key].trim()])),
          restHp: readAmount(restHp) || undefined,
          // Ohne Werte gelten Modifikatoren, für Scores müssen also welche da sein
          ...(byModifier ? { byModifier: sheet.abilities && true } : { abilities: withAbilities(member).sheet!.abilities, byModifier: undefined }),
        })
      }}
    >
      <div className="text-fields">
        <NumberField label="HP regained on a short rest" value={restHp} placeholder="Empty: roll Hit Point Dice" onChange={setRestHp} />
        {TEXTS.map(([key, label, placeholder]) => (
          <TextField key={key} label={label} value={texts[key]} placeholder={placeholder} onChange={(v) => setTexts({ ...texts, [key]: v })} />
        ))}
      </div>
      <div className="form" role="group" aria-label="What the circles show">
        <small>What the character sheet shows for each ability</small>
        <div className="row">
          <button type="button" aria-pressed={byModifier} onClick={() => setByModifier(true)}>Only +3</button>
          <button type="button" aria-pressed={!byModifier} onClick={() => setByModifier(false)}>16 and +3</button>
        </div>
      </div>
      <div className="row">
        <button type="submit" className="primary">Save</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}

const REFILLS = { long: 'Long rest', all: 'Short rest, all', one: 'Short rest, 1 each' }

/** Anzahl je Token ändern und eigene anlegen */
export function UsesForm({ member, onChange, onRemove }: {
  member: PartyMember
  onChange: (fn: (m: PartyMember) => PartyMember) => void
  onRemove: (name: string) => void
}) {
  const [name, setName] = useState('')
  const [max, setMax] = useState('1')
  const [refill, setRefill] = useState<keyof typeof REFILLS>('long')
  const count = readAmount(max) ?? 0

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const title = name.trim()
    if (!title || !count) return
    const use: OwnUse = { name: title, max: count, ...(refill === 'all' ? { short: 'all' } : refill === 'one' ? { short: 1 } : {}) }
    onChange((m) => setUse(m, title, use))
    setName('')
    setMax('1')
    setRefill('long')
  }

  return (
    <div className="form">
      {usesOf(member).map((u) => (
        <UseCount key={u.name} use={u} onSet={(use) => onChange((m) => setUse(m, u.name, use))} onRemove={() => onRemove(u.name)} />
      ))}
      <form className="form" onSubmit={submit}>
        <div className="row counter-fields">
          <TextField label="Own token" value={name} onChange={setName} placeholder="e.g. Wand, Breath Weapon" />
          <NumberField label="How many" value={max} onChange={setMax} />
        </div>
        <div className="row">
          <label className="field">
            <span>Comes back after</span>
            <select value={refill} onChange={(e) => setRefill(e.target.value as keyof typeof REFILLS)}>
              {Object.entries(REFILLS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
          <button type="submit" disabled={!name.trim() || !count}>Add token</button>
        </div>
      </form>
    </div>
  )
}

function UseCount({ use, onSet, onRemove }: { use: Use; onSet: (use: OwnUse | null) => void; onRemove: () => void }) {
  const { name, max, short, standard } = use
  /** null = nicht angefasst */
  const [text, setText] = useState<string | null>(null)
  const type = (value: string) => {
    setText(value)
    const next = readAmount(value)
    if (next !== undefined) onSet(next === standard ? null : { name, max: next, ...(short ? { short } : {}) })
  }
  const own = standard === undefined
  return (
    <div className="use-count">
      <NumberField label={name} value={text ?? String(max)} onChange={type} />
      {own ? (
        <button type="button" className="remove" aria-label={`Remove ${name}`} onClick={onRemove}>✕</button>
      ) : max !== standard && (
        <button
          type="button"
          onClick={() => {
            setText(null)
            onSet(null)
          }}
        >
          Use standard ({standard})
        </button>
      )}
    </div>
  )
}

const WEAPONS = SRD_INDEX.gear.filter(([, info]) => info.endsWith('Weapons'))
  .map(([name, info]): KnownEntry => ({ kind: 'gear', name, info }))

/** Zeile aus dem Text einer Waffe, z. B. "**Damage:** 1d8 Slashing"; "—" heißt keine */
const lineOf = (text: string, label: string) => {
  const found = new RegExp(`\\*\\*${label}:\\*\\* (.+)`).exec(text)?.[1]
  return found === '—' ? undefined : found
}

interface FormProps<T> {
  /** zum Bearbeiten, fehlt beim Anlegen */
  start?: T
  onSave: (item: T) => void
  /** nur beim Bearbeiten */
  onRemove: () => void
  onCancel: () => void
}

const Buttons = ({ isNew, what, ready, onRemove, onCancel }: {
  isNew: boolean; what: string; ready: boolean; onRemove: () => void; onCancel: () => void
}) => (
  <div className="row">
    <button type="submit" disabled={!ready}>{isNew ? `Add ${what}` : `Save ${what}`}</button>
    {!isNew && <button type="button" onClick={onCancel}>Cancel</button>}
    {!isNew && <button type="button" className="remove" onClick={onRemove}>Remove</button>}
  </div>
)

export function AttackForm({ start, onSave, onRemove, onCancel }: FormProps<Attack>) {
  const gear = useSrd('gear')
  const [name, setName] = useState(start?.name ?? '')
  const [entry, setEntry] = useState(start?.entry)
  const [bonus, setBonus] = useState(start?.bonus?.toString() ?? '')
  const [damage, setDamage] = useState(start?.damage ?? '')
  const [note, setNote] = useState(start?.note ?? '')

  const pick = (weapon: KnownEntry) => {
    const text = gear?.find((g) => g.name === weapon.name)?.text ?? ''
    const mastery = lineOf(text, 'Mastery')
    setName(weapon.name)
    setEntry(weapon.name)
    setDamage(lineOf(text, 'Damage') ?? '')
    setNote([lineOf(text, 'Properties'), mastery && `Mastery: ${mastery}`].filter(Boolean).join(' · '))
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    const value = Math.trunc(Number(bonus)) || 0
    onSave({
      id: start?.id ?? newId(), name: name.trim(), ...(entry ? { entry } : {}),
      ...(bonus.trim() ? { bonus: Math.sign(value) * clampAmount(Math.abs(value)) } : {}),
      ...(damage.trim() ? { damage: damage.trim() } : {}), ...(note.trim() ? { note: note.trim() } : {}),
    })
    if (start) return
    for (const clear of [setName, setBonus, setDamage, setNote]) clear('')
    setEntry(undefined)
  }

  return (
    <form className="form" onSubmit={submit}>
      <div className="row counter-fields">
        <EntryField
          label="Attack" value={name} known={WEAPONS} onPick={pick} maxLength={MAX_NAME} placeholder="Weapon or own name"
          onText={(text) => {
            setName(text)
            if (!text.trim()) setEntry(undefined)
          }}
        />
        <NumberField label="To hit" value={bonus} onChange={setBonus} placeholder="+5" signed />
      </div>
      <TextField label="Damage" value={damage} onChange={setDamage} placeholder="e.g. 1d8 + 3 Slashing" />
      <TextField label="Note" value={note} onChange={setNote} placeholder="e.g. Range 20/60" />
      <Buttons isNew={!start} what="attack" ready={!!name.trim()} onRemove={onRemove} onCancel={onCancel} />
    </form>
  )
}

const levelIn = (info: string) => Number(/^Level (\d)/.exec(info)?.[1] ?? 0)
const SPELLS = SRD_INDEX.spells.map(([name, info]): KnownEntry => ({ kind: 'spell', name, info }))

export const spellLevelText = (level: number) => (level ? `Level ${level}` : 'Cantrips')

/** Ein Zauber aus dem SRD ist mit dem Antippen schon eingetragen, so geht eine ganze Liste schnell. */
export function SpellForm({ onAdd }: { onAdd: (spell: KnownSpell) => void }) {
  const [name, setName] = useState('')
  const [level, setLevel] = useState('0')
  const add = (spell: Omit<KnownSpell, 'id'>) => {
    onAdd({ id: newId(), ...spell })
    setName('')
  }
  const addKnown = (title: string) =>
    add({ name: title, entry: title, level: levelIn(SPELLS.find((s) => s.name === title)!.info) })
  const exact = refOf(name.trim(), 'spell')

  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault()
        if (exact) addKnown(exact.name)
        else if (name.trim()) add({ name: name.trim(), level: Number(level) })
      }}
    >
      <EntryField
        label="Add a spell" value={name} known={SPELLS} onText={setName} onPick={(s) => addKnown(s.name)} maxLength={MAX_NAME}
        placeholder="Type to search or name your own"
      />
      {name.trim() && !exact && (
        <div className="row">
          <label className="field">
            <span>Level of your own spell</span>
            <select value={level} onChange={(e) => setLevel(e.target.value)}>
              {Array.from({ length: 10 }, (_, i) => <option key={i} value={i}>{i ? `Level ${i}` : 'Cantrip'}</option>)}
            </select>
          </label>
          <button type="submit">Add spell</button>
        </div>
      )}
    </form>
  )
}

interface KnownFeature extends KnownEntry {
  rule: string
}

/** Auch die der Subklassen, die auf dem Bogen nicht von selbst stehen */
const featuresFor = (role?: ClassName) =>
  CLASS_FEATURES.filter((f) => f.role === role)
    .map(({ name, rule, level, subclass }): KnownFeature => ({ kind: 'rule', name, rule, info: `Level ${level}${subclass ? ` · ${subclass}` : ''}` }))

export function FeatureForm({ start, role, onSave, onRemove, onCancel }: FormProps<Feature> & { role?: ClassName }) {
  const [name, setName] = useState(start?.name ?? '')
  const [entry, setEntry] = useState(start?.entry)
  const [text, setText] = useState(start?.text ?? '')
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault()
        if (!name.trim()) return
        onSave({ id: start?.id ?? newId(), name: name.trim(), ...(entry ? { entry } : {}), ...(text.trim() ? { text: text.trim() } : {}) })
        if (start) return
        setName('')
        setEntry(undefined)
        setText('')
      }}
    >
      <EntryField
        label="Feature, feat or trait" value={name} known={featuresFor(role)} maxLength={MAX_NAME} placeholder="Type to search or name your own"
        onText={(next) => {
          setName(next)
          if (!next.trim()) setEntry(undefined)
        }}
        onPick={(f) => {
          setName(f.name)
          setEntry(f.rule)
        }}
      />
      <TextField label="What it does (optional)" value={text} onChange={setText} placeholder="e.g. from the species card" multiline />
      <Buttons isNew={!start} what="feature" ready={!!name.trim()} onRemove={onRemove} onCancel={onCancel} />
    </form>
  )
}
