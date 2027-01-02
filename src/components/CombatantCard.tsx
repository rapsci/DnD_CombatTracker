import { useEffect, useId, useRef, useState } from 'react'
import { crOf } from '../domain/challenge'
import * as combat from '../domain/combat'
import { effectRef, isBuff } from '../domain/conditions'
import { creatureTypeOf, describe, healthState, roleOf, titleCase } from '../domain/identity'
import { setUsed, toggleInspired, usesOf } from '../domain/sheet'
import type { StatBlock } from '../domain/srd'
import {
  CLASS_NAMES, CREATURE_TYPES, type ChallengeRating, type ClassName, type Combat, type Combatant, type Condition, type Counter,
  type CreatureType, type PartyMember,
} from '../domain/types'
import { ChallengeFields, readXp } from './ChallengeFields'
import type { ChangeMember } from './CharacterSheet'
import { ConditionPicker } from './ConditionPicker'
import { ConditionRules } from './ConditionRules'
import { NotesPanel } from './NotesPanel'
import { NumberField } from './NumberField'
import { RichLine } from './RichText'
import { SelectField } from './SelectField'
import { SideToggle } from './SideToggle'
import { saveText, signed } from './text'
import { Token } from './Token'
import { UseTokens } from './UseTokens'

type Change = (fn: (c: Combat) => Combat) => void

interface Props {
  c: Combatant
  state: Combat
  /** nur Charaktere aus der Party. Level, Tokens und Inspiration liegen dort, nie im Kampf */
  member?: PartyMember
  changeMember: ChangeMember
  change: Change
  /** nach dem laufenden Zug dran */
  next: boolean
  /** aufgeklappt, ohne am Zug zu sein. Das ist höchstens eine Karte, deshalb weiß es die Liste */
  open: boolean
  onToggle: (card: HTMLElement) => void
  /** zeigt den Stat Block oder den Bogen; fehlt, wenn es keinen gibt */
  onCard?: () => void
  /** Auf der Karte wurde etwas angeklickt: Der Stat Block daneben zieht mit */
  onFollow: () => void
  /** Resistances, Immunities und Vulnerabilities */
  defenses: StatBlock['details']
  /** nur im Zielmodus: Anteil am Schaden, null = kein Ziel */
  target?: { share: combat.Share | null; onPick: (share: combat.Share | null) => void }
}

export const initiativeId = (id: string) => `initiative-${id}`

