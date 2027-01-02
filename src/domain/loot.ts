import { newId } from './id'
import type { Adventure, Coins, Loot, LootItem, PartyMember, Pocket, Treasure } from './types'

/** Wertvollste zuerst */
export const COINS = ['pp', 'gp', 'ep', 'sp', 'cp'] as const
export type Coin = (typeof COINS)[number]

/** in Kupfer (Coin Values, SRD 5.2.1) */
const VALUE: Record<Coin, number> = { pp: 1000, gp: 100, ep: 50, sp: 10, cp: 1 }

/** Mehr nimmt die App nirgends an. So bleibt auch der Wert aller Münzen zusammen eine genaue Zahl. */
export const MAX_AMOUNT = 1_000_000_000
/** Mit so vielen Gegenständen kann man zugleich verbunden sein (Attunement, SRD 5.2.1) */
export const MAX_ATTUNED = 3

export const clampAmount = (n: number): number => Math.max(0, Math.min(MAX_AMOUNT, Math.trunc(n) || 0))

/** Nullen fallen weg, zu viel wird gekappt. */
const tidy = (coins: Coins): Coins =>
  Object.fromEntries(COINS.flatMap((c) => (clampAmount(coins[c] ?? 0) ? [[c, clampAmount(coins[c]!)]] : [])))

const mapCoins = (fn: (coin: Coin) => number): Coins => tidy(Object.fromEntries(COINS.map((c) => [c, fn(c)])))

export const addCoins = (a: Coins, b: Coins): Coins => mapCoins((c) => (a[c] ?? 0) + (b[c] ?? 0))

/** Gesamtwert in Kupfer */
export const worthOf = (coins: Coins): number => COINS.reduce((sum, c) => sum + (coins[c] ?? 0) * VALUE[c], 0)

/** Betrag in Kupfer als Gold, Silber und Kupfer */
export const toCoins = (cp: number): Coins => tidy({ gp: Math.floor(cp / 100), sp: Math.floor(cp / 10) % 10, cp: cp % 10 })

/** z. B. "3 PP · 40 GP", leer = "" */
export const coinsText = (coins: Coins): string =>
  COINS.flatMap((c) => (coins[c] ? [`${coins[c].toLocaleString('en')} ${c.toUpperCase()}`] : [])).join(' · ')

/**
 * Zieht einen Preis ab. Reichen die passenden Münzen nicht, gehen die kleinsten zuerst weg und der Rest kommt als
 * Wechselgeld zurück. null = nicht genug Geld.
 */
export function pay(coins: Coins, price: Coins): Coins | null {
  if (COINS.every((c) => (coins[c] ?? 0) >= (price[c] ?? 0))) return mapCoins((c) => (coins[c] ?? 0) - (price[c] ?? 0))
  let due = worthOf(price)
  if (worthOf(coins) < due) return null
  const left = { ...coins }
  for (const c of [...COINS].reverse()) {
    const used = Math.min(left[c] ?? 0, Math.ceil(Math.max(0, due) / VALUE[c]))
    left[c] = (left[c] ?? 0) - used
    due -= used * VALUE[c]
  }
  return addCoins(left, toCoins(-due))
}

/** Was von einer Münze übrig bleibt, wird in die nächste hier gewechselt. Electrum gibt niemand heraus. */
const CHANGE: Record<Coin, [next: Coin, count: number] | null> = {
  pp: ['gp', 10], gp: ['sp', 10], ep: ['sp', 5], sp: ['cp', 10], cp: null,
}

/** Gleich viel für jeden. Große Münzen werden gewechselt, nur einzelne Kupferstücke bleiben übrig. */
export function splitCoins(coins: Coins, people: number): { each: Coins; rest: Coins } {
  if (people < 1) return { each: {}, rest: coins }
  const open = { ...coins }
  const each: Coins = {}
  const rest: Coins = {}
  for (const c of COINS) {
    const n = open[c] ?? 0
    each[c] = Math.floor(n / people)
    const change = CHANGE[c]
    if (change) open[change[0]] = (open[change[0]] ?? 0) + (n % people) * change[1]
    else rest[c] = n % people
  }
  return { each: tidy(each), rest: tidy(rest) }
}

/** Preis aus dem SRD in Kupfer, z. B. "1,500 GP". undefined bei "Varies" und mehreren Preisen */
export function readCost(cost: string): number | undefined {
  const match = /^([\d,]+) (PP|GP|EP|SP|CP)$/.exec(cost)
  return match ? Number(match[1].replaceAll(',', '')) * VALUE[match[2].toLowerCase() as Coin] : undefined
}

export const countOf = (item: LootItem): number => item.count ?? 1

const withCount = ({ count: _, ...item }: LootItem, count: number): LootItem => (count > 1 ? { ...item, count } : item)

const sameKind = (a: LootItem, b: LootItem) =>
  a.name === b.name && a.entry?.kind === b.entry?.kind && a.entry?.name === b.entry?.name && a.worth === b.worth &&
  a.note === b.note && !a.attuned && !b.attuned

/** Gleiches kommt auf denselben Stapel. */
export function addItem(items: LootItem[], item: LootItem): LootItem[] {
  const stack = items.find((x) => x.id !== item.id && sameKind(x, item))
  return stack
    ? items.map((x) => (x === stack ? withCount(x, clampAmount(countOf(x) + countOf(item))) : x))
    : [...items, item]
}

