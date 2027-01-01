import { useState } from 'react'
import { crOf } from '../domain/challenge'
import { creatureTypeOf, titleCase } from '../domain/identity'
import { filterMonsters, mergeMonsters, SRD_MONSTERS, type MonsterFilter } from '../domain/monsters'
import { CHALLENGE_RATINGS, CREATURE_TYPES } from '../domain/types'
import { Browser } from './Browser'
import { EntryView } from './EntryView'
import type { SharedProps } from './LibraryPanels'
import { SelectField } from './SelectField'
import { Token } from './Token'

interface Props extends SharedProps {
  entry?: string
  onSelect: (name: string) => void
  onBack: () => void
  /** Warnungen der App, stehen unter der Kopfzeile */
  children: React.ReactNode
}

/** Alle Monster mit ihrer vollen Karte, eigene zuerst gefunden */
export function MonstersPage({ data, setData, entry, onSelect, onBack, children }: Props) {
  const [filter, setFilter] = useState<MonsterFilter>({})
  const [mine, setMine] = useState(false)
  const all = mergeMonsters(SRD_MONSTERS, data.monsters).sort((a, b) => a.name.localeCompare(b.name, 'en'))
  const own = data.monsters.find((m) => m.name === entry)

  const remove = () => {
    if (!own || !confirm(`Delete ${own.name} from your monsters?`)) return
    setData((d) => ({ ...d, monsters: d.monsters.filter((m) => m.name !== own.name) }))
    onBack()
  }

  return (
    <div className="home">
      <div className="notices">{children}</div>
      <main className="page library">
        <h1>Monsters</h1>
        <Browser
          title="Monsters"
          items={filterMonsters(mine ? data.monsters : all, filter)}
          symbol={(m) => <Token c={{ ...m, kind: 'monster' }} />}
          info={(m) => {
            const type = creatureTypeOf(m)
            return [
              data.monsters.includes(m) && 'Own', type && titleCase(type), crOf(m) && `CR ${crOf(m)}`,
              `AC ${m.ac}`, `HP ${m.hp}`,
            ].filter(Boolean).join(' · ')
          }}
          filters={
            <>
              <div className="row">
                <button aria-pressed={!mine} onClick={() => setMine(false)}>All</button>
                <button aria-pressed={mine} onClick={() => setMine(true)}>My monsters ({data.monsters.length})</button>
              </div>
              <div className="row filters">
                <SelectField
                  label="Type" value={filter.type ?? ''} onChange={(type) => setFilter({ ...filter, type })}
                  options={CREATURE_TYPES} none="All"
                />
                <SelectField
                  label="CR from" value={filter.from ?? ''} onChange={(from) => setFilter({ ...filter, from })}
                  options={CHALLENGE_RATINGS} none="Any"
                />
                <SelectField
                  label="CR to" value={filter.to ?? ''} onChange={(to) => setFilter({ ...filter, to })}
                  options={CHALLENGE_RATINGS} none="Any"
                />
              </div>
            </>
          }
          empty={
            <p className="hint">
              {mine && !data.monsters.length
                ? 'You have no monsters of your own yet. In an encounter, fill in "Add combatant" and press "Save monster".'
                : 'Nothing found.'}
            </p>
          }
          entry={entry}
          onSelect={onSelect}
          onBack={onBack}
        >
          {entry && <EntryView entry={{ kind: 'monster', name: entry }} ownMonsters={data.monsters} />}
          {own && <button className="remove" onClick={remove}>Delete from my monsters</button>}
        </Browser>
      </main>
    </div>
  )
}
