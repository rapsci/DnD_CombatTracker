import { useState } from 'react'
import { allMembers, isDead } from '../domain/adventures'
import { attunedCount, coinsText, lootOf, MAX_ATTUNED, pocketOf } from '../domain/loot'
import type { Adventure, PartyMember } from '../domain/types'
import { PocketView, type ChangeLoot } from './PocketView'
import { count } from './text'
import { Token } from './Token'
import { TreasureList } from './TreasureList'
import { useWide } from './useWide'

interface Props {
  adventure: Adventure
  /** ID des Gegenstands oder Schatzes, der offen sein soll */
  focus?: string
  change: ChangeLoot
  /** fehlt, wenn es nichts zurückzunehmen gibt */
  onUndo?: () => void
}

/** Was die Gruppe hat und was sie noch finden kann */
export function LootArea({ adventure, focus, change, onUndo }: Props) {
  const members = allMembers(adventure)
  return (
    <>
      <section>
        <div className="title">
          <h2>To hand out</h2>
          <button disabled={!onUndo} title="Takes back the last change to the loot" onClick={onUndo}>Undo</button>
        </div>
        <div className="panel">
          <PocketView adventure={adventure} owner={null} focus={focus} change={change} />
        </div>
      </section>
      <section>
        <h2>Characters</h2>
        {members.length > 0 ? (
          <div className="pockets">
            {members.map((m) => <MemberPocket key={m.id} adventure={adventure} member={m} focus={focus} change={change} />)}
          </div>
        ) : <p className="hint">Add characters in the party to hand out loot.</p>}
      </section>
      <section>
        <h2>Prepared treasures</h2>
        <TreasureList adventure={adventure} change={change} focus={focus} findable />
      </section>
    </>
  )
}

function MemberPocket({ adventure, member, focus, change }: Omit<Props, 'onUndo'> & { member: PartyMember }) {
  const wide = useWide()
  const { coins, items } = pocketOf(lootOf(adventure), member.id)
  // Am Handy erst einmal zu, sonst scrollt man durch das Gepäck der ganzen Gruppe
  const [open, setOpen] = useState(wide || items.some((x) => x.id === focus))
  const attuned = attunedCount(items)
  return (
    <div className="panel">
      <button className="pocket-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Token c={member} down={member.hp === 0} dead={isDead(member)} />
        <span className="entry">
          <strong>{member.name}</strong>
          <small>
            {open ? (items.length ? count(items.length, 'item') : 'No items') : [coinsText(coins), items.length > 0 && count(items.length, 'item')].filter(Boolean).join(' · ') || 'Nothing yet'}
            {attuned > 0 && <> · <span className={attuned > MAX_ATTUNED ? 'bad' : undefined}>{attuned} of {MAX_ATTUNED} attuned</span></>}
          </small>
        </span>
      </button>
      {open && <PocketView adventure={adventure} owner={member.id} focus={focus} change={change} />}
    </div>
  )
}
