import { useContext, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { allMembers, updateAdventure, updateMember } from '../domain/adventures'
import { rewardOf } from '../domain/challenge'
import {
  addCombatants, baseName, emptyCombat, enemiesDown, missingInitiative, nextTurn, previousTurn, standing, takesTurns, upNext,
  type Share,
} from '../domain/combat'
import { endEncounter } from '../domain/encounters'
import { applyCombat, describeChange, redo, undo } from '../domain/history'
import { difficultyOf, memberOf, type Difficulty } from '../domain/levels'
import { lootOf } from '../domain/loot'
import { cardOf, defensesOf, saveMonster } from '../domain/monsters'
import type { Adventure, AppData, Combat, Combatant, Encounter, PartyMember, Side } from '../domain/types'
import { AddPanel } from './AddPanel'
import { CharacterSheet } from './CharacterSheet'
import { CombatantCard, initiativeId } from './CombatantCard'
import { DialogFrame } from './DialogFrame'
import { EntryView } from './EntryView'
import { Icon } from './Icon'
import { Lookup } from './Lookup'
import { PartyPanel } from './LibraryPanels'
import { SuggestPanel } from './SuggestPanel'
import { TargetBar } from './TargetBar'
import { budgetText, count, number, xpText } from './text'
import { Token } from './Token'
import { TreasureList } from './TreasureList'
import { useShortcuts } from './useShortcuts'
import { useWakeLock } from './useWakeLock'
import { useWide } from './useWide'

/** So lange bleibt der Hinweis nach Undo stehen, in Millisekunden */
const NOTICE_TIME = 8000

const TABS = [
  ['main', 'Combat', 'fighter'],
  ['add', 'Add', 'monster'],
  ['party', 'Party', 'hero'],
  ['card', 'Stat block', 'book'],
  ['loot', 'Loot', 'loot'],
] as const
type Tab = (typeof TABS)[number][0]
/** Am Handy steht der Kampf im eigenen Reiter und der Stat Block öffnet sich darüber, am PC steht beides nebeneinander. */
const tabsFor = (wide: boolean) => TABS.filter(([id]) => id !== (wide ? 'main' : 'card'))

interface Props {
  adventure: Adventure
  encounter: Encounter
  data: AppData
  setData: (fn: (d: AppData) => AppData) => void
  /** der Kampf wurde beendet, danach folgt onClose */
  onEnd: () => void
  onSearch: () => void
  onDice: () => void
  onClose: () => void
  /** Warnungen der App, stehen unter der Kopfzeile */
  children: React.ReactNode
}

export function EncounterView({ adventure, encounter, data, setData, onEnd, onSearch, onDice, onClose, children }: Props) {
  const wide = useWide()
  const [selected, setTab] = useState<Tab>('main')
  const tabs = tabsFor(wide)
  const tab = tabs.some(([id]) => id === selected) ? selected : tabs[0][0]

  const setAdventure = (fn: (a: Adventure) => Adventure) => setData((d) => updateAdventure(d, adventure.id, fn))
  const change = (fn: (c: Combat) => Combat) => setAdventure((a) => applyCombat(a, encounter.id, fn))
  const { combat, history } = encounter
  useWakeLock(combat.round > 0)
  const canStart = combat.combatants.some(takesTurns)
  const missing = combat.round ? [] : missingInitiative(combat)
  const active = combat.combatants.find((c) => c.id === combat.activeId)
  const next = combat.combatants.find((c) => c.id === upNext(combat))
  const size = combat.combatants.length
  const difficulty = combat.round ? null : difficultyOf(adventure, combat)

  /**
   * Was im Reiter "Stat block" steht: Name eines Monsters, ID eines Charakters oder wer keine Karte hat. Er folgt dem Zug
   * der Monster und jedem Klick auf eine Karte. Ist ein Charakter dran, bleibt das letzte stehen, bis man ihn anklickt.
   */
  const [card, setCard] = useState<{ monster: string } | { member: string } | { none: string } | null>(null)
  const side = useRef<HTMLElement>(null)
  const openLookup = useContext(Lookup)
  const monsterCard = (c: Combatant) => {
    const monster = cardOf(c, data.monsters)
    return monster ? { monster } : { none: c.name }
  }
  const turnOf = active && active.kind !== 'pc' ? JSON.stringify(monsterCard(active)) : null
  useEffect(() => {
    if (turnOf) setCard(JSON.parse(turnOf))
  }, [turnOf, combat.activeId])
  /** Am Handy nicht: Dort wäre jeder Tipp ein Dialog */
  const follow = (c: Combatant, member?: PartyMember) => wide && setCard(member ? { member: member.id } : monsterCard(c))
  // Eine andere Karte beginnt oben
  const cardKey = JSON.stringify(card)
  useEffect(() => {
    if (tab === 'card') side.current?.scrollTo(0, 0)
  }, [cardKey])
  const showCard = (name: string) => {
    if (!wide) return openLookup({ kind: 'monster', name })
    setCard({ monster: name })
    setTab('card')
  }
  const changeMember = (id: string, fn: (m: PartyMember) => PartyMember) => setAdventure((a) => updateMember(a, id, fn))
  /** Am Handy öffnet er sich als Dialog */
  const showSheet = (id: string) => {
    setCard({ member: id })
    if (wide) setTab('card')
  }
  const shown = card && 'member' in card ? allMembers(adventure).find((m) => m.id === card.member) : undefined
  const sheet = shown && (
    <>
      <h2>{shown.name}</h2>
      <CharacterSheet key={shown.id} member={shown} change={(fn) => changeMember(shown.id, fn)} />
    </>
  )

  /** Aufgeklappt ist, wer am Zug ist, und höchstens einer dazu. Mit jedem Zug ist die Liste wieder aufgeräumt. */
  const [openId, setOpenId] = useState<string | null>(null)
  useEffect(() => setOpenId(null), [combat.activeId, combat.round])
  /** Klappt dabei weiter oben eine Karte zu, bleibt die angetippte, wo sie ist, soweit die Seite das hergibt */
  const toggle = (id: string, card: HTMLElement) => {
    const before = card.getBoundingClientRect().top
    flushSync(() => setOpenId(openId === id ? null : id))
    window.scrollBy({ top: card.getBoundingClientRect().top - before, behavior: 'instant' })
  }

  /** Zielmodus: Anteil am Schaden je Combatant. null = aus */
  const [shares, setShares] = useState<Record<string, Share | null> | null>(null)
  // Undo kann Combatants entfernen, die schon gewählt waren
  const targets = combat.combatants.flatMap((c) => {
    const share = shares?.[c.id]
    return share ? [{ id: c.id, share }] : []
  })

  const pickSide = (side: Side) => {
    const ids = standing(combat, side).map((c) => c.id)
    // Sind alle gewählt, wählt ein zweiter Tipp sie wieder ab. Wer schon auf Half oder Double steht, bleibt es.
    const share = ids.every((id) => shares?.[id]) ? null : 'full'
    setShares({ ...shares, ...Object.fromEntries(ids.map((id) => [id, share && (shares?.[id] ?? share)])) })
  }

  /** Zählt jedes Undo und Redo, damit der Hinweis jedes Mal neu läuft. 0 = ausgeblendet */
  const [notice, setNotice] = useState(0)
  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(0), NOTICE_TIME)
    return () => clearTimeout(timer)
  }, [notice])
  const step = (fn: typeof undo) => {
    setAdventure((a) => fn(a, encounter.id))
    setNotice((n) => n + 1)
  }
  const last = history.at(-1)
  const undone = encounter.redo?.at(-1)

  /** Nach "Keep going" ist Ruhe, bis wieder ein Gegner steht */
  const won = enemiesDown(combat)
  const [keepGoing, setKeepGoing] = useState(false)
  useEffect(() => {
    if (!won) setKeepGoing(false)
  }, [won])

  const startOrNext = () => {
    if (!missing.length) return change(nextTurn)
    // Statt zu starten zum ersten fehlenden Wurf springen; am Handy ist die Liste evtl. gerade ausgeblendet
    flushSync(() => setTab('main'))
    document.getElementById(initiativeId(missing[0].id))?.focus()
  }

  useShortcuts({
    n: () => canStart && startOrNext(),
    p: () => change(previousTurn),
    'ctrl+z': () => step(undo),
    'ctrl+y': () => step(redo),
    'ctrl+shift+z': () => step(redo),
  })

  // ohne Rückfrage, weil "Resume" in der Übersicht alles zurückholt
  const end = () => {
    setAdventure((a) => endEncounter(a, encounter.id))
    onEnd()
    onClose()
  }
  const endButton = combat.round > 0 && <button className="remove" onClick={end}>End combat</button>

  return (
    <div className="app" data-tab={tab}>
      <header className="head">
        <div className="where">
          <button onClick={onClose}><span aria-hidden="true">‹</span> Combats</button>
          <h1 title={encounter.name}>{encounter.name}</h1>
          {!wide && endButton}
        </div>
        <div className="turn">
          <span className="round">
            {combat.round ? <>Round <strong>{combat.round}</strong></> : 'Not started'}
          </span>
          {missing.length > 0 ? (
            <small className="bad">{missing.length} {missing.length === 1 ? 'roll' : 'rolls'} missing</small>
          ) : (
            <small>{active ? `${active.name}${wide && next ? ` · next: ${next.name}` : ''}` : `${size} ${size === 1 ? 'combatant' : 'combatants'}`}</small>
          )}
        </div>
        <div className="controls">
          <button
            disabled={!last}
            title={last && `${describeChange(last, combat)} (Ctrl+Z)`}
            onClick={() => step(undo)}
          >
            Undo
          </button>
          <button disabled={!combat.round} title="Key P" onClick={() => change(previousTurn)}>Previous</button>
          {wide && endButton}
          {/* nicht disabled: Der Klick übernimmt noch den zuletzt getippten Wurf oder zeigt, welcher fehlt */}
          <button
            className="primary"
            disabled={!canStart}
            aria-disabled={missing.length > 0 || undefined}
            title={missing.length ? 'Enter all initiative rolls first' : 'Key N'}
            onClick={startOrNext}
          >
            {combat.round ? 'Next turn' : 'Start'}
          </button>
        </div>
      </header>

      <div className="notices">{children}</div>

      <div className="toast" role="status">
        {notice > 0 && undone ? (
          <>
            <span>Undone: <strong>{describeChange(combat, undone)}</strong></span>
            <button title="Ctrl+Y" onClick={() => step(redo)}>Redo</button>
          </>
        ) : won && !keepGoing && (
          <>
            <span><strong>All enemies are down</strong> <small>{xpText(rewardOf(combat))}</small></span>
            <div className="row">
              <button onClick={() => setKeepGoing(true)}>Keep going</button>
              <button className="primary" onClick={end}>End combat</button>
            </div>
          </>
        )}
      </div>

      <main className={size > 1 || shares ? 'with-bar' : undefined}>
        {combat.combatants.length === 0 ? (
          <div className="empty">
            <Icon name="dragon" />
            <p>No combatants yet. Add monsters or your party.</p>
          </div>
        ) : (
          <>
            {difficulty && <DifficultyLine difficulty={difficulty} />}
            <ul className="combatants">
              {combat.combatants.map((c) => {
                const name = cardOf(c, data.monsters)
                const member = memberOf(adventure, c)
                return (
                  <CombatantCard
                    key={c.id}
                    c={c}
                    state={combat}
                    member={member}
                    changeMember={(fn) => member && changeMember(member.id, fn)}
                    change={change}
                    next={c === next}
                    open={openId === c.id}
                    onToggle={(card) => toggle(c.id, card)}
                    onFollow={() => follow(c, member)}
                    onCard={member ? () => showSheet(member.id) : name ? () => showCard(name) : undefined}
                    defenses={defensesOf(c, data.monsters)}
                    target={shares
                      ? { share: shares[c.id] ?? null, onPick: (share) => setShares({ ...shares, [c.id]: share }) }
                      : undefined}
                  />
                )
              })}
            </ul>
            {!shares && combat.round === 0 && (
              <button className="remove" onClick={() => change(() => emptyCombat)}>Clear list</button>
            )}
            {shares ? (
              <TargetBar
                state={combat} targets={targets} change={change} onPickSide={pickSide} onDone={() => setShares(null)}
              />
            ) : size > 1 && (
              <button className="target-bar closed" onClick={() => setShares({})}>
                <span className="stack">
                  {combat.combatants.slice(0, 3).map((c) => <Token key={c.id} c={{ ...c, name: baseName(c.name) }} />)}
                </span>
                <span className="entry">
                  <strong>Affect several targets</strong>
                  <small>Damage, heal or add a condition</small>
                </span>
              </button>
            )}
          </>
        )}
      </main>

      <div className="side">
        <nav className="tabs">
          {tabs.map(([id, label, icon]) => (
            <button key={id} aria-pressed={tab === id} onClick={() => setTab(id)}>
              <Icon name={icon} />
              {label}
            </button>
          ))}
          {/* am PC stehen beide in der Hauptleiste */}
          {!wide && (
            <>
              <button onClick={onDice}><Icon name="dice" />Dice</button>
              <button onClick={onSearch}><Icon name="rules" />Look up</button>
            </>
          )}
        </nav>
        <aside ref={side}>
          <div className="group add">
            <AddPanel
              ownMonsters={data.monsters}
              onAdd={(template, count) => change((s) => addCombatants(s, template, count))}
              onSaveMonster={(m) => setData((d) => ({ ...d, monsters: saveMonster(d.monsters, m) }))}
            />
            {combat.round === 0 && (
              <SuggestPanel
                adventure={adventure} combat={combat} ownMonsters={data.monsters}
                onAdd={(template, count) => change((s) => addCombatants(s, template, count))}
              />
            )}
          </div>
          <div className="group party">
            <PartyPanel adventure={adventure} setAdventure={setAdventure} fight={{ encounter, change }} />
          </div>
          <div className="group loot">
            <section className="panel">
              <h2>Loot</h2>
              <p className="hint">What the group finds here. It is offered when the combat ends.</p>
              <TreasureList
                adventure={adventure} only={{ encounter: encounter.id }}
                change={(fn) => setAdventure((a) => ({ ...a, loot: fn(lootOf(a)) }))}
              />
            </section>
          </div>
          {wide && (
            <div className="group card-view">
              <section className="panel">
                {sheet ?? (card && 'monster' in card
                  ? <EntryView entry={{ kind: 'monster', name: card.monster }} ownMonsters={data.monsters} />
                  : card && 'none' in card
                    ? <p className="hint">{card.none} has no stat block. Add one with "Add monster" under Monsters, using the same name.</p>
                    : <p className="hint">Shows whose turn it is, or the card you click.</p>)}
              </section>
            </div>
          )}
        </aside>
      </div>
      {!wide && shown && <DialogFrame label={shown.name} onClose={() => setCard(null)}>{sheet}</DialogFrame>}
    </div>
  )
}

function DifficultyLine({ difficulty }: { difficulty: Difficulty }) {
  const { rating, total, weighted, unknown, group, characters, noLevel } = difficulty
  if (!rating) {
    return <p className="difficulty"><small>Set the level of {noLevel.join(', ')} in the party to see the difficulty.</small></p>
  }
  return (
    <p className="difficulty">
      <span>
        <strong>{rating}</strong> for {group ?? count(characters, 'character')} · {number(total)} XP
        {unknown > 0 && ` · ${unknown} without XP`}
      </span>
      {weighted > total && <small>Many enemies: as hard as {number(weighted)} XP</small>}
      <small>{budgetText(difficulty)}</small>
    </p>
  )
}
