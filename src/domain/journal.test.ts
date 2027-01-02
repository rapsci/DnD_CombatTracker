import { describe, expect, it } from 'vitest'
import { newAdventure } from './adventures'
import { addNote, dayOf, deleteNote, deleteNpc, freeNotesOf, newSession, notesOf, npcsOf, saveNpc, sessionsOf, updateNote } from './journal'
import type { Adventure, Note } from './types'

const note = (id: string, date?: string): Note => ({ id, title: id, text: '', ...(date ? { date } : {}) })
const withNotes = (...notes: Note[]): Adventure => notes.reduce(addNote, newAdventure('Crypt'))

describe('NPCs', () => {
  it('keep their quests when they are renamed', () => {
    const a: Adventure = {
      ...saveNpc(newAdventure('Crypt'), { id: 'n', name: 'Olga' }),
      quests: [{ id: '1', name: 'Rats', giver: 'Olga' }, { id: '2', name: 'Wolves', giver: 'Bert' }],
    }
    const renamed = saveNpc(a, { id: 'n', name: 'Olga the Brave' })
    expect(renamed.quests!.map((q) => q.giver)).toEqual(['Olga the Brave', 'Bert'])
    expect(npcsOf(renamed)).toHaveLength(1)
    expect(npcsOf(deleteNpc(renamed, 'n'))).toEqual([])
  })
})

describe('notes', () => {
  it('list the newest session first and free notes on their own', () => {
    const a = withNotes(note('a', '2027-01-02'), note('free'), note('b', '2026-12-19'), note('c', '2027-01-02'))
    expect(sessionsOf(a).map((n) => n.id)).toEqual(['c', 'a', 'b'])
    expect(freeNotesOf(a).map((n) => n.id)).toEqual(['free'])
    expect(notesOf(a).map((n) => n.id)).toEqual(['a', 'free', 'b', 'c'])
  })

  it('number a new session and take the day of this device', () => {
    const late = new Date(2027, 0, 2, 0, 30)
    expect(dayOf(late)).toBe('2027-01-02')
    expect(newSession(withNotes({ ...note('x', '2027-01-01'), title: 'Session 2' }), late)).toMatchObject({ title: 'Session 3', date: '2027-01-02' })
  })

  it('do not come back when they are saved after being deleted', () => {
    const a = withNotes(note('a'))
    expect(notesOf(updateNote(a, 'a', { text: 'hello' }))[0].text).toBe('hello')
    const deleted = deleteNote(a, 'a')
    expect(updateNote(deleted, 'a', { text: 'hello' })).toBe(deleted)
  })
})
