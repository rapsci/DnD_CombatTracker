import { useEffect, useRef, useState } from 'react'
import { mergeData } from '../domain/adventures'
import type { AppData } from '../domain/types'
import { backupOverdue, daysSinceExport, deserialize, forgetUnreadable, markExport, unreadableText } from '../storage/storage'
import { download, downloadText } from './download'
import type { SharedProps } from './LibraryPanels'
import { backupText } from './text'

interface Props extends SharedProps {
  title: string
  /** nach einem Export oder wenn unlesbare Daten gelöscht sind */
  onBackup: () => void
}

const list = (names: string[]) => names.map((n) => `"${n}"`).join(', ')

export function BackupPanel({ data, setData, title, onBackup }: Props) {
  const file = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState('')
  /** Gelesene Datei, wartet auf die Entscheidung */
  const [pending, setPending] = useState<AppData | null>(null)
  const [unreadable, setUnreadable] = useState(() => unreadableText(localStorage))
  const days = daysSinceExport(localStorage, Date.now())
  const overdue = backupOverdue(localStorage, data, Date.now())
  /** ob der Browser die Daten auch bei Platzmangel behält; null = unbekannt */
  const [persisted, setPersisted] = useState<boolean | null>(null)
  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersisted, () => {})
  }, [])

  const exportAll = () => {
    download(data)
    markExport(localStorage, Date.now())
    setMessage('Exported.')
    onBackup()
  }

  const read = async (f: File) => {
    setMessage('')
    setPending(null)
    try {
      setPending(deserialize(await f.text()))
    } catch {
      setMessage('Could not read this file.')
    }
  }

  const finish = (fn: (d: AppData) => AppData) => {
    setData(fn)
    setPending(null)
    setMessage('Imported.')
  }

  const replaced = pending ? data.adventures.filter((a) => pending.adventures.some((x) => x.id === a.id)) : []

  return (
    <section className="panel">
      <h2>{title}</h2>
      <div className="row">
        <button onClick={exportAll}>Export all</button>
        <button onClick={() => file.current?.click()}>Import</button>
      </div>
      <input
        ref={file}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) void read(f)
          e.target.value = ''
        }}
      />
      {pending && (
        <div className="panel-inline" role="group" aria-label="Import">
          <p>
            This file contains {pending.adventures.length ? list(pending.adventures.map((a) => a.name)) : 'no adventures'}
            {pending.monsters.length > 0 && ` and ${pending.monsters.length} own ${pending.monsters.length === 1 ? 'monster' : 'monsters'}`}.
          </p>
          {replaced.length > 0 && (
            <p className="bad">Add overwrites your current {list(replaced.map((a) => a.name))}.</p>
          )}
          <div className="row">
            <button className="primary" onClick={() => finish((d) => mergeData(d, pending))}>Add</button>
            <button onClick={() => setPending(null)}>Cancel</button>
          </div>
          <button
            className="remove"
            onClick={() =>
              confirm('Delete all current adventures and your monsters and use only this file?') && finish(() => pending)
            }
          >
            Replace everything
          </button>
        </div>
      )}
      {message && <small role="status">{message}</small>}
      {unreadable !== null && (
        <div className="panel-inline" role="group" aria-label="Unreadable data">
          <p className="bad">Some saved data could not be read. It was set aside and is not part of your adventures.</p>
          <div className="row">
            <button onClick={() => downloadText(unreadable, 'unreadable')}>Download</button>
            <button
              className="remove"
              onClick={() => {
                if (!confirm('Delete the unreadable data for good?')) return
                forgetUnreadable(localStorage)
                setUnreadable(null)
                onBackup()
              }}
            >
              Delete
            </button>
          </div>
        </div>
      )}
      {data.adventures.length > 0 && (
        <small className={overdue ? 'bad' : undefined}>
          {backupText(days)}
          {overdue && ' Your data only exists in this browser, so export it now and then.'}
        </small>
      )}
      {persisted !== null && (
        <small>
          {persisted
            ? 'This browser keeps your data even when its storage runs low.'
            : 'This browser may delete your data when its storage runs low. Installing the app can change that.'}
        </small>
      )}
      <small className="hint">
        This work includes material from the System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards of the Coast LLC,
        available at <a href="https://www.dndbeyond.com/srd" target="_blank" rel="noreferrer">https://www.dndbeyond.com/srd</a>.
        The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at{' '}
        <a href="https://creativecommons.org/licenses/by/4.0/legalcode" target="_blank" rel="noreferrer">
          https://creativecommons.org/licenses/by/4.0/legalcode
        </a>. The text was taken from the Markdown version by{' '}
        <a href="https://github.com/downfallx/dnd-5e-srd-markdown" target="_blank" rel="noreferrer">downfallx</a> (CC BY 4.0),
        checked against <a href="https://open5e.com" target="_blank" rel="noreferrer">Open5e</a>, split into entries and
        reformatted. Icons made by Lorc and Delapouite,{' '}
        <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noreferrer">CC BY 3.0</a>, via{' '}
        <a href="https://game-icons.net" target="_blank" rel="noreferrer">game-icons.net</a>.
      </small>
    </section>
  )
}
