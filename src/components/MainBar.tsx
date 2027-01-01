import { useEffect, useRef, useState } from 'react'
import { statusOf } from '../domain/encounters'
import type { Page, Place } from '../domain/places'
import type { Adventure } from '../domain/types'
import { Icon, type IconName } from './Icon'
import { useWide } from './useWide'

interface Section {
  name: string
  icon: IconName
  page?: Page
  /** Name des Reiters am Handy, wenn er mehr enthält als am PC */
  tab?: string
}

/** Bereiche der App. Ein neuer braucht hier einen Eintrag und in App eine Seite. */
const SECTIONS: Section[] = [
  { name: 'Adventures', icon: 'book' },
  { name: 'Monsters', icon: 'monster', page: 'monsters' },
  { name: 'Rules', icon: 'rules', page: 'rules' },
  { name: 'Backup', icon: 'backup', page: 'backup', tab: 'More' },
]

/** Geplant, am PC in der Leiste und am Handy unter "More" */
export const PLANNED = ['Notes', 'NPCs', 'Loot']

interface Props {
  place: Place
  adventures: Adventure[]
  /** Am Backup gibt es etwas zu tun */
  attention: boolean
  onGo: (place: Place) => void
  onSearch: () => void
}

/** Am PC die ganze Navigation oben, am Handy oben nur Name und Suche und die Bereiche als Reiter am unteren Rand. */
export function MainBar({ place, adventures, attention, onGo, onSearch }: Props) {
  const wide = useWide()
  const button = ({ name, icon, page, tab }: Section) => (
    <button
      key={name}
      aria-current={place?.page === page ? 'page' : undefined}
      onClick={() => onGo(page ? { page } : null)}
    >
      {!wide && <Icon name={icon} />}
      {wide ? name : (tab ?? name)}
      {page === 'backup' && attention && <span className="dot"><span className="sr-only">needs attention</span></span>}
    </button>
  )
  return (
    <>
      <header className="mainbar">
        <div>
          <button className="brand" aria-label="DnD Combat Tracker, main menu" onClick={() => onGo(null)}>
            <Icon name="dragon" />
            <span>DnD Combat Tracker</span>
          </button>
          {wide && (
            <nav className="sections" aria-label="Main">
              {SECTIONS.map((s) => (
                <div key={s.name} className="section">
                  {button(s)}
                  {!s.page && adventures.length > 0 && <AdventureMenu place={place} adventures={adventures} onGo={onGo} />}
                </div>
              ))}
              {PLANNED.map((name) => <span key={name} className="planned">{name} <small>soon</small></span>)}
            </nav>
          )}
          <SearchButton onClick={onSearch} />
        </div>
      </header>
      {!wide && (
        <nav className="tabs" aria-label="Main">
          {SECTIONS.map(button)}
        </nav>
      )}
    </>
  )
}

/** Am PC ein Feld mit Tastenkürzel, sonst nur die Lupe */
export const SearchButton = ({ onClick }: { onClick: () => void }) => (
  <button className="find" aria-label="Search" title="Search (Ctrl+K)" onClick={onClick}>
    {/* eigene Linie, das Icon von game-icons.net ist in dieser Größe kaum zu erkennen */}
    <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M13 13l5 5M14.5 8.5a6 6 0 1 1-12 0 6 6 0 0 1 12 0z" /></svg>
    <span aria-hidden="true">Search…</span>
    <kbd aria-hidden="true">Ctrl K</kbd>
  </button>
)

/** Alle Adventures und die laufenden Kämpfe darin */
function AdventureMenu({ place, adventures, onGo }: Pick<Props, 'place' | 'adventures' | 'onGo'>) {
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setOpen(false)
      toggle.current?.focus()
    }
    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const pick = (next: Place) => {
    setOpen(false)
    onGo(next)
  }

  return (
    <div
      ref={box}
      className="switcher"
      // Mit Tab aus der Liste hinaus schließt sie ebenso
      onBlur={(e) => e.relatedTarget && !box.current?.contains(e.relatedTarget) && setOpen(false)}
    >
      <button ref={toggle} aria-label="Switch adventure" aria-expanded={open} onClick={() => setOpen(!open)}>
        <svg viewBox="0 0 12 8" aria-hidden="true"><path d="m1 1.5 5 5 5-5" /></svg>
      </button>
      {open && (
        <ul>
          {adventures.map((a) => (
            <li key={a.id}>
              <button
                aria-current={a.id === place?.adventure && !place.encounter ? 'page' : undefined}
                onClick={() => pick({ adventure: a.id })}
              >
                {a.name}
              </button>
              {a.encounters.filter((e) => statusOf(e) === 'running').map((e) => (
                <button
                  key={e.id}
                  className="fight"
                  aria-current={e.id === place?.encounter ? 'page' : undefined}
                  onClick={() => pick({ adventure: a.id, encounter: e.id })}
                >
                  <Icon name="fighter" />
                  <span>{e.name} · Round {e.combat.round}</span>
                </button>
              ))}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
