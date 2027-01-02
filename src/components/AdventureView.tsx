import { useState } from 'react'
import { lootOf } from '../domain/loot'
import type { Monster } from '../domain/monsters'
import { AREAS, type Area } from '../domain/places'
import type { Adventure, Encounter, Loot } from '../domain/types'
import { AdventureHub } from './AdventureHub'
import { AREA_INFO, PHONE_TABS } from './areas'
import { AwardToast } from './AwardToast'
import { CombatsArea } from './CombatsArea'
import { Icon } from './Icon'
import { PartyPanel } from './LibraryPanels'
import { LootArea } from './LootArea'
import { DiceButton, SearchButton } from './MainBar'
import { NotesArea } from './NotesArea'
import { NpcsArea } from './NpcsArea'
import { QuestsArea } from './QuestsArea'
import { useWide } from './useWide'

interface Props {
  adventure: Adventure
  ownMonsters: Monster[]
  /** fehlt = Übersicht */
  area?: Area
  /** ID dessen, was im Bereich offen sein soll, z. B. nach der Suche */
  focus?: string
  /** ändert sich bei jedem Sprung, dann geht der Bereich neu auf */
  jumps: number
  setAdventure: (fn: (a: Adventure) => Adventure) => void
  /** gerade beendet, seine XP werden angeboten */
  ended?: Encounter
  onEnded: () => void
  onArea: (area?: Area, focus?: string) => void
  onOpen: (encounterId: string) => void
  onSearch: () => void
  onDice: () => void
  onClose: () => void
  /** Warnungen der App, stehen unter der Kopfzeile */
  children: React.ReactNode
}

/** Ein Adventure: Übersicht oder einer seiner Bereiche, dazu die Leiste zum Wechseln */
export function AdventureView({
  adventure, ownMonsters, area, focus, jumps, setAdventure, ended, onEnded, onArea, onOpen, onSearch, onDice, onClose, children,
}: Props) {
  const wide = useWide()
  const areas = [undefined, ...AREAS].map((id) => ({
    id, ...(id ? AREA_INFO[id] : { title: 'Overview', icon: 'book' as const }),
  }))
  const shared = { adventure, focus, setAdventure }
  const isOpen = (id?: Area) => (wide || PHONE_TABS.includes(area) ? id === area : !id)

  /** Loot vor und nach der letzten Änderung. Hat ihn seitdem etwas anderes geändert, lässt sie sich nicht mehr zurücknehmen. */
  const [last, setLast] = useState<{ before?: Loot; after: Loot } | null>(null)
  const changeLoot = (fn: (loot: Loot) => Loot) => {
    const before = adventure.loot
    const after = fn(lootOf(adventure))
    if (after === lootOf(adventure)) return
    setAdventure((a) => ({ ...a, loot: a.loot === before ? after : fn(lootOf(a)) }))
    setLast({ before, after })
  }
  const undoLoot = last && last.after === adventure.loot
    ? () => {
      setAdventure((a) => ({ ...a, loot: last.before }))
      setLast(null)
    }
    : undefined

  return (
    <div className="app overview" data-tab="main">
      <header className="head">
        <div className="where">
          <button onClick={onClose}><span aria-hidden="true">‹</span> {area ? 'Overview' : 'Adventures'}</button>
          <h1 title={adventure.name}>{area && !wide ? AREA_INFO[area].title : adventure.name}</h1>
          {!wide && <div className="finds"><DiceButton onClick={onDice} /><SearchButton onClick={onSearch} /></div>}
        </div>
        {wide && (
          <nav className="areas" aria-label={adventure.name}>
            {areas.map(({ id, title }) => (
              <button key={title} aria-current={isOpen(id) ? 'page' : undefined} onClick={() => onArea(id)}>{title}</button>
            ))}
          </nav>
        )}
      </header>

      <div className="notices">{children}</div>
      {ended && (
        <AwardToast
          key={ended.id} adventure={adventure} encounter={ended} setAdventure={setAdventure}
          onArea={onArea} onClose={onEnded}
        />
      )}

      <main key={`${area}/${jumps}`}>
        {area === 'combats' ? <CombatsArea {...shared} onOpen={onOpen} />
          : area === 'party' ? <PartyPanel adventure={adventure} setAdventure={setAdventure} member={focus} />
          : area === 'loot' ? <LootArea adventure={adventure} focus={focus} change={changeLoot} onUndo={undoLoot} />
          : area === 'quests' ? <QuestsArea {...shared} changeLoot={changeLoot} onLoot={() => onArea('loot')} />
          : area === 'npcs' ? <NpcsArea {...shared} ownMonsters={ownMonsters} />
          : area === 'notes' ? <NotesArea {...shared} />
          : <AdventureHub adventure={adventure} onArea={onArea} onOpen={onOpen} />}
      </main>

      {!wide && (
        <nav className="tabs" aria-label={adventure.name}>
          {areas.filter(({ id }) => PHONE_TABS.includes(id)).map(({ id, title, icon }) => (
            <button key={title} aria-current={isOpen(id) ? 'page' : undefined} onClick={() => onArea(id)}>
              <Icon name={icon} />
              {title}
            </button>
          ))}
        </nav>
      )}
    </div>
  )
}
