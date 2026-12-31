import { useEffect, useState } from 'react'
import { AddPanel } from './components/AddPanel'
import { CombatantCard } from './components/CombatantCard'
import { Icon } from './components/Icon'
import { BackupPanel, EncounterPanel, MonsterPanel, PartyPanel } from './components/LibraryPanels'
import { addCombatants, emptyCombat, nextTurn, previousTurn, takesTurns } from './domain/combat'
import { applyCombat, undo } from './domain/history'
import { saveMonster } from './domain/monsters'
import type { Combat } from './domain/types'
import { load, save } from './storage/storage'

const TABS = [
  ['combat', 'Combat', 'fighter'],
  ['add', 'Add', 'monster'],
  ['party', 'Party', 'hero'],
  ['more', 'More', 'book'],
] as const

export function App() {
  const [initial] = useState(() => load(localStorage))
  const [data, setData] = useState(initial.data)
  const [saved, setSaved] = useState(true)
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('combat')

  useEffect(() => setSaved(save(localStorage, data)), [data])

  const change = (fn: (c: Combat) => Combat) => setData((d) => applyCombat(d, fn))
  const { combat, history } = data
  const canStart = combat.combatants.some(takesTurns)

  return (
    <div className="app" data-tab={tab}>
      <header>
        <div className="round">
          {combat.round ? <>Round <strong>{combat.round}</strong></> : 'Not started'}
        </div>
        <button disabled={!history.length} onClick={() => setData(undo)}>Undo</button>
        <button disabled={!combat.round} onClick={() => change(previousTurn)}>Previous</button>
        <button className="primary" disabled={!canStart} onClick={() => change(nextTurn)}>
          {combat.round ? 'Next turn' : 'Start'}
        </button>
      </header>

      {initial.warning && <p className="warning" role="alert">{initial.warning}</p>}
      {!saved && <p className="warning" role="alert">Could not save. Export a backup before closing this page.</p>}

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
          <PartyPanel data={data} setData={setData} change={change} />
        </div>
        <div className="group more">
          <EncounterPanel data={data} setData={setData} change={change} />
          <MonsterPanel data={data} setData={setData} />
          <BackupPanel data={data} setData={setData} />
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