export const removeItem = (items: LootItem[], id: string, count: number): LootItem[] =>
  items.flatMap((x) => (x.id !== id ? [x] : countOf(x) > count ? [withCount(x, countOf(x) - count)] : []))

export const attunedCount = (items: LootItem[]): number => items.filter((x) => x.attuned).length

export const emptyPocket: Pocket = { coins: {}, items: [] }
const emptyLoot: Loot = { stash: emptyPocket, carried: [], treasures: [] }

export const isEmpty = ({ coins, items }: Pocket): boolean => !items.length && !worthOf(coins)

export const merge = (a: Pocket, b: Pocket): Pocket =>
  ({ coins: addCoins(a.coins, b.coins), items: b.items.reduce(addItem, a.items) })

export const lootOf = (adventure: Adventure): Loot => adventure.loot ?? emptyLoot

/** Wem etwas gehört: ID eines Charakters, null = gemeinsamer Vorrat */
export type Owner = string | null

export const pocketOf = (loot: Loot, owner: Owner): Pocket =>
  owner === null ? loot.stash : (loot.carried.find((p) => p.member === owner) ?? emptyPocket)

export function updatePocket(loot: Loot, owner: Owner, fn: (p: Pocket) => Pocket): Loot {
  const { coins, items } = fn(pocketOf(loot, owner))
  if (owner === null) return { ...loot, stash: { coins, items } }
  const others = loot.carried.filter((p) => p.member !== owner)
  return { ...loot, carried: isEmpty({ coins, items }) ? others : [...others, { member: owner, coins, items }] }
}

/** Gibt count Stück weiter. Die Attunement endet dabei. */
export function giveItem(loot: Loot, from: Owner, to: Owner, id: string, count: number): Loot {
  const item = pocketOf(loot, from).items.find((x) => x.id === id)
  const n = Math.min(count, item ? countOf(item) : 0)
  if (!item || n < 1 || from === to) return loot
  const { attuned: _, ...rest } = item
  const given = withCount({ ...rest, id: n < countOf(item) ? newId() : id }, n)
  const without = updatePocket(loot, from, (p) => ({ ...p, items: removeItem(p.items, id, n) }))
  return updatePocket(without, to, (p) => ({ ...p, items: addItem(p.items, given) }))
}

/** Verkauft count Stück für price Kupfer zusammen. */
export const sellItem = (loot: Loot, owner: Owner, id: string, count: number, price: number): Loot =>
  updatePocket(loot, owner, (p) =>
    p.items.some((x) => x.id === id)
      ? { coins: addCoins(p.coins, toCoins(clampAmount(price))), items: removeItem(p.items, id, count) }
      : p)

/** Teilt die Münzen des Vorrats auf, der Rest bleibt dort. */
export function shareCoins(loot: Loot, members: string[]): Loot {
  const { each, rest } = splitCoins(loot.stash.coins, members.length)
  if (!worthOf(each)) return loot
  return members.reduce(
    (acc, id) => updatePocket(acc, id, (p) => ({ ...p, coins: addCoins(p.coins, each) })),
    { ...loot, stash: { ...loot.stash, coins: rest } },
  )
}

/** Gleiche ID ersetzt den Schatz. */
export const saveTreasure = (loot: Loot, treasure: Treasure): Loot => ({
  ...loot,
  treasures: loot.treasures.some((t) => t.id === treasure.id)
    ? loot.treasures.map((t) => (t.id === treasure.id ? treasure : t))
    : [...loot.treasures, treasure],
})

export const deleteTreasure = (loot: Loot, id: string): Loot =>
  ({ ...loot, treasures: loot.treasures.filter((t) => t.id !== id) })

/** Legt den Inhalt in den Vorrat. Der Schatz bleibt als Erinnerung stehen und lässt sich kein zweites Mal finden. */
export function findTreasures(loot: Loot, ids: string[]): Loot {
  const found = loot.treasures.filter((t) => ids.includes(t.id) && !t.found)
  if (!found.length) return loot
  return {
    ...loot,
    // Eigene IDs, sonst hätten der Schatz und der Gegenstand im Vorrat dieselbe
    stash: found.reduce((acc, t) => merge(acc, { ...t, items: t.items.map((x) => ({ ...x, id: newId() })) }), loot.stash),
    treasures: loot.treasures.map((t) => (found.includes(t) ? { ...t, found: true } : t)),
  }
}

/** Noch nicht gefundene Schätze eines Encounters oder einer Quest */
export const hiddenAt = (loot: Loot, link: 'encounter' | 'quest', id: string): Treasure[] =>
  loot.treasures.filter((t) => t[link] === id && !t.found)

/** Löscht man Charaktere, geht ihr Besitz in den Vorrat. */
export function returnLoot(adventure: Adventure, members: PartyMember[]): Adventure {
  const { loot } = adventure
  const ids = new Set(members.map((m) => m.id))
  const left = loot?.carried.filter((p) => ids.has(p.member)) ?? []
  if (!loot || !left.length) return adventure
  const loose = left.map((p) => ({ ...p, items: p.items.map(({ attuned: _, ...x }) => x) }))
  return {
    ...adventure,
    loot: { ...loot, stash: loose.reduce(merge, loot.stash), carried: loot.carried.filter((p) => !ids.has(p.member)) },
  }
}

/** z. B. "120 GP · 2 × Potion of Healing" */
export const pocketText = ({ coins, items }: Pocket): string =>
  [coinsText(coins), ...items.map((x) => (countOf(x) > 1 ? `${countOf(x)} × ${x.name}` : x.name))].filter(Boolean).join(' · ')
