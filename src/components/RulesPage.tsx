import { useState } from 'react'
import type { Monster } from '../domain/monsters'
import { isHazard, RULE_SECTIONS, type RuleSection } from '../domain/places'
import { titleOf, type Ref } from '../domain/srd'
import { CLASS_NAMES } from '../domain/types'
import { Browser } from './Browser'
import { DmScreen } from './DmScreen'
import { EntryView, Missing } from './EntryView'
import { Icon, type IconName } from './Icon'
import { SelectField } from './SelectField'
import { useSrd } from './useSrd'

const TITLES: Record<RuleSection, string> = {
  screen: 'DM screen', rules: 'Rules', spells: 'Spells', items: 'Magic items', gear: 'Equipment', hazards: 'Hazards',
}

interface ListProps {
  ownMonsters: Monster[]
  entry?: string
  onSelect: (name: string) => void
  onBack: () => void
}

interface Props extends ListProps {
  section?: RuleSection
  onSection: (section: RuleSection) => void
  /** Warnungen der App, stehen unter der Kopfzeile */
  children: React.ReactNode
}

/** Alles zum Nachschlagen außer den Monstern */
export function RulesPage({ section = 'screen', onSection, children, ...list }: Props) {
  return (
    <div className="home">
      <div className="notices">{children}</div>
      <main className="page library">
        <h1>Rules</h1>
        <nav className="subnav" aria-label="Rules">
          {RULE_SECTIONS.map((s) => (
            <button key={s} aria-pressed={s === section} onClick={() => onSection(s)}>{TITLES[s]}</button>
          ))}
        </nav>
        {section === 'screen' ? <DmScreen />
          : section === 'spells' ? <Spells {...list} />
          : section === 'items' ? <Items {...list} />
          : section === 'gear' ? <Equipment {...list} />
          // key: sonst behielten beide Listen dieselbe Suche
          : <Rules key={section} hazards={section === 'hazards'} {...list} />}
      </main>
    </div>
  )
}

interface Field<T> {
  label: string
  options: readonly string[]
  matches: (item: T, value: string) => boolean
}

interface LibraryProps<T> extends ListProps {
  title: string
  kind: Ref['kind']
  icon: IconName
  items: readonly T[] | null | undefined
  info: (item: T) => string
  group?: (item: T) => string
  fields: Field<T>[]
}

function Library<T extends { name: string }>({
  title, kind, icon, items, info, group, fields, ownMonsters, ...list
}: LibraryProps<T>) {
  /** gewählte Werte nach Feldname */
  const [chosen, setChosen] = useState<Record<string, string>>({})
  if (!items) return <Missing data={items} />
  const shown = items.filter((item) => fields.every(({ label, matches }) => !chosen[label] || matches(item, chosen[label])))
  return (
    <Browser
      title={title}
      items={shown}
      nameOf={(item) => titleOf(item.name)}
      symbol={() => <span className="symbol"><Icon name={icon} /></span>}
      info={info}
      group={group}
      filters={
        <div className="row filters">
          {fields.map(({ label, options }) => (
            <SelectField
              key={label} label={label} value={chosen[label] ?? ''} options={options} none="All"
              onChange={(value) => setChosen({ ...chosen, [label]: value })}
            />
          ))}
        </div>
      }
      {...list}
    >
      {list.entry && <EntryView entry={{ kind, name: list.entry }} ownMonsters={ownMonsters} />}
    </Browser>
  )
}

const levelName = (level: number) => (level ? `Level ${level}` : 'Cantrip')

function Spells(props: ListProps) {
  return (
    <Library
      {...props} title="Spells" kind="spell" icon="spell" items={useSrd('spells')}
      info={(s) => `${levelName(s.level)} · ${s.school} · ${s.classes.join(', ')}`}
      fields={[
        { label: 'Level', options: Array.from({ length: 10 }, (_, i) => levelName(i)), matches: (s, v) => levelName(s.level) === v },
        { label: 'Class', options: CLASS_NAMES.filter((c) => CASTERS.includes(c)), matches: (s, v) => s.classes.some((c) => c.toLowerCase() === v) },
      ]}
    />
  )
}
const CASTERS = ['bard', 'cleric', 'druid', 'paladin', 'ranger', 'sorcerer', 'warlock', 'wizard']

const ITEM_KINDS = ['Armor', 'Potion', 'Ring', 'Rod', 'Scroll', 'Staff', 'Wand', 'Weapon', 'Wondrous Item']
const RARITIES = ['Common', 'Uncommon', 'Rare', 'Very Rare', 'Legendary', 'Artifact', 'Varies']

function Items(props: ListProps) {
  return (
    <Library
      {...props} title="Magic items" kind="item" icon="item" items={useSrd('items')}
      info={(x) => `${x.kind} · ${x.rarity.join(' / ')}${x.attunement ? ' · Attunement' : ''}`}
      fields={[
        { label: 'Kind', options: ITEM_KINDS, matches: (x, v) => x.kind === v },
        { label: 'Rarity', options: RARITIES, matches: (x, v) => x.rarity.includes(v) },
      ]}
    />
  )
}

const groupsOf = (items: readonly { group: string }[] | null | undefined) => [...new Set(items?.map((x) => x.group))]

function Equipment(props: ListProps) {
  const gear = useSrd('gear')
  return (
    <Library
      {...props} title="Equipment" kind="gear" icon="gear" items={gear}
      info={(x) => [x.cost, x.weight].filter((text) => text && text !== '—').join(' · ')}
      group={(x) => x.group}
      fields={[{ label: 'Kind', options: groupsOf(gear), matches: (x, v) => x.group === v }]}
    />
  )
}

function Rules({ hazards, ...props }: ListProps & { hazards: boolean }) {
  const rules = useSrd('rules')
  const shown = rules?.filter((r) => isHazard(r.group) === hazards) ?? rules
  return (
    <Library
      {...props} title={hazards ? 'Hazards' : 'Rules'} kind="rule" icon="rules" items={shown}
      info={(r) => r.group}
      group={(r) => r.group}
      fields={[{ label: 'Topic', options: groupsOf(shown), matches: (r, v) => r.group === v }]}
    />
  )
}
