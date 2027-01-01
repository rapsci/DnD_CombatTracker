import { useLayoutEffect, useRef, useState } from 'react'
import { searchByName } from '../domain/search'
import { useWide } from './useWide'

interface Props<T extends { name: string }> {
  /** Name der Liste, am Handy steht er auf dem Zurück-Button */
  title: string
  items: readonly T[]
  /** Token oder Symbol und die Zeile unter dem Namen */
  symbol: (item: T) => React.ReactNode
  info: (item: T) => React.ReactNode
  nameOf?: (item: T) => string
  /** Zwischenüberschrift; die Liste muss danach sortiert sein. Beim Suchen fällt sie weg. */
  group?: (item: T) => string
  /** Felder zum Eingrenzen, stehen unter der Suche */
  filters?: React.ReactNode
  /** steht statt der Liste, wenn nichts übrig bleibt */
  empty?: React.ReactNode
  /** Name des offenen Eintrags */
  entry?: string
  onSelect: (name: string) => void
  onBack: () => void
  /** der offene Eintrag */
  children: React.ReactNode
}

/** Liste zum Nachschlagen mit Suche. Am PC steht der Eintrag daneben, am Handy an ihrer Stelle. */
export function Browser<T extends { name: string }>({
  title, items, symbol, info, nameOf = (item) => item.name, group, filters, empty, entry, onSelect, onBack, children,
}: Props<T>) {
  const wide = useWide()
  const [query, setQuery] = useState('')
  const searching = query.trim() !== ''
  const shown = searching ? searchByName(items, query) : items
  const headingOf = (i: number) =>
    group && !searching && (i === 0 || group(shown[i]) !== group(shown[i - 1])) ? group(shown[i]) : undefined

  /** Am Handy ersetzt der Eintrag die Liste. Zurück in der Liste steht man wieder dort, wo man war. */
  const position = useRef(0)
  const select = (name: string) => {
    if (!entry) position.current = window.scrollY
    onSelect(name)
  }
  const before = useRef(entry)
  useLayoutEffect(() => {
    if (before.current === entry) return
    before.current = entry
    window.scrollTo({ top: entry || wide ? 0 : position.current, behavior: 'instant' })
  }, [entry, wide])

  return (
    <div className={`browser ${entry ? 'chosen' : ''}`}>
      <div className="browse">
        <div className="browse-head">
          <input
            type="search"
            value={query}
            placeholder={`Search ${title.toLowerCase()}…`}
            aria-label={`Search ${title.toLowerCase()}`}
            autoComplete="off"
            enterKeyHint="search"
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && shown.length > 0 && select(shown[0].name)}
          />
          {filters}
          <small role="status">{shown.length} {shown.length === 1 ? 'entry' : 'entries'}</small>
        </div>
        {shown.length > 0 ? (
          <ul className="results">
            {shown.map((item, i) => (
              <li key={item.name}>
                {headingOf(i) && <h3>{headingOf(i)}</h3>}
                <button aria-current={item.name === entry || undefined} onClick={() => select(item.name)}>
                  {symbol(item)}
                  <span className="entry">
                    <strong>{nameOf(item)}</strong>
                    <small>{info(item)}</small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (empty ?? <p className="hint">Nothing found.</p>)}
      </div>
      <div className="chosen-entry">
        {entry ? (
          <>
            {!wide && <button className="back" onClick={onBack}><span aria-hidden="true">‹</span> {title}</button>}
            {children}
          </>
        ) : (
          <p className="hint">Pick something from the list to read it here.</p>
        )}
      </div>
    </div>
  )
}
