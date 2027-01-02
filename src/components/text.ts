import type { Reward } from '../domain/challenge'
import { DIFFICULTIES, type Difficulty } from '../domain/levels'
import { allMembers } from '../domain/adventures'
import type { Adventure } from '../domain/types'

/** "1 encounter", "2 encounters" */
export const count = (n: number, word: string, plural = `${word}s`) => `${n} ${n === 1 ? word : plural}`

/** 2 wird "+2" */
export const signed = (n: number) => (n >= 0 ? `+${n}` : `−${-n}`)

/** 6500 wird "6,500" */
export const number = (n: number) => n.toLocaleString('en')

/** Tage seit dem letzten Export, null = noch nie */
export const backupText = (days: number | null) =>
  days === null ? 'No backup yet.' : `Last backup: ${days === 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`}.`

/** z. B. "450 XP · 112 each · 2 without XP" */
export const xpText = ({ total, each, unknown }: Reward) =>
  [
    `${number(total)} XP`,
    each !== null && `${number(each)} each`,
    unknown > 0 && `${unknown} without XP`,
  ].filter(Boolean).join(' · ')

/** z. B. "Low 600 · Moderate 900 · High 1,600" */
export const budgetText = ({ budgets }: Difficulty) =>
  DIFFICULTIES.map((name, i) => `${name} ${number(budgets[i])}`).join(' · ')

export const nameList = (list: { name: string }[]) => list.map((m) => m.name).join(', ')

export const membersOf = (adventure: Adventure, ids: string[]) =>
  allMembers(adventure).filter((m) => ids.includes(m.id))
