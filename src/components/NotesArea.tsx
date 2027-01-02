import { useContext, useState } from 'react'
import { flushSync } from 'react-dom'
import { updateAdventure } from '../domain/adventures'
import { addNote, deleteNote, freeNotesOf, newNote, newSession, sessionsOf, updateNote } from '../domain/journal'
import type { Adventure, Note } from '../domain/types'
import { Icon } from './Icon'
import { Remove } from './Remove'
import { dayText } from './text'
import { useDraft } from './useDraft'
import { useReveal } from './useReveal'

/** Reicht für mehrere Seiten, der Speicher im Browser ist begrenzt */
const MAX_TEXT = 20_000

interface Props {
  adventure: Adventure
  /** ID der Notiz, die offen sein soll */
  focus?: string
  setAdventure: (fn: (a: Adventure) => Adventure) => void
}

/** Ein Eintrag je Spielabend und freie Notizen. Alles speichert sich beim Schreiben von selbst. */
export function NotesArea({ adventure, focus, setAdventure }: Props) {
  const remove = useContext(Remove)
  const [open, setOpen] = useState(focus ?? null)
  const sections = [['Sessions', sessionsOf(adventure)], ['Notes', freeNotesOf(adventure)]] as const

  const add = (note: Note) => {
    setAdventure((a) => addNote(a, note))
    setOpen(note.id)
  }

  return (
    <>
      <div className="actions">
        <button className="primary" onClick={() => add(newSession(adventure, new Date()))}>+ Session</button>
        <button onClick={() => add(newNote())}>+ Note</button>
      </div>
      {sections.every(([, notes]) => !notes.length) && (
        <div className="empty">
          <Icon name="notes" />
          <p>No notes yet. Write down after each session where you left off.</p>
        </div>
      )}
      {sections.map(([title, notes]) => notes.length > 0 && (
        <section key={title}>
          <h2>{title}</h2>
          <ul className="adventures notes">
            {notes.map((n) => (
              <NoteCard
                key={n.id} note={n} open={open === n.id} focused={focus === n.id}
                onToggle={() => setOpen(open === n.id ? null : n.id)} setAdventure={setAdventure}
                onDelete={() => remove(n.title || 'Untitled', (d) => updateAdventure(d, adventure.id, (a) => deleteNote(a, n.id)))}
              />
            ))}
          </ul>
        </section>
      ))}
    </>
  )
}

interface CardProps {
  note: Note
  open: boolean
  focused: boolean
  onToggle: () => void
  setAdventure: Props['setAdventure']
  onDelete: () => void
}

function NoteCard({ note, open, focused, onToggle, setAdventure, onDelete }: CardProps) {
  const card = useReveal<HTMLLIElement>(focused)
  const title = note.title || 'Untitled'
  return (
    <li ref={card} className="panel">
      <button className="open-adventure" aria-expanded={open} onClick={onToggle}>
        <strong>{title}</strong>
        {note.date && <small>{dayText(note.date)}</small>}
        {!open && note.text && <span className="excerpt">{note.text}</span>}
      </button>
      {open && <NoteEditor note={note} setAdventure={setAdventure} onDelete={onDelete} />}
    </li>
  )
}

function NoteEditor({ note, setAdventure, onDelete }: Pick<CardProps, 'note' | 'setAdventure' | 'onDelete'>) {
  const change = (part: Partial<Note>) => setAdventure((a) => updateNote(a, note.id, part))
  const [title, setTitle, saveTitle] = useDraft(note.title, (value) => change({ title: value }))
  const [text, setText, saveText] = useDraft(note.text, (value) => change({ text: value }))
  return (
    <div className="details">
      <div className="row">
        <label className="field">
          <span>Title</span>
          <input value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} onBlur={saveTitle} />
        </label>
        {note.date !== undefined && (
          <label className="field">
            <span>Date</span>
            {/* Ein geleertes Feld meldet "", dann bleibt der alte Tag */}
            <input type="date" value={note.date} max="9999-12-31" onChange={(e) => e.target.value && change({ date: e.target.value })} />
          </label>
        )}
      </div>
      <label className="field">
        <span>Text</span>
        <textarea
          className="note-text" value={text} maxLength={MAX_TEXT} autoFocus={!note.text}
          placeholder={note.date ? 'What happened, and where did you stop?' : undefined}
          onChange={(e) => setText(e.target.value)} onBlur={saveText}
        />
      </label>
      {text.length > MAX_TEXT * 0.9 && <small>{(MAX_TEXT - text.length).toLocaleString('en')} characters left</small>}
      <div className="row">
        <small className="saved" role="status">{text === note.text && title === note.title ? 'Saved' : 'Saving…'}</small>
        <button
          className="remove"
          onClick={() => {
            // Erst speichern, damit Undo auch die letzten Buchstaben zurückbringt
            flushSync(() => {
              saveTitle()
              saveText()
            })
            onDelete()
          }}
        >
          Delete
        </button>
      </div>
    </div>
  )
}
