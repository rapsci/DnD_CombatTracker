import { useEffect, useId, useRef, useState } from 'react'
import { findAnything, type Hit } from '../domain/find'
import type { AppData } from '../domain/types'
import { Icon, type IconName } from './Icon'
import { Token } from './Token'

interface Props {
  data: AppData
  onPick: (hit: Hit) => void
  onClose: () => void
}

const KINDS = {
  adventure: 'Adventure', encounter: 'Encounter', character: 'Character', monster: 'My monster', loot: 'Loot', quest: 'Quest',
  npc: 'NPC', note: 'Note',
}
const OWN_ICONS = { adventure: 'book', encounter: 'fighter', loot: 'loot', quest: 'quest', npc: 'npcs', note: 'notes' } as const
const ENTRIES = { monster: 'Monster', spell: 'Spell', item: 'Magic item', gear: 'Equipment', rule: 'Rule' }
const ICONS: Record<keyof typeof ENTRIES, IconName> = { monster: 'monster', spell: 'spell', item: 'item', gear: 'gear', rule: 'rules' }

const describe = (hit: Hit) =>
  hit.kind === 'entry' ? `${ENTRIES[hit.entry.kind]} · ${hit.info}`
  : 'adventure' in hit ? [KINDS[hit.kind], 'info' in hit && hit.info, hit.adventure].filter(Boolean).join(' · ')
  : KINDS[hit.kind]

const symbol = (hit: Hit) =>
  hit.kind === 'character' ? <Token c={hit.member} />
  : hit.kind === 'monster' ? <Token c={{ ...hit.monster, kind: 'monster' }} />
  : hit.kind === 'entry' && hit.entry.kind === 'monster' ? <Token c={{ name: hit.entry.name, kind: 'monster' }} />
  : (
    <span className="symbol">
      <Icon name={hit.kind === 'entry' ? ICONS[hit.entry.kind] : OWN_ICONS[hit.kind]} />
    </span>
  )

/** Findet alles, was der DM angelegt hat, und alles aus dem SRD. Am Handy füllt sie den Schirm. */
export function SearchDialog({ data, onPick, onClose }: Props) {
  const id = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [cursor, setCursor] = useState(0)
  const hits = findAnything(data, query)

  useEffect(() => {
    dialog.current?.showModal()
    input.current?.focus()
  }, [])

  const pick = (hit: Hit) => {
    dialog.current?.close()
    onPick(hit)
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!hits.length) return
    if (e.key === 'ArrowDown') setCursor((cursor + 1) % hits.length)
    else if (e.key === 'ArrowUp') setCursor((cursor - 1 + hits.length) % hits.length)
    else if (e.key === 'Enter') pick(hits[cursor] ?? hits[0])
    else return
    e.preventDefault()
  }

  return (
    <dialog
      ref={dialog}
      className="search"
      aria-label="Search"
      onClose={onClose}
      // Der Inhalt füllt den Dialog, ein Klick auf ihn selbst trifft also nur die Fläche daneben
      onClick={(e) => e.target === dialog.current && dialog.current.close()}
    >
      <div>
        <div className="row">
          <input
            ref={input}
            value={query}
            placeholder="Search…"
            aria-label="Search"
            autoComplete="off"
            enterKeyHint="go"
            role="combobox"
            aria-expanded={hits.length > 0}
            aria-controls={id}
            aria-activedescendant={hits.length ? `${id}-${cursor}` : undefined}
            onChange={(e) => {
              setQuery(e.target.value)
              setCursor(0)
            }}
            onKeyDown={onKeyDown}
          />
          <button onClick={() => dialog.current?.close()}>Close</button>
        </div>
        {hits.length > 0 ? (
          <ul className="dropdown" id={id} role="listbox">
            {hits.map((hit, i) => (
              <li
                key={hit.key}
                id={`${id}-${i}`}
                role="option"
                aria-selected={i === cursor}
                ref={i === cursor ? (li) => li?.scrollIntoView({ block: 'nearest' }) : undefined}
                onClick={() => pick(hit)}
              >
                {symbol(hit)}
                <span className="entry">
                  <strong>{hit.name}</strong>
                  <small>{describe(hit)}</small>
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="hint" role="status">
            {query.trim()
              ? 'Nothing found.'
              : 'Finds everything in your adventures, and all monsters, rules, spells and items.'}
          </p>
        )}
      </div>
    </dialog>
  )
}
