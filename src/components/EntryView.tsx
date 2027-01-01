import { crOf, xpOf } from '../domain/challenge'
import { creatureTypeOf, titleCase } from '../domain/identity'
import { findMonster, srdSourceOf, type Monster } from '../domain/monsters'
import { titleOf, type Ref } from '../domain/srd'
import { RichText } from './RichText'
import { StatBlockView } from './StatBlockView'
import { number, signed } from './text'
import { useSrd } from './useSrd'

interface Props {
  entry: Ref
  ownMonsters: Monster[]
}

/** Ein Eintrag zum Nachschlagen: Monster, Zauber, Item, Ausrüstung oder Regel */
export function EntryView({ entry, ownMonsters }: Props) {
  return (
    <article className="article">
      <h2>{titleOf(entry.name)}</h2>
      {entry.kind === 'monster' ? <MonsterEntry name={entry.name} own={ownMonsters} />
        : entry.kind === 'spell' ? <SpellEntry name={entry.name} />
        : entry.kind === 'item' ? <ItemEntry name={entry.name} />
        : entry.kind === 'gear' ? <GearEntry name={entry.name} />
        : <RuleEntry name={entry.name} />}
    </article>
  )
}

/** Steht da, solange der Text fehlt: er lädt noch, ließ sich nicht laden, oder den Eintrag gibt es nicht. */
export function Missing({ data }: { data: unknown }) {
  if (data === undefined) return <p className="hint" role="status">Loading…</p>
  if (data === null) {
    return <p className="bad" role="status">Could not load this text. Check your connection and reload the app.</p>
  }
  return <p className="hint">This entry does not exist anymore.</p>
}

const Facts = ({ facts }: { facts: [label: string, text: string | undefined][] }) => (
  <dl className="facts">
    {facts.map(([label, text]) => text && <div key={label}><dt>{label}</dt><dd>{text}</dd></div>)}
  </dl>
)

function MonsterEntry({ name, own }: { name: string; own: Monster[] }) {
  const blocks = useSrd('statblocks')
  const monster = findMonster(name, own)
  if (!monster) return <Missing data={false} />
  const source = monster.stats ? undefined : srdSourceOf(monster)
  const block = monster.stats ?? (source && blocks?.[source.name])
  const isOwn = own.includes(monster)
  // Auf einer eingefügten Karte stehen die Werte schon, außer der DM hat sie danach geändert
  const changed = !monster.stats || parseInt(monster.stats.ac) !== monster.ac || parseInt(monster.stats.hp) !== monster.hp
  const xp = xpOf(monster)
  const type = creatureTypeOf(monster)
  return (
    <>
      {isOwn && changed && (
        <section className="own">
          <h3>Your values</h3>
          <Facts facts={[
            ['AC', String(monster.ac)], ['HP', String(monster.hp)], ['Initiative', signed(monster.init)],
            ['Type', type && titleCase(type)], ['CR', crOf(monster)], ['XP', xp === undefined ? undefined : number(xp)],
          ]} />
          {source
            ? <p className="hint">The stat block below is the original {source.name}.</p>
            : <p className="hint">{monster.stats ? 'They apply instead of those in the stat block.' : 'There is no stat block for this monster.'}</p>}
        </section>
      )}
      {block ? <StatBlockView block={block} /> : source && <Missing data={blocks} />}
    </>
  )
}

function SpellEntry({ name }: { name: string }) {
  const spells = useSrd('spells')
  const spell = spells?.find((s) => s.name === name)
  if (!spell) return <Missing data={spells} />
  return (
    <>
      <p className="line">
        {spell.level ? `Level ${spell.level} ${spell.school}` : `${spell.school} Cantrip`} ({spell.classes.join(', ')})
      </p>
      <Facts facts={[
        ['Casting Time', spell.time], ['Range', spell.range], ['Components', spell.components], ['Duration', spell.duration],
      ]} />
      <RichText text={spell.text} self={name} />
    </>
  )
}

function ItemEntry({ name }: { name: string }) {
  const items = useSrd('items')
  const item = items?.find((x) => x.name === name)
  if (!item) return <Missing data={items} />
  return (
    <>
      <p className="line">{item.line}</p>
      <RichText text={item.text} self={name} />
    </>
  )
}

function GearEntry({ name }: { name: string }) {
  const gear = useSrd('gear')
  const item = gear?.find((x) => x.name === name)
  if (!item) return <Missing data={gear} />
  return (
    <>
      <p className="line">{item.group}</p>
      <Facts facts={[['Cost', item.cost], ['Weight', item.weight]]} />
      <RichText text={item.text} self={name} />
    </>
  )
}

function RuleEntry({ name }: { name: string }) {
  const rules = useSrd('rules')
  const rule = rules?.find((x) => x.name === name)
  if (!rule) return <Missing data={rules} />
  return (
    <>
      <p className="line">{rule.group}</p>
      <RichText text={rule.text} self={name} />
    </>
  )
}
