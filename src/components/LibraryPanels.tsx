import { Fragment, useContext, useRef, useState } from 'react'
import {
  addGroup, addXp, canRecover, deleteGroup, deleteMember, downState, isDead, longRest, needsRest, needsShortRest, newGroup,
  renameGroup, saveMember, shortRest, updateAdventure, updateMember, type Healed,
} from '../domain/adventures'
import { addMember, isInCombat } from '../domain/combat'
import { newId } from '../domain/id'
import { titleCase } from '../domain/identity'
import { levelUpOf, MAX_LEVEL, totalXpOf, xpAtLevel, xpForLevel } from '../domain/levels'
import { lootOf } from '../domain/loot'
import {
  computedPassive, computedSpellDc, gainsAt, hitDiceOf, recoveryCost, recoveryOf, shortRefills, type Gain, type Recovered,
} from '../domain/sheet'
import {
  CLASS_NAMES, type Adventure, type AppData, type ClassName, type Combat, type Encounter, type PartyGroup, type PartyMember,
} from '../domain/types'
import { CharacterSheet } from './CharacterSheet'
import { NumberField } from './NumberField'
import { Remove } from './Remove'
import { SelectField } from './SelectField'
import { number, scoresOf } from './text'
import { Token } from './Token'
import { useReveal } from './useReveal'

interface PartyProps {
  adventure: Adventure
  setAdventure: (fn: (a: Adventure) => Adventure) => void
  /** Charakter, dessen Bogen zuerst offen ist */
  member?: string
  /** nur im offenen Encounter, in der Übersicht gibt es keinen */
  fight?: { encounter: Encounter; change: (fn: (c: Combat) => Combat) => void }
}

/** Für alles, was in allen Adventures gilt */
export interface SharedProps {
  data: AppData
  setData: (fn: (d: AppData) => AppData) => void
}

export function PartyPanel({ adventure, setAdventure, member, fight }: PartyProps) {
  const remove = useContext(Remove)
  const { parties } = adventure
  const [selected, setSelected] = useState(() => parties.find((g) => g.members.some((m) => m.id === member))?.id)
  const [groupName, setGroupName] = useState('')
  const group = parties.find((g) => g.id === selected) ?? parties[0]
  const hasLoot = (m: PartyMember) => lootOf(adventure).carried.some((p) => p.member === m.id)

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!groupName.trim()) return
    const created = newGroup(groupName.trim())
    setAdventure((a) => addGroup(a, created))
    setSelected(created.id)
    setGroupName('')
  }

  const rename = () => {
    const next = prompt('Rename group', group.name)?.trim()
    if (next) setAdventure((a) => renameGroup(a, group.id, next))
  }

  return (
    <section className="panel">
      <h2>Party</h2>
      {parties.length > 1 && (
        <div className="chips" role="group" aria-label="Party groups">
          {parties.map((g) => (
            <button key={g.id} aria-pressed={g === group} onClick={() => setSelected(g.id)}>{g.name}</button>
          ))}
        </div>
      )}
      {group ? (
        <>
          <div className="group-head">
            <h3>{group.name}</h3>
            <button aria-label={`Rename group ${group.name}`} onClick={rename}>Rename</button>
            <button
              className="remove"
              aria-label={`Delete group ${group.name}`}
              onClick={() =>
                confirm(`Delete group "${group.name}" and its characters?${group.members.some(hasLoot) ? ` ${LOOT_STAYS}` : ''}`) &&
                remove(group.name, (d) => updateAdventure(d, adventure.id, (a) => deleteGroup(a, group.id)))
              }
            >
              ✕
            </button>
          </div>
          {/* key leert das Formular beim Wechsel, sonst landet ein Charakter in der falschen Gruppe */}
          <GroupMembers
            key={group.id} group={group} setAdventure={setAdventure} member={member} fight={fight}
            onDelete={(p) =>
              remove(
                p.name, (d) => updateAdventure(d, adventure.id, (a) => deleteMember(a, group.id, p.id)),
                hasLoot(p) ? LOOT_STAYS : undefined,
              )}
          />
        </>
      ) : (
        <small className="hint">Create a group to add characters.</small>
      )}
      <form className="row new-group" onSubmit={submit}>
        <label className="field">
          <span>New group</span>
          <input value={groupName} placeholder="e.g. Hirelings" onChange={(e) => setGroupName(e.target.value)} />
        </label>
        <button type="submit" disabled={!groupName.trim()}>Add group</button>
      </form>
    </section>
  )
}

const LOOT_STAYS = 'Their coins and items go to the shared loot.'

const LEVELS = Array.from({ length: MAX_LEVEL }, (_, i) => String(i + 1))

