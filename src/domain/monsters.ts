export interface Monster {
  name: string
  hp: number
  ac: number
  init: number
}

const sameName = (a: Monster, b: Monster) => a.name.toLowerCase() === b.name.toLowerCase()

/** Gleicher Name ersetzt den alten Eintrag. */
export function saveMonster(own: Monster[], monster: Monster): Monster[] {
  return [...own.filter((m) => !sameName(m, monster)), monster].sort((a, b) => a.name.localeCompare(b.name, 'en'))
}

/** Eigene Monster haben Vorrang vor mitgelieferten mit gleichem Namen. */
export function mergeMonsters(base: Monster[], own: Monster[]): Monster[] {
  return [...own, ...base.filter((m) => !own.some((o) => sameName(o, m)))]
}

/** Treffer am Namensanfang zuerst, dann am Wortanfang, dann irgendwo. */
export function searchMonsters(monsters: Monster[], query: string, limit = 8): Monster[] {
  const q = query.trim().toLowerCase()
  if (q.length < 2) return []
  const rank = (name: string) => {
    const n = name.toLowerCase()
    if (n.startsWith(q)) return 0
    if (n.includes(' ' + q)) return 1
    return n.includes(q) ? 2 : 3
  }
  return monsters
    .map((m) => ({ m, r: rank(m.name) }))
    .filter((x) => x.r < 3)
    .sort((a, b) => a.r - b.r || a.m.name.localeCompare(b.m.name, 'en'))
    .slice(0, limit)
    .map((x) => x.m)
}