export function CombatantCard({ c, state, member, changeMember, change, next, open, onToggle, onCard, onFollow, defenses, target }: Props) {
  const [amount, setAmount] = useState('')
  // Beim Tippen steht der Würfelwert im Feld, sonst die Summe. null = nichts geändert
  const [draft, setDraft] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [panel, setPanel] = useState<'conditions' | 'rules' | 'edit' | 'notes' | null>(null)
  const card = useRef<HTMLLIElement>(null)
  const initiative = useRef<HTMLInputElement>(null)
  const bodyId = useId()

  const active = state.activeId === c.id
  const expanded = !target && (active || open)
  const health = healthState(c)
  const dying = combat.deathState(c)
  const value = Math.floor(Number(amount))

  // Mit jedem Zug beginnt die Liste wieder aufgeräumt
  useEffect(() => {
    setPanel(null)
    setAmount('')
  }, [state.activeId, state.round])

  const wasActive = useRef(active)
  useEffect(() => {
    if (active && !wasActive.current) card.current?.scrollIntoView({ block: 'nearest' })
    wasActive.current = active
  }, [active])

  const apply = (fn: (s: Combat, id: string, n: number) => Combat) => {
    if (value > 0) change((s) => fn(s, c.id, value))
    setAmount('')
  }
  const typedRoll = draft === null || draft.trim() === '' ? null : Math.trunc(Number(draft))
  const group = typedRoll === null ? [] : combat.sameKind(state, c.id)
  const commitRoll = () => {
    if (draft !== null) change((s) => combat.setRoll(s, c.id, typedRoll))
    setDraft(null)
    setEditing(false)
  }

  return (
    <li
      ref={card}
      className={`card ${roleOf(c)} ${health} ${active ? 'active' : ''} ${expanded ? 'open' : ''}`}
      aria-current={active || undefined}
      onClick={target ? undefined : onFollow}
    >
      <div className="card-head">
        <div className="init">
          <input
            ref={initiative}
            id={initiativeId(c.id)}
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
        {active || target ? (
          <div className="summary"><Summary c={c} member={member} expanded={expanded} next={next} /></div>
        ) : (
          <button className="summary" aria-expanded={open} aria-controls={bodyId} onClick={() => onToggle(card.current!)}>
            <Summary c={c} member={member} expanded={open} next={next} />
          </button>
        )}
      </div>

      <div className="hpbar">
        <div style={{ width: `${c.maxHp > 0 ? (c.hp / c.maxHp) * 100 : 0}%` }} />
      </div>

      {group.length > 1 && (
        <div className="card-row">
          <button
            // hält den Fokus im Feld, sonst verschwindet der Button vor dem Klick
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              change((s) => combat.setRollForAll(s, c.id, typedRoll))
              initiative.current?.blur()
            }}
          >
            Use {typedRoll} for all {group.length} × {combat.baseName(c.name)}
          </button>
        </div>
      )}

      {target && defenses.length > 0 && <div className="card-row"><Defenses list={defenses} /></div>}
      {target && (
        <div className="card-row" role="group" aria-label={`Damage share of ${c.name}`}>
          {combat.SHARES.map((share) => (
            <button
              key={share}
              aria-pressed={target.share === share}
              onClick={() => target.onPick(target.share === share ? null : share)}
            >
              {titleCase(share)}
            </button>
          ))}
        </div>
      )}

      {/* auch bei zugeklappter Karte, sonst geht der Save unter */}
      {!target && c.concentrationDcs && (
        <div className="card-row concentration" role="group" aria-label={`Concentration of ${c.name}`}>
          <span>
            Concentration: <strong>CON save DC {c.concentrationDcs[0]}</strong>
            {c.concentrationDcs.length > 1 && <small> (1 of {c.concentrationDcs.length})</small>}
          </span>
          <button onClick={() => change((s) => combat.keepConcentration(s, c.id))}>Kept</button>
          <button className="damage" onClick={() => change((s) => combat.removeCondition(s, c.id, 'Concentration'))}>
            Lost
          </button>
        </div>
      )}

      {!target && c.conditions.map((k) => k.save && k.saveDue && (
        <div key={k.name} className="card-row concentration" role="group" aria-label={`${k.name} on ${c.name}`}>
          <span>
            {k.name}: <strong>{saveText(k.save)}</strong> <small>at the {k.save.at ?? 'end'} of this turn</small>
          </span>
          <button onClick={() => change((s) => combat.removeCondition(s, c.id, k.name))}>Saved</button>
          <button className="damage" onClick={() => change((s) => combat.failSave(s, c.id, k.name))}>Failed</button>
        </div>
      ))}
      {!target && c.counters?.map((k) => k.due && (
        <div key={k.name} className="card-row concentration" role="group" aria-label={`Recharge of ${c.name}`}>
          <span>{k.name}: <strong>roll 1d6</strong> <small>{rechargeText(k)}</small></span>
          <button onClick={() => change((s) => combat.setCounterUsed(s, c.id, k.name, 0))}>Recharged</button>
          <button onClick={() => change((s) => combat.setCounterUsed(s, c.id, k.name, k.used ?? k.max))}>Not yet</button>
        </div>
      ))}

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
                  {k.rounds === undefined ? (k.heldBy || k.save ? '' : ' ∞') : ` (${k.rounds} rd${turnOf(k, state)})`}
                  {holderOf(k, state)}{k.save && `, ${saveText(k.save)}`} ✕
                </button>
              ))}
              {c.conditions.some((k) => effectRef(k.name)) && (
                <button
                  className="chip rules"
                  title="What these conditions do"
                  aria-expanded={panel === 'rules'}
                  onClick={() => setPanel(panel === 'rules' ? null : 'rules')}
                >
                  {panel === 'rules' ? 'Hide rules' : 'Rules'}
                </button>
              )}
            </div>
          )}
          {panel === 'rules' && <ConditionRules names={c.conditions.map((k) => k.name)} />}

          {dying && (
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

          {member && (
            <div className="powers">
              <button className="inspired" aria-pressed={!!member.inspired} onClick={() => changeMember(toggleInspired)}>
                {member.inspired ? 'Has Heroic Inspiration' : 'No Heroic Inspiration'}
              </button>
              <UseTokens compact member={member} uses={usesOf(member)} onUsed={(name, used) => changeMember((m) => setUsed(m, name, used))} />
            </div>
          )}

          {c.counters && (
            <div className="saves counters">
              {c.counters.map((k) => (
                <div key={k.name} role="group" aria-label={`${k.name}, used`}>
                  <span>{k.name} {k.eachTurn ? <small>each turn</small> : k.recharge && <small>{rechargeText(k)}</small>}</span>
                  {Array.from({ length: k.max }, (_, i) => i + 1).map((n) => (
                    <input
                      key={n}
                      type="checkbox"
                      aria-label={`${k.name} use ${n}`}
                      checked={(k.used ?? 0) >= n}
                      onChange={(e) =>
                        change((s) => combat.setCounterUsed(s, c.id, k.name, e.target.checked ? n : n - 1))}
                    />
                  ))}
                </div>
              ))}
            </div>
          )}

          {defenses.length > 0 && <Defenses list={defenses} />}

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
            {dying && dying !== 'dead' && (
              <button
                className="damage"
                title="Critical hit at 0 HP: two failed death saves"
                onClick={() => apply((s, id, n) => combat.damage(s, id, n, true))}
              >
                Crit
              </button>
            )}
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

          {value > 0 && (
            <div className="actions shares" role="group" aria-label="Damage for a save, resistance or vulnerability">
              {(['half', 'double'] as const).map((share) => {
                const part = combat.shareOf(value, share)
                return (
                  <button
                    key={share} className="damage" disabled={!part}
                    onClick={() => apply((s, id) => combat.damage(s, id, part))}
                  >
                    {titleCase(share)}: {part}
                  </button>
                )
              })}
            </div>
          )}

          <div className="actions secondary">
            {onCard && (
              <button title={member ? 'Show the character sheet' : 'Show the stat block'} onClick={onCard}>{member ? 'Sheet' : 'Stats'}</button>
            )}
            <button aria-expanded={panel === 'conditions'} onClick={() => setPanel(panel === 'conditions' ? null : 'conditions')}>
              + Condition
            </button>
            <button aria-expanded={panel === 'edit'} onClick={() => setPanel(panel === 'edit' ? null : 'edit')}>Edit</button>
            <button aria-expanded={panel === 'notes'} onClick={() => setPanel(panel === 'notes' ? null : 'notes')}>Notes</button>
            {combat.canMove(state, c.id, -1) && (
              <button aria-label="Move up (tie)" onClick={() => change((s) => combat.move(s, c.id, -1))}>↑</button>
            )}
            {combat.canMove(state, c.id, 1) && (
              <button aria-label="Move down (tie)" onClick={() => change((s) => combat.move(s, c.id, 1))}>↓</button>
            )}
            {state.round > 0 && (
              <>
                {/* am Handy eine eigene Zeile mit Remove, sonst stünde das dort allein */}
                <span className="break" />
                <button
                  aria-pressed={!!c.reacted} title="Used until the start of its next turn"
                  onClick={() => change((s) => combat.toggleReaction(s, c.id))}
                >
                  Reaction
                </button>
              </>
            )}
            <button className="remove" onClick={() => change((s) => combat.removeCombatant(s, c.id))}>Remove</button>
          </div>

          {panel === 'conditions' && (
            <ConditionPicker
              state={state}
              target={c}
              onPick={(name, duration) => change((s) => combat.setCondition(s, c.id, name, duration))}
            />
          )}
          {panel === 'notes' && <NotesPanel c={c} change={change} noteOnly={!!member} />}
          {panel === 'edit' && <EditForm c={c} change={change} onDone={() => setPanel(null)} />}
        </div>
      )}
    </li>
  )
}

