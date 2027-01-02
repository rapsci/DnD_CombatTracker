import { newId } from './id'
import type { Adventure, Note, Npc } from './types'

export const npcsOf = (adventure: Adventure): Npc[] => adventure.npcs ?? []
export const notesOf = (adventure: Adventure): Note[] => adventure.notes ?? []

const save = <T extends { id: string }>(list: T[], entry: T): T[] =>
  list.some((x) => x.id === entry.id) ? list.map((x) => (x.id === entry.id ? entry : x)) : [...list, entry]

/** Gleiche ID ersetzt den NPC. Bekommt er einen neuen Namen, heißt er auch als Auftraggeber so. */
export function saveNpc(adventure: Adventure, npc: Npc): Adventure {
  const old = npcsOf(adventure).find((n) => n.id === npc.id)
  const npcs = save(npcsOf(adventure), npc)
  if (!old || old.name === npc.name || !adventure.quests) return { ...adventure, npcs }
  return { ...adventure, npcs, quests: adventure.quests.map((q) => (q.giver === old.name ? { ...q, giver: npc.name } : q)) }
}

export const deleteNpc = (adventure: Adventure, id: string): Adventure =>
  ({ ...adventure, npcs: npcsOf(adventure).filter((n) => n.id !== id) })

/** Ändert nur, was es noch gibt: Eine gelöschte Notiz kommt durch verspätetes Speichern nicht zurück. */
export const updateNote = (adventure: Adventure, id: string, change: Partial<Omit<Note, 'id'>>): Adventure =>
  notesOf(adventure).some((n) => n.id === id)
    ? { ...adventure, notes: notesOf(adventure).map((n) => (n.id === id ? { ...n, ...change } : n)) }
    : adventure

export const addNote = (adventure: Adventure, note: Note): Adventure => ({ ...adventure, notes: [...notesOf(adventure), note] })

export const deleteNote = (adventure: Adventure, id: string): Adventure =>
  ({ ...adventure, notes: notesOf(adventure).filter((n) => n.id !== id) })

/** Sitzungen, neueste zuerst; am selben Tag zählt die später angelegte */
export const sessionsOf = (adventure: Adventure): Note[] =>
  notesOf(adventure).filter((n) => n.date !== undefined).reverse().sort((a, b) => b.date!.localeCompare(a.date!))

export const freeNotesOf = (adventure: Adventure): Note[] => notesOf(adventure).filter((n) => n.date === undefined).reverse()

/** Tag in der Zeitzone des Geräts. toISOString wäre nach Mitternacht oft noch der alte. */
export const dayOf = (d: Date): string =>
  [String(d.getFullYear()).padStart(4, '0'), ...[d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0'))].join('-')

/** "Session 4" für die vierte, oder die nächste freie Nummer */
export function newSession(adventure: Adventure, now: Date): Note {
  const notes = notesOf(adventure)
  let n = sessionsOf(adventure).length + 1
  while (notes.some((x) => x.title === `Session ${n}`)) n += 1
  return { id: newId(), title: `Session ${n}`, text: '', date: dayOf(now) }
}

export const newNote = (): Note => ({ id: newId(), title: '', text: '' })