const SCORES = [['perception', 'Perception'], ['insight', 'Insight'], ['investigation', 'Investigation']] as const
type Score = (typeof SCORES)[number][0] | 'spellDc'

/** leer oder 0 heißt nicht eingetragen */
const readScore = (text: string) => Math.max(0, Math.trunc(Number(text)) || 0) || undefined

/** Stand und Ziel, z. B. "2,900 / 6,500 XP"; auf dem höchsten Level und ohne Level nur der Stand */
const progressText = (p: PartyMember) =>
  `${number(totalXpOf(p))}${p.level && p.level < MAX_LEVEL ? ` / ${number(xpForLevel(p.level + 1))}` : ''} XP`

const DOWN_TEXT = { dead: 'Dead', stable: 'Unconscious, stable', dying: 'Unconscious, dying', down: 'Down' }

/** XP außerhalb eines Kampfes, z. B. für eine Quest */
function GroupXp({ group, setAdventure }: Pick<PartyProps, 'setAdventure'> & { group: PartyGroup }) {
  const [amount, setAmount] = useState('')
  /** zuletzt vergeben, lässt sich zurücknehmen */
  const [given, setGiven] = useState<{ each: number; ids: string[] } | null>(null)
  const size = group.members.length
  const total = Math.max(0, Math.trunc(Number(amount)) || 0)
  const share = Math.floor(total / size)

  const give = (each: number) => {
    const ids = group.members.map((m) => m.id)
    setAdventure((a) => addXp(a, ids, each))
    setGiven({ each, ids })
    setAmount('')
  }
  const takeBack = ({ each, ids }: NonNullable<typeof given>) => {
    setAdventure((a) => addXp(a, ids, -each))
    setGiven(null)
  }

  return (
    <div className="form group-xp">
      <NumberField label="XP for the whole group, e.g. for a quest" value={amount} onChange={setAmount} placeholder="0" />
      <div className="row">
        <button disabled={!total} onClick={() => give(total)}>{total ? `${number(total)} each` : 'Give each'}</button>
        {size > 1 && (
          <button disabled={!share} onClick={() => give(share)}>
            {share ? `Split: ${number(share)} each` : 'Split'}
          </button>
        )}
      </div>
      {given && (
        <div className="given" role="status">
          <span>{number(given.each)} XP each given</span>
          <button onClick={() => takeBack(given)}>Take back</button>
        </div>
      )}
    </div>
  )
}

/** z. B. "Level 1 slots 3 → 4, Level 2 slots 2" */
const gainsText = (gains: Gain[]) =>
  gains.map(({ name, from, to, slot }) =>
    `${name} ${from && from !== to ? `${from} → ` : ''}${to}${slot ? ` (now level ${slot})` : ''}`).join(', ')

