import type { Reward } from '../domain/challenge'

/** "1 encounter", "2 encounters" */
export const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/** z. B. "450 XP · 112 each · 2 without XP" */
export const xpText = ({ total, each, unknown }: Reward) =>
  [
    `${total.toLocaleString('en')} XP`,
    each !== null && `${each.toLocaleString('en')} each`,
    unknown > 0 && `${unknown} without XP`,
  ].filter(Boolean).join(' · ')
