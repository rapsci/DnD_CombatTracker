import { useContext, useState } from 'react'
import { updateAdventure } from '../domain/adventures'
import { deleteTreasure, findTreasures, lootOf, pocketText, saveTreasure } from '../domain/loot'
import { questsOf } from '../domain/quests'
import type { Adventure, Treasure } from '../domain/types'
import type { ChangeLoot } from './PocketView'
import { Remove } from './Remove'
import { TreasureDialog } from './TreasureDialog'
import { useReveal } from './useReveal'

interface Props {
  adventure: Adventure
  change: ChangeLoot
  /** nur die eines Encounters oder einer Quest, neue gehören dann dazu */
  only?: Pick<Treasure, 'encounter' | 'quest'>
  focus?: string
  /** "Found" anbieten; im Kampf und an der Quest gibt es den Schatz erst am Ende */
  findable?: boolean
}

/** Vorbereitete Schätze, darunter die schon gefundenen */
export function TreasureList({ adventure, change, only, focus, findable }: Props) {
  const remove = useContext(Remove)
  /** offener Dialog: neuer Schatz oder der, der bearbeitet wird */
  const [form, setForm] = useState<'new' | Treasure | null>(null)
  const all = lootOf(adventure).treasures
    .filter((t) => !only || (only.quest ? t.quest === only.quest : t.encounter === only.encounter))
  const hidden = all.filter((t) => !t.found).reverse()
  const found = all.filter((t) => t.found).reverse()
  const card = (t: Treasure) => (
    <TreasureCard
      key={t.id} adventure={adventure} treasure={t} linked={!only} focused={t.id === focus}
      onFound={findable ? () => change((loot) => findTreasures(loot, [t.id])) : undefined}
      onEdit={() => setForm(t)}
      onDelete={() =>
        remove(t.name, (d) => updateAdventure(d, adventure.id, (a) => ({ ...a, loot: deleteTreasure(lootOf(a), t.id) })))}
    />
  )
  return (
    <>
      {hidden.length > 0 && <ul className="adventures treasures">{hidden.map(card)}</ul>}
      <button className="start" onClick={() => setForm('new')}>+ Prepare treasure</button>
      {found.length > 0 && (
        <details className="found" open={found.some((t) => t.id === focus) || undefined}>
          <summary>Already found ({found.length})</summary>
          <ul className="adventures treasures">{found.map(card)}</ul>
        </details>
      )}
      {form && (
        <TreasureDialog
          adventure={adventure} start={form === 'new' ? undefined : form} only={only}
          onSave={(t) => change((loot) => saveTreasure(loot, t))} onClose={() => setForm(null)}
        />
      )}
    </>
  )
}

interface CardProps {
  adventure: Adventure
  treasure: Treasure
  /** sagt dazu, wohin er gehört */
  linked: boolean
  focused: boolean
  onFound?: () => void
  onEdit: () => void
  onDelete: () => void
}

function TreasureCard({ adventure, treasure, linked, focused, onFound, onEdit, onDelete }: CardProps) {
  const { name, note, found } = treasure
  const card = useReveal<HTMLLIElement>(focused)
  const encounter = linked && adventure.encounters.find((e) => e.id === treasure.encounter)
  const quest = linked && questsOf(adventure).find((q) => q.id === treasure.quest)
  return (
    <li ref={card} className="panel treasure">
      <div className="entry">
        <strong>{name}</strong>
        {encounter && <small>After {encounter.name}</small>}
        {quest && <small>Reward for {quest.name}</small>}
      </div>
      <p>{pocketText(treasure) || <small>Empty</small>}</p>
      {note && <small className="text">{note}</small>}
      <div className="actions">
        {!found && onFound && <button className="primary" onClick={onFound}>Found</button>}
        {!found && <button onClick={onEdit}>Edit</button>}
        <button className="remove" onClick={onDelete}>Delete</button>
      </div>
    </li>
  )
}
