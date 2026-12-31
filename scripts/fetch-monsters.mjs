// Holt einmalig alle SRD-5.2-Monster von Open5e und behält nur die Werte, die die App braucht.
// Aufruf: npm run fetch-monsters
import { writeFile } from 'node:fs/promises'

let url = 'https://api.open5e.com/v2/creatures/?document__key=srd-2024&limit=100'
const monsters = []
let expected = 0

while (url) {
  const res = await fetch(url.replace(/^http:/, 'https:'))
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`)
  const page = await res.json()
  expected = page.count
  for (const c of page.results) {
    const m = { name: c.name, hp: c.hit_points, ac: c.armor_class, init: c.initiative_bonus ?? c.modifiers.dexterity, type: c.type.key }
    if (!m.name || ![m.hp, m.ac, m.init].every(Number.isInteger) || !m.type) throw new Error(`Incomplete data: ${JSON.stringify(m)}`)
    monsters.push(m)
  }
  url = page.next
}

if (monsters.length !== expected) throw new Error(`Expected ${expected} monsters, got ${monsters.length}`)
monsters.sort((a, b) => a.name.localeCompare(b.name, 'en'))
await writeFile(
  new URL('../src/data/monsters.json', import.meta.url),
  '[\n' + monsters.map((m) => JSON.stringify(m)).join(',\n') + '\n]\n',
)
console.log(`Wrote ${monsters.length} monsters`)
