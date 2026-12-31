/** Treffer am Namensanfang zuerst, dann am Wortanfang, dann irgendwo. Leere Suche findet nichts. */
export function searchByName<T extends { name: string }>(items: readonly T[], query: string): T[] {
  const q = query.trim().toLowerCase()
  if (!q) return []
  const rank = (name: string) => {
    const n = name.toLowerCase()
    if (n.startsWith(q)) return 0
    if (n.includes(' ' + q)) return 1
    return n.includes(q) ? 2 : 3
  }
  return items
    .map((item) => ({ item, r: rank(item.name) }))
    .filter((x) => x.r < 3)
    .sort((a, b) => a.r - b.r || a.item.name.localeCompare(b.item.name, 'en'))
    .map((x) => x.item)
}
