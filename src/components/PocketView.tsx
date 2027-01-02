import { useContext, useState } from 'react'
import { allMembers, usualRecipients } from '../domain/adventures'
import {
  addCoins, addItem, clampAmount, coinsText, countOf, giveItem, MAX_ATTUNED, attunedCount, pay, pocketOf, removeItem, sellItem,
  lootOf, shareCoins, splitCoins, updatePocket, worthOf, type Owner,
} from '../domain/loot'
import type { Adventure, Loot, LootItem, Pocket } from '../domain/types'
import { CoinFields, readCoins, type CoinTexts } from './CoinFields'
import { ItemForm } from './ItemForm'
import { Lookup } from './Lookup'
import { NumberField } from './NumberField'
import { RecipientChips } from './RecipientChips'
import { number } from './text'
import { useReveal } from './useReveal'
import { useSrd } from './useSrd'

export type ChangeLoot = (fn: (loot: Loot) => Loot) => void

interface Props {
  adventure: Adventure
  /** null = gemeinsamer Vorrat */
  owner: Owner
  /** ID des Gegenstands, der aufgeklappt sein soll */
  focus?: string
  change: ChangeLoot
}

/** Münzen und Gegenstände eines Charakters oder des Vorrats, mit allem, was man damit tun kann */
export function PocketView({ adventure, owner, focus, change }: Props) {
  const pocket = pocketOf(lootOf(adventure), owner)
  const { coins, items } = pocket
  /** offenes Formular oder ID des aufgeklappten Gegenstands */
  const [open, setOpen] = useState<string | null>(items.find((x) => x.id === focus)?.id ?? null)
  const toggle = (id: string) => setOpen(open === id ? null : id)
  const update = (fn: (p: Pocket) => Pocket) => change((loot) => updatePocket(loot, owner, fn))

  return (
    <div className="pocket">
      <p className="purse">{coinsText(coins) || <small>No coins</small>}</p>
      {items.length > 0 && (
        <ul className="items">
          {items.map((item) => (
            <ItemRow
              key={item.id} adventure={adventure} owner={owner} item={item} open={open === item.id} focused={item.id === focus}
              onToggle={() => toggle(item.id)} change={change}
            />
          ))}
        </ul>
      )}
      <div className="row">
        <button aria-expanded={open === 'coins'} onClick={() => toggle('coins')}>Coins</button>
        {owner === null && (
          <button disabled={!worthOf(coins) || !allMembers(adventure).length} aria-expanded={open === 'split'} onClick={() => toggle('split')}>
            Split coins
          </button>
        )}
        <button aria-expanded={open === 'item'} onClick={() => toggle('item')}>+ Item</button>
      </div>
      {open === 'coins' && <CoinForm coins={coins} update={update} />}
      {open === 'split' && worthOf(coins) > 0 && (
        <SplitForm
          adventure={adventure}
          onSplit={(ids) => {
            change((loot) => shareCoins(loot, ids))
            setOpen(null)
          }}
        />
      )}
      {open === 'item' && (
        <ItemForm onSave={(item) => update((p) => ({ ...p, items: addItem(p.items, item) }))} onCancel={() => setOpen(null)} />
      )}
    </div>
  )
}

function CoinForm({ coins, update }: { coins: Pocket['coins']; update: (fn: (p: Pocket) => Pocket) => void }) {
  const [texts, setTexts] = useState<CoinTexts>({})
  const amount = readCoins(texts)
  const ready = worthOf(amount) > 0
  const left = ready ? pay(coins, amount) : null

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!ready) return
    update((p) => ({ ...p, coins: addCoins(p.coins, amount) }))
    setTexts({})
  }
  const spend = () => {
    update((p) => ({ ...p, coins: pay(p.coins, amount) ?? p.coins }))
    setTexts({})
  }

  return (
    <form className="form" onSubmit={submit}>
      <CoinFields value={texts} onChange={setTexts} />
      <div className="row">
        <button type="submit" className="primary" disabled={!ready}>Add</button>
        <button type="button" disabled={!left} onClick={spend}>Spend</button>
      </div>
      {ready && !left && worthOf(coins) > 0 && <small>Not enough coins to spend this much.</small>}
    </form>
  )
}

function SplitForm({ adventure, onSplit }: { adventure: Adventure; onSplit: (ids: string[]) => void }) {
  const [ids, setIds] = useState(() => usualRecipients(adventure))
  const { each, rest } = splitCoins(lootOf(adventure).stash.coins, ids.length)
  return (
    <div className="form">
      <RecipientChips adventure={adventure} label="Split the coins between" value={ids} onChange={setIds} />
      <small role="status">
        {!ids.length ? 'Pick who gets a share.'
          : worthOf(each) ? `${coinsText(each)} each${worthOf(rest) ? `, ${coinsText(rest)} left` : ''}`
          : 'Not enough coins for everyone to get one.'}
      </small>
      <button className="primary" disabled={!worthOf(each)} onClick={() => onSplit(ids)}>Split coins</button>
    </div>
  )
}

