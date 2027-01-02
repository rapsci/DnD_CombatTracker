import { useEffect, useId, useRef, useState } from 'react'
import { crOf } from '../domain/challenge'
import { creatureTypeOf } from '../domain/identity'
import { findMonster, type Monster } from '../domain/monsters'
import { parseStatBlock, statBlockText } from '../domain/statblock'
import { CREATURE_TYPES, type ChallengeRating, type CreatureType } from '../domain/types'
import { ChallengeFields, readXp } from './ChallengeFields'
import { NumberField } from './NumberField'
import { SelectField } from './SelectField'
import { StatBlockView } from './StatBlockView'

interface Props {
  /** eigenes Monster zum Bearbeiten, fehlt beim Anlegen */
  start?: Monster
  ownMonsters: Monster[]
  /** replaced = bisheriger Name, wenn es beim Bearbeiten einen neuen bekam */
  onSave: (monster: Monster, replaced?: string) => void
  onClose: () => void
}

const text = (n: number | undefined) => (n ? String(n) : '')

/** Legt ein eigenes Monster an: Stat Block einfügen, Werte prüfen, speichern. Geht auch ohne Stat Block. */
export function AddMonsterDialog({ start, ownMonsters, onSave, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const pasteId = useId()
  const [pasted, setPasted] = useState(() => (start?.stats ? statBlockText(start.name, start.stats) : ''))
  /** zuletzt aus dem Text gelesen */
  const [parsed, setParsed] = useState(() => (pasted ? parseStatBlock(pasted) : undefined))
  const [source, setSource] = useState<Monster | undefined>(start)
  const [name, setName] = useState(start?.name ?? '')
  const [ac, setAc] = useState(text(start?.ac))
  const [hp, setHp] = useState(text(start?.hp))
  const [init, setInit] = useState(start ? String(start.init) : '')
  const [type, setType] = useState<CreatureType | ''>((start && creatureTypeOf(start)) ?? '')
  const [cr, setCr] = useState<ChallengeRating | ''>((start && crOf(start)) ?? '')
  const [xp, setXp] = useState(start?.xp?.toString() ?? '')

  useEffect(() => dialog.current?.showModal(), [])

  const read = (value: string) => {
    setPasted(value)
    if (!value.trim()) {
      setParsed(undefined)
      setSource(start && { ...start, stats: undefined })
      return
    }
    const next = parseStatBlock(value)
    const { monster } = next
    const before = parsed?.monster
    setParsed(next)
    setSource(monster)
    // Was sich im Text nicht geändert hat, bleibt stehen, auch wenn der DM daneben einen eigenen Wert eingetragen hat
    if (monster.name !== before?.name) setName(monster.name)
    if (monster.ac !== before?.ac) setAc(text(monster.ac))
    if (monster.hp !== before?.hp) setHp(text(monster.hp))
    if (monster.init !== before?.init) setInit(String(monster.init))
    if (monster.type !== before?.type) setType(monster.type ?? '')
    if (monster.cr !== before?.cr) setCr(monster.cr ?? '')
    if (monster.xp !== before?.xp) setXp(monster.xp?.toString() ?? '')
  }

  const problems = parsed?.problems ?? []
  const title = name.trim()
  const maxHp = Math.trunc(Number(hp))
  const ready = title !== '' && maxHp > 0
  const known = findMonster(title, ownMonsters)
  const clash = known && known !== start ? (ownMonsters.includes(known) ? 'own' : 'srd') : null

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!ready) return
    const points = readXp(xp)
    const renamed = start && start.name !== title ? start.name : undefined
    onSave({
      name: title, hp: maxHp, ac: Math.trunc(Number(ac)) || 0, init: Math.trunc(Number(init)) || 0,
      ...(type ? { type } : {}), ...(cr ? { cr } : {}), ...(points !== undefined ? { xp: points } : {}),
      ...(source?.basedOn ? { basedOn: source.basedOn } : {}),
      // immer angeben, sonst behält saveMonster, was im Text nicht mehr steht
      legendary: source?.legendary, stats: source?.stats,
    }, renamed)
    dialog.current?.close()
  }

  return (
    <dialog ref={dialog} className="sheet" aria-label={start ? `Edit ${start.name}` : 'Add monster'} onClose={onClose}>
      <div>
        <div className="sheet-head">
          <h2>{start ? 'Edit monster' : 'Add monster'}</h2>
          <button className="close" onClick={() => dialog.current?.close()}>Cancel</button>
        </div>
        <form className="sheet-body form" onSubmit={submit}>
          <label className="field" htmlFor={pasteId}>
            <span>{start?.stats ? 'Stat block (change the text or paste a new one)' : 'Paste a stat block (optional)'}</span>
          </label>
          <textarea
            id={pasteId}
            rows={start?.stats ? 10 : pasted ? 4 : 7}
            value={pasted}
            placeholder={'Copy the whole stat block, e.g. from D&D Beyond or a PDF, from the name down to the last action.'}
            onChange={(e) => read(e.target.value)}
          />
          <small className="hint">Your monsters stay on this device and in your backups.</small>
          {problems.length > 0 && (
            <div className="problems" role="status">
              <strong>Please check:</strong>
              <ul>{problems.map((p) => <li key={p}>{p}</li>)}</ul>
            </div>
          )}
          <label className="field">
            <span>Name</span>
            <input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
          </label>
          <div className="row">
            <NumberField label="AC" value={ac} onChange={setAc} />
            <NumberField label="HP" value={hp} onChange={setHp} />
            <NumberField label="Init bonus" value={init} onChange={setInit} signed />
          </div>
          <SelectField label="Creature type" value={type} onChange={setType} options={CREATURE_TYPES} none="Not set" />
          <ChallengeFields cr={cr} onCr={setCr} xp={xp} onXp={setXp} />
          {clash === 'own' && <small className="bad">You already have a {known!.name}. Saving replaces it.</small>}
          {clash === 'srd' && <small>The SRD has a {known!.name}, too. Yours is used instead of it.</small>}
          <button type="submit" className="primary" disabled={!ready}>Save monster</button>
          {source?.stats && (
            <section className="preview article">
              <h3>Preview</h3>
              <StatBlockView block={source.stats} />
            </section>
          )}
        </form>
      </div>
    </dialog>
  )
}