const Defenses = ({ list }: { list: StatBlock['details'] }) => (
  <dl className="facts defenses">
    {list.map(([label, text]) => <div key={label}><dt>{label}</dt><dd><RichLine text={text} /></dd></div>)}
  </dl>
)

/** z. B. "recharges on 5–6" */
const rechargeText = ({ recharge }: Counter) => `recharges on ${recharge === 6 ? 6 : `${recharge}–6`}`

/** Nur wenn der Effekt nicht wie üblich am Ende des eigenen Zuges zählt, z. B. ", start of Mira's turn" */
function turnOf({ by, at }: Condition, state: Combat): string {
  if (!by && !at) return ''
  const caster = state.combatants.find((c) => c.id === by)
  return `, ${at ?? 'end'} of ${caster ? `${caster.name}'s` : 'own'} turn`
}

/** Wessen Concentration den Effekt hält, z. B. ", Mira's concentration" */
function holderOf({ heldBy }: Condition, state: Combat): string {
  const holder = state.combatants.find((c) => c.id === heldBy)
  return holder ? `, ${holder.name}'s concentration` : ''
}

/** Alles, was man auch bei zugeklappter Karte sehen muss. Nur spans, weil es in einem Button steht. */
function Summary({ c, member, expanded, next }: { c: Combatant; member?: PartyMember; expanded: boolean; next: boolean }) {
  const health = healthState(c)
  const dying = combat.deathState(c)
  const down = health === 'down'
  const { successes, failures } = c.deathSaves
  const cr = c.kind === 'monster' && crOf(c)
  return (
    <>
      <Token c={c} down={down} dead={dying ? dying === 'dead' : down} />
      <span className="who">
        <strong>{c.name}</strong>
        <small>
          <span className="role">{describe(c)}</span>
          {member?.level && <> · <span className="together">Level {member.level}</span></>}
          {cr && <> · <span className="together">CR {cr}</span></>}
          {health !== 'healthy' && <b className="bad"> · {dying ? titleCase(dying) : down ? 'Down' : 'Bloodied'}</b>}
          {next && <b className="next"> · Up next</b>}
        </small>
        {c.note && <small className="note">{c.note}</small>}
        {!expanded && dying === 'dying' && (
          <small>Death saves: {successes} passed, {failures} failed</small>
        )}
        {!expanded && (c.conditions.length > 0 || c.reacted || member?.inspired) && (
          <span className="tags">
            {member?.inspired && <span className="tag buff">Inspired</span>}
            {c.reacted && <span className="tag">Reaction used</span>}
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

function EditForm({ c, change, onDone }: { c: Combatant; change: Change; onDone: () => void }) {
  const [name, setName] = useState(c.name)
  const [maxHp, setMaxHp] = useState(String(c.maxHp))
  const [ac, setAc] = useState(String(c.ac))
  const [bonus, setBonus] = useState(String(c.initiativeBonus))
  const [side, setSide] = useState(combat.sideOf(c))
  const [type, setType] = useState<CreatureType | ''>(creatureTypeOf(c) ?? '')
  const [className, setClassName] = useState<ClassName | ''>(c.class ?? '')
  const [cr, setCr] = useState<ChallengeRating | ''>(crOf(c) ?? '')
  const [xp, setXp] = useState(c.xp?.toString() ?? '')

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
            ...(c.kind === 'monster' ? { side, type: type || undefined, cr: cr || undefined, xp: readXp(xp) } : { class: className || undefined }),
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
        <NumberField label="Init bonus" value={bonus} onChange={setBonus} signed />
      </div>
      {c.kind === 'monster' && <ChallengeFields cr={cr} onCr={setCr} xp={xp} onXp={setXp} />}
      <button type="submit">Save</button>
    </form>
  )
}
