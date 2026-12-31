import { emptyCombat } from './combat'
import { newId } from './id'
import type { Adventure, AppData, PartyGroup, PartyMember } from './types'

export const newGroup = (name: string, members: PartyMember[] = []): PartyGroup => ({ id: newId(), name, members })

/** Startet mit einer leeren Gruppe, damit man sofort Charaktere anlegen kann. */
export const newAdventure = (name: string): Adventure => ({
  id: newId(), name, combat: emptyCombat, history: [], parties: [newGroup('Party')], encounters: [],
})

export const addAdventure = (data: AppData, adventure: Adventure): AppData => ({
  ...data,
  adventures: [...data.adventures, adventure],
})

export const updateAdventure = (data: AppData, id: string, fn: (a: Adventure) => Adventure): AppData => ({
  ...data,
  adventures: data.adventures.map((a) => (a.id === id ? fn(a) : a)),
})

export const deleteAdventure = (data: AppData, id: string): AppData => ({
  ...data,
  adventures: data.adventures.filter((a) => a.id !== id),
})

export const addGroup = (adventure: Adventure, group: PartyGroup): Adventure => ({
  ...adventure,
  parties: [...adventure.parties, group],
})

const updateGroup = (adventure: Adventure, id: string, fn: (g: PartyGroup) => PartyGroup): Adventure => ({
  ...adventure,
  parties: adventure.parties.map((g) => (g.id === id ? fn(g) : g)),
})

export const renameGroup = (adventure: Adventure, id: string, name: string): Adventure =>
  updateGroup(adventure, id, (g) => ({ ...g, name }))

export const deleteGroup = (adventure: Adventure, id: string): Adventure => ({
  ...adventure,
  parties: adventure.parties.filter((g) => g.id !== id),
})

/** Gleicher Name in derselben Gruppe ersetzt den alten Eintrag, so aktualisiert man z. B. nach einem Level-up. */
export const saveMember = (adventure: Adventure, groupId: string, member: PartyMember): Adventure =>
  updateGroup(adventure, groupId, (g) => ({ ...g, members: [...g.members.filter((p) => p.name !== member.name), member] }))

export const deleteMember = (adventure: Adventure, groupId: string, memberId: string): Adventure =>
  updateGroup(adventure, groupId, (g) => ({ ...g, members: g.members.filter((p) => p.id !== memberId) }))