/** "3 × 50 GP" wird zu "50 GP each" */
const worthText = ({ worth, count }: LootItem) =>
  worth === undefined ? undefined : `${number(worth / 100)} GP${count ? ' each' : ''}`

interface RowProps {
  adventure: Adventure
  owner: Owner
  item: LootItem
  open: boolean
  focused: boolean
  onToggle: () => void
  change: ChangeLoot
}

function ItemRow({ adventure, owner, item, open, focused, onToggle, change }: RowProps) {
  const row = useReveal<HTMLLIElement>(focused)
  const details = [worthText(item), item.note].filter(Boolean).join(' · ')
  return (
    <li ref={row}>
      <button className="item" aria-expanded={open} onClick={onToggle}>
        <span className="entry">
          <strong>{item.count && `${number(item.count)} × `}{item.name}</strong>
          {(details || item.attuned) && <small>{item.attuned && <b className="level">Attuned{details && ' · '}</b>}{details}</small>}
        </span>
        <span className="more" aria-hidden="true">⋯</span>
      </button>
      {open && <ItemActions adventure={adventure} owner={owner} item={item} change={change} />}
    </li>
  )
}

function ItemActions({ adventure, owner, item, change }: Omit<RowProps, 'open' | 'focused' | 'onToggle'>) {
  const openLookup = useContext(Lookup)
  const magic = useSrd('items')
  const [form, setForm] = useState<'give' | 'sell' | 'edit' | null>(null)
  const total = countOf(item)
  const [many, setMany] = useState('1')
  const n = Math.max(1, Math.min(total, clampAmount(Number(many))))
  /** null = nicht angefasst, dann gilt der Wert */
  const [price, setPrice] = useState<string | null>(null)
  const shownPrice = price ?? (item.worth === undefined ? '' : String((item.worth * n) / 100))

  const { entry } = item
  const setItem = (next: LootItem) =>
    change((loot) => updatePocket(loot, owner, (p) => ({ ...p, items: p.items.map((x) => (x.id === item.id ? next : x)) })))
  const remove = (count: number) =>
    change((loot) => updatePocket(loot, owner, (p) => ({ ...p, items: removeItem(p.items, item.id, count) })))
  // Nur was Attunement braucht; bei Eigenem weiß das der DM
  const attunable = owner !== null && entry?.kind !== 'gear' &&
    (!entry || !!item.attuned || !!magic?.find((x) => x.name === entry.name)?.attunement)
  const attuned = attunedCount(pocketOf(lootOf(adventure), owner).items)
  const attune = () => {
    const { attuned: was, ...rest } = item
    setItem(was ? rest : { ...rest, attuned: true })
  }

  if (form === 'edit') {
    return <ItemForm start={item} onSave={(next) => { setItem(next); setForm(null) }} onCancel={() => setForm(null)} />
  }
  const howMany = total > 1 && <NumberField label={`How many (of ${number(total)})`} value={many} onChange={setMany} />
  return (
    <div className="item-actions">
      <div className="actions">
        {entry && <button onClick={() => openLookup(entry)}>Read</button>}
        <button aria-pressed={form === 'give'} onClick={() => setForm(form === 'give' ? null : 'give')}>Give to</button>
        {attunable && (
          <button aria-pressed={!!item.attuned} title={`${attuned} of ${MAX_ATTUNED} attuned`} onClick={attune}>
            {item.attuned ? 'Attuned' : 'Attune'}
          </button>
        )}
        {total > 1 && <button onClick={() => remove(1)}>Use one</button>}
        <button aria-pressed={form === 'sell'} onClick={() => setForm(form === 'sell' ? null : 'sell')}>Sell</button>
        <button onClick={() => setForm('edit')}>Edit</button>
        <button className="remove" onClick={() => remove(total)}>{total > 1 ? 'Remove all' : 'Remove'}</button>
      </div>
      {form === 'give' && (
        <>
          {howMany}
          <div className="chips" role="group" aria-label={`Give ${item.name} to`}>
            {owner !== null && <button className="chip" onClick={() => change((loot) => giveItem(loot, owner, null, item.id, n))}>Shared loot</button>}
            {allMembers(adventure).filter((m) => m.id !== owner).map((m) => (
              <button key={m.id} className="chip" onClick={() => change((loot) => giveItem(loot, owner, m.id, item.id, n))}>{m.name}</button>
            ))}
            {owner === null && !allMembers(adventure).length && <small>Add characters in the party first.</small>}
          </div>
        </>
      )}
      {form === 'sell' && (
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault()
            change((loot) => sellItem(loot, owner, item.id, n, Math.round(Number(shownPrice) * 100)))
          }}
        >
          <div className="row">
            {howMany}
            <NumberField label="Price in total (GP)" value={shownPrice} onChange={setPrice} placeholder="0" decimal />
          </div>
          <button type="submit" className="primary" disabled={!(Number(shownPrice) > 0)}>Sell</button>
        </form>
      )}
    </div>
  )
}
