export interface Monster {
  name: string
  hp: number
  ac: number
  init: number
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
