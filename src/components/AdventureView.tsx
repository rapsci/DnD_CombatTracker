import { useState } from 'react'
import { updateAdventure } from '../domain/adventures'
import { addCombatants, emptyCombat, nextTurn, previousTurn, takesTurns } from '../domain/combat'
import { applyCombat, undo } from '../domain/history'
import { saveMonster } from '../domain/monsters'
import type { Adventure, AppData, Combat } from '../domain/types'
import { AddPanel } from './AddPanel'
import { CombatantCard } from './CombatantCard'
import { Icon } from './Icon'
import { EncounterPanel, MonsterPanel, PartyPanel } from './LibraryPanels'

const TABS = [
  ['combat', 'Combat', 'fighter'],
  ['add', 'Add', 'monster'],
  ['party', 'Party', 'hero'],
  ['more', 'More', 'book'],
] as const

interface Props {
  adventure: Adventure
  data: AppData
  setData: (fn: (d: AppData) => AppData) => void
  onClose: () => void
  /** Warnungen der App, stehen unter der Kopfzeile */
  children: React.ReactNode
}

export function AdventureView({ adventure, data, setData, onClose, children }: Props) {
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('combat')

  const setAdventure = (fn: (a: Adventure) => Adventure) => setData((d) => updateAdventure(d, adventure.id, fn))
  const change = (fn: (c: Combat) => Combat) => setAdventure((a) => applyCombat(a, fn))
  const { combat, history } = adventure
  const canStart = combat.combatants.some(takesTurns)

  return (
    <div className="app" data-tab={tab}>
      <div className="crumb">
        <button onClick={onClose}>‹ Adventures</button>
        <h1>{adventure.name}</h1>
      </div>
      <header>
        <div className="round">
          {combat.round ? <>Round <strong>{combat.round}</strong></> : 'Not started'}
        </div>
        <button disabled={!history.length} onClick={() => setAdventure(undo)}>Undo</button>
        <button disabled={!combat.round} onClick={() => change(previousTurn)}>Previous</button>
        <button className="primary" disabled={!canStart} onClick={() => change(nextTurn)}>
          {combat.round ? 'Next turn' : 'Start'}
        </button>
      </header>

      {children}

      <main>
        {combat.combatants.length === 0 ? (
          <div className="empty">
            <Icon name="dragon" />
            <p>No combatants yet. Add monsters or your party.</p>
          </div>
        ) : (
          <>
            <ul className="combatants">
              {combat.combatants.map((c) => (
                <CombatantCard key={c.id} c={c} state={combat} change={change} />
              ))}
            </ul>
            <button className="remove" onClick={() => change(() => emptyCombat)}>Clear combat</button>
          </>
        )}
      </main>

      <aside>
        <div className="group add">
          <AddPanel
            ownMonsters={data.monsters}
            onAdd={(template, count) => change((s) => addCombatants(s, template, count))}
            onSaveMonster={(m) => setData((d) => ({ ...d, monsters: saveMonster(d.monsters, m) }))}
          />
        </div>
        <div className="group party">
          <PartyPanel adventure={adventure} setAdventure={setAdventure} change={change} />
        </div>
        <div className="group more">
          <EncounterPanel adventure={adventure} setAdventure={setAdventure} change={change} />
          <MonsterPanel data={data} setData={setData} />
        </div>
      </aside>

      <nav>
        {TABS.map(([id, label, icon]) => (
          <button key={id} aria-pressed={tab === id} onClick={() => setTab(id)}>
            <Icon name={icon} />
            {label}
          </button>
        ))}
      </nav>
    </div>
  )
}