/** Trägt ein, was die Spieler mit ihren Hit Dice erwürfelt haben, und sagt, welche Tokens zurückkommen */
function ShortRest({ members, onApply, onCancel }: {
  members: PartyMember[]
  onApply: (healed: Healed[]) => void
  onCancel: () => void
}) {
  interface Typed { hp?: string; dice?: string; slots?: Recovered[] }
  const [rolled, setRolled] = useState<(Typed & { id: string })[]>([])
  const typed = (id: string): Typed => rolled.find((r) => r.id === id) ?? {}
  const type = (id: string, change: Typed) =>
    setRolled([...rolled.filter((r) => r.id !== id), { id, ...typed(id), ...change }])
  const read = (text = '') => Math.max(0, Math.trunc(Number(text)) || 0)
  /** Steht auf dem Bogen eine feste Zahl, ist sie schon eingetragen */
  const hpOf = (m: PartyMember) => typed(m.id).hp ?? m.sheet?.restHp?.toString() ?? ''
  const wounded = members.filter(canRecover)
  const healed = members.map((m): Healed => ({
    id: m.id, hp: canRecover(m) ? read(hpOf(m)) : 0, dice: read(typed(m.id).dice), slots: typed(m.id).slots,
  })).filter((h) => h.hp || h.dice || h.slots?.some((s) => s.count))
  const readers = members.flatMap((m) => {
    const recovery = recoveryOf(m)
    return recovery ? [{ m, ...recovery }] : []
  })
  /** Einer mehr, und wenn das nicht mehr geht, wieder keiner */
  const addSlot = (m: PartyMember, name: string, used: number, levels: number) => {
    const slots = typed(m.id).slots ?? []
    const count = (slots.find((s) => s.name === name)?.count ?? 0) + 1
    const others = slots.filter((s) => s.name !== name)
    const next = [...others, { name, count }]
    type(m.id, { slots: count <= used && recoveryCost(m, next) <= levels ? next : others })
  }
  const refilled = members.filter((m) => shortRefills(m).length)
  return (
    <form
      className="panel-inline"
      onSubmit={(e) => {
        e.preventDefault()
        if (healed.length || refilled.length) onApply(healed)
      }}
    >
      {wounded.length > 0 && <small>{wounded.every((m) => m.sheet?.restHp) ? 'HP regained' : 'HP regained from Hit Point Dice'}</small>}
      {wounded.map((m) => {
        const dice = hitDiceOf(m)
        return (
          <div key={m.id} className="row">
            <NumberField
              label={`${m.name} (${m.hp}/${m.maxHp})`} value={hpOf(m)} placeholder="0" onChange={(hp) => type(m.id, { hp })}
            />
            {dice && (
              <NumberField
                label={`Dice used (${dice.max - dice.used} left)`} value={typed(m.id).dice ?? ''} placeholder="0"
                disabled={dice.used >= dice.max} onChange={(d) => type(m.id, { dice: d })}
              />
            )}
          </div>
        )
      })}
      {readers.map(({ m, levels, slots }) => (
        <div key={m.id} className="form" role="group" aria-label={`Arcane Recovery of ${m.name}`}>
          <small>
            {m.name} can use the Arcane Recovery token to get spell slots back
            {levels > 1 && `, up to ${levels} levels in total`}. Once per long rest.
          </small>
          <div className="chips">
            {slots.map((u) => {
              const back = typed(m.id).slots?.find((s) => s.name === u.name)?.count ?? 0
              return (
                <button key={u.name} type="button" className="chip" aria-pressed={back > 0} onClick={() => addSlot(m, u.name, u.used, levels)}>
                  {u.name}{back > 0 && ` +${back}`}
                </button>
              )
            })}
          </div>
        </div>
      ))}
      {refilled.length > 0 && (
        <div>
          <small>Power tokens that come back</small>
          {refilled.map((m) => (
            <p key={m.id}>
              {m.name}: {shortRefills(m).map((u) => `${u.name} +${u.short === 'all' ? u.used : 1}`).join(', ')}
            </p>
          ))}
        </div>
      )}
      <div className="row">
        <button type="submit" className="primary" disabled={!healed.length && !refilled.length}>Apply short rest</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}

interface MembersProps extends Omit<PartyProps, 'adventure'> {
  group: PartyGroup
  onDelete: (m: PartyMember) => void
}

function GroupMembers({ group, setAdventure, member: focus, fight, onDelete }: MembersProps) {
  /** ID des Charakters, dessen Bogen offen ist */
  const [open, setOpen] = useState(group.members.find((m) => m.id === focus)?.id ?? null)
  const focused = useReveal<HTMLLIElement>(focus !== undefined)
  /** ID des Charakters, der gerade bearbeitet wird; null = das Formular legt einen neuen an */
  const [editing, setEditing] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [hp, setHp] = useState('')
  /** null = nicht angefasst, dann gilt der Stand des Charakters mit diesem Namen */
  const [hpNow, setHpNow] = useState<string | null>(null)
  const [exhaustion, setExhaustion] = useState<string | null>(null)
  const [level, setLevel] = useState<string | null>(null)
  const [xp, setXp] = useState<string | null>(null)
  const [ac, setAc] = useState('')
  const [bonus, setBonus] = useState('')
  const [className, setClassName] = useState<ClassName | ''>('')
  /** nur, was angefasst wurde; sonst gilt der Stand des Charakters */
  const [scores, setScores] = useState<Partial<Record<Score, string>>>({})
  const nameInput = useRef<HTMLInputElement>(null)

  const [resting, setResting] = useState(false)

  const missing = (p: PartyMember) => !fight || !isInCombat(fight.encounter.combat, p)
  const add = (members: PartyMember[]) => fight?.change((s) => members.reduce(addMember, s))

  const canRest = group.members.every(missing) && group.members.some(needsShortRest)

  const edited = group.members.find((p) => p.id === editing)
  const sameName = group.members.find((p) => p.name === name.trim())
  const existing = edited ?? sameName
  /** Umbenennen auf einen vergebenen Namen: Danach wäre unklar, wen der Name meint */
  const clash = !!edited && !!sameName && sameName !== edited
  // Im Kampf bestimmt die Karte die HP, eine Eingabe hier ginge mit der nächsten Änderung verloren
  const fighting = !!existing && !missing(existing)
  const shownHp = (fighting ? null : hpNow) ?? existing?.hp?.toString() ?? ''
  const shownExhaustion = (fighting ? null : exhaustion) ?? existing?.exhaustion?.toString() ?? ''

  const shownLevel = level ?? existing?.level?.toString() ?? ''
  // Ohne Level gibt es keinen Gesamtstand, nur Verdientes. Wer ein Level bekommt, behält es zusätzlich.
  const shownXp = (shownLevel ? xp : null)
    ?? (existing && xpAtLevel(existing, shownLevel ? Number(shownLevel) : undefined))?.toString() ?? ''

  /** Was ein höheres Level an Tokens bringt */
  const gains = existing?.level && Number(shownLevel) > existing.level
    ? gainsAt({ ...existing, class: className || existing.class }, Number(shownLevel)) : []

  /** Steht im leeren Feld: der Wert aus dem Bogen, er gilt dann auch */
  const computed = (key: Score) => existing && (key === 'spellDc' ? computedSpellDc(existing) : computedPassive(existing, key))
  const shownScore = (key: Score) =>
    scores[key] ?? (key === 'spellDc' ? existing?.spellDc : existing?.passive?.[key])?.toString() ?? ''
  const scoreField = (key: Score, label: string) => (
    <NumberField key={key} label={label} value={shownScore(key)} onChange={(value) => setScores({ ...scores, [key]: value })} placeholder={computed(key)?.toString() ?? '–'} />
  )

  /** Bei einem Aufstieg steht das neue Level schon im Formular */
  const edit = (p: PartyMember) => {
    setEditing(p.id)
    setName(p.name)
    setHp(String(p.maxHp))
    setHpNow(null)
    setExhaustion(null)
    setLevel(levelUpOf(p)?.toString() ?? null)
    setXp(null)
    setAc(String(p.ac))
    setBonus(String(p.initiativeBonus))
    setClassName(p.class ?? '')
    setScores({})
    nameInput.current?.focus()
  }

  const clear = () => {
    setEditing(null)
    setName('')
    setHp('')
    setHpNow(null)
    setExhaustion(null)
    setLevel(null)
    setXp(null)
    setAc('')
    setBonus('')
    setClassName('')
    setScores({})
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const maxHp = Math.trunc(Number(hp))
    if (!name.trim() || !(maxHp > 0) || clash) return
    const passive = Object.fromEntries(SCORES.flatMap(([key]) => {
      const value = readScore(shownScore(key))
      return value ? [[key, value]] : []
    }))
    const spellDc = readScore(shownScore('spellDc'))
    const member: PartyMember = {
      id: edited?.id ?? newId(), name: name.trim(), kind: 'pc', maxHp,
      ac: Math.trunc(Number(ac)) || 0, initiativeBonus: Math.trunc(Number(bonus)) || 0,
      ...(className ? { class: className } : {}),
      ...(shownHp.trim() ? { hp: Math.max(0, Math.trunc(Number(shownHp))) } : {}),
      exhaustion: Math.trunc(Number(shownExhaustion)) || 0,
      ...(shownLevel ? { level: Number(shownLevel) } : {}),
      ...(shownXp.trim() ? { totalXp: Math.trunc(Number(shownXp)) || 0 } : {}),
      ...(Object.keys(passive).length ? { passive } : {}), ...(spellDc ? { spellDc } : {}),
    }
    setAdventure((a) => saveMember(a, group.id, member, fight?.encounter.id))
    // Gleich weiter mit dem Bogen
    if (!existing) setOpen(member.id)
    clear()
  }

  return (
    <div className="members">
      {group.members.length > 0 && (
        <div className="roster">
          <ul className="list">
            {group.members.map((p) => (
              <li key={p.id} ref={p.id === focus ? focused : undefined}>
                <Token c={p} down={p.hp === 0} dead={isDead(p)} />
                <button className="entry" aria-expanded={open === p.id} onClick={() => setOpen(open === p.id ? null : p.id)}>
                  <strong>{p.name}</strong>
                  <small>
                    {p.level ? <b className="level">Level {p.level}</b> : 'No level yet'} · {p.class && `${titleCase(p.class)} · `}AC {p.ac} ·{' '}
                    <span className="together">
                      HP {p.hp === undefined ? p.maxHp : <b className="bad">{p.hp}/{p.maxHp}</b>}
                    </span>
                    {downState(p) && <> · <b className="bad together">{DOWN_TEXT[downState(p)!]}</b></>}
                    {p.tempHp !== undefined && <span className="together"> +{p.tempHp} temp</span>}
                    {p.exhaustion !== undefined && <> · <span className="together">Exhaustion {p.exhaustion}</span></>}
                  </small>
                  {(p.level || p.totalXp !== undefined) && <small>{progressText(p)}</small>}
                  {scoresOf(p).length > 0 && (
                    <small>
                      {scoresOf(p).map(([label, value], i) => (
                        <Fragment key={label}>{i > 0 && ' · '}<span className="together">{label} {value}</span></Fragment>
                      ))}
                    </small>
                  )}
                  <small>
                    {p.inspired && <><b className="good">Inspired</b> · </>}
                    <span className="link">{open === p.id ? 'Hide sheet' : 'Show sheet'}</span>
                  </small>
                </button>
                {levelUpOf(p) ? (
                  <button
                    className="primary"
                    aria-label={`Level up ${p.name}`}
                    title={`Enough XP for level ${levelUpOf(p)}`}
                    onClick={() => edit(p)}
                  >
                    Level up
                  </button>
                ) : (
                  <button aria-label={`Edit ${p.name}`} onClick={() => edit(p)}>Edit</button>
                )}
                {fight && <button disabled={!missing(p)} onClick={() => add([p])}>Add</button>}
                <button className="remove" aria-label={`Delete ${p.name}`} onClick={() => onDelete(p)}>✕</button>
                {open === p.id && (
                  <CharacterSheet member={p} change={(fn) => setAdventure((a) => updateMember(a, p.id, fn))} />
                )}
              </li>
            ))}
          </ul>
          {fight && (
            <button className="primary" disabled={!group.members.some(missing)} onClick={() => add(group.members)}>
              Add whole group
            </button>
          )}
          <div className="row">
            <button
              aria-expanded={resting && canRest} disabled={!canRest} title="Enter the HP the players rolled and refill power tokens"
              onClick={() => setResting(!resting)}
            >
              Short rest
            </button>
            <button
              disabled={!group.members.every(missing) || !group.members.some(needsRest)}
              onClick={() =>
                confirm(`Long rest: restore all HP and power tokens of "${group.name}" and lower exhaustion by 1?${group.members.some(isDead) ? ' The dead stay dead.' : ''}`) &&
                setAdventure((a) => longRest(a, group.id))
              }
            >
              Long rest
            </button>
          </div>
          {resting && canRest && (
            <ShortRest
              members={group.members.filter(needsShortRest)} onCancel={() => setResting(false)}
              onApply={(healed) => {
                setAdventure((a) => shortRest(a, group.id, healed))
                setResting(false)
              }}
            />
          )}
          <small className="hint">
            HP, exhaustion and power tokens carry over from combat. {group.members.every(missing) ? '' : 'Resting is available after the combat or while it is paused.'}
          </small>
          <GroupXp group={group} setAdventure={setAdventure} />
        </div>
      )}
      <form className="form" onSubmit={submit}>
        <label className="field">
          <span>{edited ? `Name (editing ${edited.name})` : 'New character (same name updates)'}</span>
          <input ref={nameInput} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        {clash && <small className="bad" role="alert">{group.name} already has a character with this name.</small>}
        <div className="row">
          <SelectField label="Class" value={className} onChange={setClassName} options={CLASS_NAMES} none="Not set" />
          <SelectField label="Level" value={shownLevel} onChange={setLevel} options={LEVELS} none="Not set" />
        </div>
        {gains.length > 0 && (
          <p className="gains" role="status"><small>Power tokens at level {shownLevel}:</small> {gainsText(gains)}</p>
        )}
        <div className="row">
          <NumberField label="AC" value={ac} onChange={setAc} />
          <NumberField label="Max HP" value={hp} onChange={setHp} />
          <NumberField label="Init bonus" value={bonus} onChange={setBonus} signed />
        </div>
        <div className="row">
          <NumberField label="HP now" value={shownHp} onChange={setHpNow} placeholder="Full" disabled={fighting} />
          <NumberField
            label="Exhaustion" value={shownExhaustion} onChange={setExhaustion} placeholder="None" disabled={fighting}
          />
          <NumberField
            label="XP" value={shownXp} onChange={setXp} disabled={!shownLevel}
            placeholder={shownLevel ? String(xpForLevel(Number(shownLevel))) : 'Set level'}
          />
        </div>
        <div className="form" role="group" aria-label="Passive scores and spell save DC">
          <small>Passive scores and spell save DC. Left empty, they follow the sheet.</small>
          <div className="row scores">{SCORES.map(([key, label]) => scoreField(key, label))}{scoreField('spellDc', 'Spell DC')}</div>
        </div>
        <div className="row">
          <button type="submit" disabled={clash}>Save character</button>
          {edited && <button type="button" onClick={clear}>Cancel</button>}
        </div>
      </form>
    </div>
  )
}
