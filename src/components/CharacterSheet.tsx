import { useContext, useState } from 'react'
import { titleCase } from '../domain/identity'
import {
  classFeaturesOf, editSheet, hitDiceOf, preparedOf, proficiencyOf, setUse, setUsed, spellDcOf, toggleInspired, usesOf,
} from '../domain/sheet'
import type { Attack, Feature, KnownSpell, PartyMember, Sheet } from '../domain/types'
import { Abilities } from './Abilities'
import { Lookup } from './Lookup'
import { AttackForm, DetailsForm, FeatureForm, SpellForm, spellLevelText, UsesForm } from './SheetForms'
import { scoresOf, signed } from './text'
import { UseTokens } from './UseTokens'

export type ChangeMember = (fn: (m: PartyMember) => PartyMember) => void

interface Props {
  member: PartyMember
  change: ChangeMember
}

type Section = 'tokens' | 'details' | 'attacks' | 'spells' | 'features'
type Listed = Attack | KnownSpell | Feature

/** Gleiche ID ersetzt den Eintrag */
const put = <T extends Listed>(list: T[] = [], item: T): T[] =>
  list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [...list, item]
const without = <T extends Listed>(list: T[] = [], id: string): T[] => list.filter((x) => x.id !== id)

/** Der ganze Bogen eines Charakters, jeder Abschnitt lässt sich dort ändern, wo er steht. Den Namen zeigt, wer ihn einbaut. */
export function CharacterSheet({ member, change }: Props) {
  const openLookup = useContext(Lookup)
  const [editing, setEditing] = useState<Section | null>(null)
  /** ID des Angriffs oder Merkmals im Formular; null = ein neues */
  const [item, setItem] = useState<string | null>(null)
  /** Stand vor und nach dem letzten Löschen. Das Undo steht hier, weil der allgemeine Hinweis hinter einem Dialog läge. */
  const [removed, setRemoved] = useState<{ name: string; section: Section | null; before?: Sheet; after?: Sheet } | null>(null)
  const { sheet = {} } = member
  const { attacks = [], spells = [], features = [] } = sheet
  const uses = usesOf(member)
  const dice = hitDiceOf(member)

  const toggle = (section: Section) => {
    setEditing(editing === section ? null : section)
    setItem(null)
  }
  const edit = (changes: (s: Sheet) => Partial<Sheet>) => change((m) => editSheet(m, changes(m.sheet ?? {})))
  const remove = (name: string, fn: (m: PartyMember) => PartyMember) => {
    const after = fn(member)
    change((m) => (m.sheet === member.sheet ? { ...m, sheet: after.sheet } : fn(m)))
    setRemoved({ name, section: editing, before: member.sheet, after: after.sheet })
    setItem(null)
  }
  const head = (section: Section, title: string) => (
    <>
      <div className="group-head">
        <h3>{title}</h3>
        <button aria-expanded={editing === section} aria-label={`${editing === section ? 'Done with' : 'Edit'} ${title}`} onClick={() => toggle(section)}>
          {editing === section ? 'Done' : 'Edit'}
        </button>
      </div>
      {removed?.section === section && removed.after === member.sheet && (
        <div className="given" role="status">
          <span>Deleted: <strong>{removed.name}</strong></span>
          <button
            onClick={() => {
              change((m) => (m.sheet === removed.after ? { ...m, sheet: removed.before } : m))
              setRemoved(null)
            }}
          >
            Undo
          </button>
        </div>
      )}
    </>
  )
  const saved = <T,>(fn: (x: T) => void) => (x: T) => {
    fn(x)
    setItem(null)
  }

  const dc = spellDcOf(member)
  const prepared = preparedOf(member)
  const classFeatures = classFeaturesOf(member)
  const vitals: [label: string, value: string | undefined][] = [
    ['AC', String(member.ac)], ['HP', `${member.hp ?? member.maxHp}/${member.maxHp}`], ['Initiative', signed(member.initiativeBonus)],
    ['Speed', sheet.speed], ['Spell DC', dc === undefined ? undefined : String(dc)],
    ['Proficiency', member.level ? signed(proficiencyOf(member)) : undefined],
  ]
  const details: [label: string, value: string | 0 | undefined][] = [
    ...scoresOf(member).filter(([label]) => label !== 'Spell DC').map(([label, v]): [string, string] => [`Passive ${label}`, String(v)]),
    ['HP on a short rest', sheet.restHp && String(sheet.restHp)], ['Senses', sheet.senses], ['Languages', sheet.languages],
  ]
  const about = [sheet.species, member.class && titleCase(member.class), sheet.background].filter(Boolean).join(' · ')

  return (
    <div className="character">
      <div className="vitals">
        {about && <p className="line">{about}</p>}
        <dl>
          {vitals.map(([label, value]) => value && <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl>
      </div>
      <div className="sheet-parts">
        <section>
          {head('tokens', 'Power tokens')}
          <div className="row inspiration">
            <button aria-pressed={!!member.inspired} onClick={() => change(toggleInspired)}>
              {member.inspired ? 'Has Heroic Inspiration' : 'No Heroic Inspiration'}
            </button>
            <button className="chip rules" onClick={() => openLookup({ kind: 'rule', name: 'Heroic Inspiration' })}>What is this?</button>
          </div>
          {editing === 'tokens' ? (
            <UsesForm member={member} onChange={change} onRemove={(name) => remove(name, (m) => setUse(m, name, null))} />
          ) : (
            <UseTokens member={member} uses={[...uses, ...(dice ? [dice] : [])]} onUsed={(name, used) => change((m) => setUsed(m, name, used))} />
          )}
          {(!member.class || !member.level) && (
            <p className="hint">Set class and level to get the spell slots and tokens of the class. Their number grows with the level.</p>
          )}
        </section>

        <div className="numbers">
          <section>
            <div className="group-head"><h3>Abilities</h3></div>
            <Abilities member={member} change={change} />
          </section>
          <section>
            {head('details', 'Details')}
            {editing === 'details' ? (
              <DetailsForm
                member={member} onCancel={() => setEditing(null)}
                onSave={(changes) => {
                  edit(() => changes)
                  setEditing(null)
                }}
              />
            ) : details.some(([, value]) => value) ? (
              <dl className="sheet-details">
                {details.map(([label, value]) => value && <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
              </dl>
            ) : <p className="hint">Species, speed, languages and the HP regained on a short rest go here.</p>}
          </section>
        </div>

        <section>
          {head('attacks', 'Attacks')}
          <ul className="known">
            {attacks.map((a) => (
              <li key={a.id}>
                {editing === 'attacks' && item === a.id ? (
                  <AttackForm
                    start={a} onCancel={() => setItem(null)} onSave={saved((x) => edit((s) => ({ attacks: put(s.attacks, x) })))}
                    onRemove={() => remove(a.name, (m) => editSheet(m, { attacks: without(m.sheet?.attacks, a.id) }))}
                  />
                ) : (
                  <>
                    <span className="entry">
                      <span>
                        <Named name={a.name} entry={a.entry} kind="gear" />
                        {a.bonus !== undefined && <> <b>{signed(a.bonus)}</b> to hit</>}
                        {a.damage && <> · {a.damage}</>}
                      </span>
                      {a.note && <small>{a.note}</small>}
                    </span>
                    {editing === 'attacks' && <button aria-label={`Change ${a.name}`} onClick={() => setItem(a.id)}>Change</button>}
                  </>
                )}
              </li>
            ))}
          </ul>
          {editing === 'attacks' && !item && (
            <AttackForm onSave={(x) => edit((s) => ({ attacks: put(s.attacks, x) }))} onRemove={() => {}} onCancel={() => {}} />
          )}
          {!attacks.length && editing !== 'attacks' && <p className="hint">No attacks yet.</p>}
        </section>

        <section>
          {head('spells', 'Spells')}
          {(dc !== undefined || prepared.max !== undefined) && (
            <dl className="facts">
              {dc !== undefined && <div><dt>Spell save DC</dt><dd>{dc}</dd></div>}
              {dc !== undefined && <div><dt>Spell attack</dt><dd>{signed(dc - 8)}</dd></div>}
              {prepared.max !== undefined && (
                <div>
                  <dt>Prepared</dt>
                  <dd className={prepared.count > prepared.max ? 'bad' : undefined}>{prepared.count} of {prepared.max}</dd>
                </div>
              )}
            </dl>
          )}
          {Array.from({ length: 10 }, (_, level) => ({ level, list: spells.filter((s) => s.level === level) }))
            .filter(({ list }) => list.length > 0)
            .map(({ level, list }) => {
              const slots = level ? uses.find((u) => u.slot === level && u.max > 0) : undefined
              return (
                <div key={level}>
                  <h4>{spellLevelText(level)}{slots && <small> {slots.max - slots.used} of {slots.max} slots left</small>}</h4>
                  <ul className="known spells">
                    {[...list].sort((a, b) => a.name.localeCompare(b.name, 'en')).map((s) => (
                      <li key={s.id}>
                        <span className={s.unprepared ? 'entry unprepared' : 'entry'}><Named name={s.name} entry={s.entry} kind="spell" /></span>
                        {level > 0 && (
                          <button
                            aria-pressed={!s.unprepared} aria-label={`${s.name} prepared`}
                            onClick={() => {
                              const { unprepared, ...rest } = s
                              edit((x) => ({ spells: put(x.spells, unprepared ? rest : { ...rest, unprepared: true }) }))
                            }}
                          >
                            {s.unprepared ? 'Not prepared' : 'Prepared'}
                          </button>
                        )}
                        {editing === 'spells' && (
                          <button
                            className="remove" aria-label={`Remove ${s.name}`}
                            onClick={() => remove(s.name, (m) => editSheet(m, { spells: without(m.sheet?.spells, s.id) }))}
                          >
                            ✕
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )
            })}
          {editing === 'spells' && (
            <SpellForm
              onAdd={(spell) => edit((s) => (s.spells?.some((x) => x.name === spell.name) ? {} : { spells: put(s.spells, spell) }))}
            />
          )}
          {!spells.length && editing !== 'spells' && <p className="hint">No spells yet.</p>}
        </section>

        <section>
          {head('features', 'Features')}
          {classFeatures.length > 0 && (
            <div className="class-features">
              <small>{titleCase(member.class!)} up to level {member.level}, tap to read</small>
              <div className="chips">
                {classFeatures.map((f) => (
                  <button key={f.rule} className="chip" onClick={() => openLookup({ kind: 'rule', name: f.rule })}>{f.name}</button>
                ))}
              </div>
            </div>
          )}
          <ul className="known">
            {features.map((f) => (
              <li key={f.id}>
                {editing === 'features' && item === f.id ? (
                  <FeatureForm
                    start={f} role={member.class} onCancel={() => setItem(null)} onSave={saved((x) => edit((s) => ({ features: put(s.features, x) })))}
                    onRemove={() => remove(f.name, (m) => editSheet(m, { features: without(m.sheet?.features, f.id) }))}
                  />
                ) : (
                  <>
                    <span className="entry"><Named name={f.name} entry={f.entry} kind="rule" />{f.text && <span className="text">{f.text}</span>}</span>
                    {editing === 'features' && <button aria-label={`Change ${f.name}`} onClick={() => setItem(f.id)}>Change</button>}
                  </>
                )}
              </li>
            ))}
          </ul>
          {editing === 'features' && !item && (
            <FeatureForm role={member.class} onSave={(x) => edit((s) => ({ features: put(s.features, x) }))} onRemove={() => {}} onCancel={() => {}} />
          )}
          {!features.length && editing !== 'features' && <p className="hint">Add what the species, the background or feats bring.</p>}
        </section>
      </div>
    </div>
  )
}

/** Steht der Eintrag im SRD, lässt er sich antippen und lesen */
function Named({ name, entry, kind }: { name: string; entry?: string; kind: 'gear' | 'spell' | 'rule' }) {
  const open = useContext(Lookup)
  return entry
    ? <button className="link named" onClick={() => open({ kind, name: entry })}>{name}</button>
    : <strong>{name}</strong>
}
