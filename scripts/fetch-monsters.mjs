// Holt einmalig alle SRD-5.2-Monster von Open5e und behält nur die Werte, die die App braucht.
// Aufruf: npm run fetch-monsters
import { writeFile } from 'node:fs/promises'

// Das XP-Feld von Open5e ist bei CR 0 oft falsch (0 statt 10). Die App leitet XP deshalb aus der CR ab, nur diese drei
// Monster geben laut SRD 5.2.1 wirklich keine.
const WITHOUT_XP = ['Giant Fly', 'Seahorse', 'Shrieker Fungus']
const FRACTIONS = { 0.125: '1/8', 0.25: '1/4', 0.5: '1/2' }

/** 0.25 -> "1/4" */
function challengeRating(value) {
  const n = Number(value ?? NaN)
  if (!FRACTIONS[n] && !(Number.isInteger(n) && n >= 0 && n <= 30)) throw new Error(`Unknown challenge rating: ${value}`)
  return FRACTIONS[n] ?? String(n)
}

let url = 'https://api.open5e.com/v2/creatures/?document__key=srd-2024&limit=100'
const monsters = []
let expected = 0

while (url) {
  const res = await fetch(url.replace(/^http:/, 'https:'))
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`)
  const page = await res.json()
  expected = page.count
  for (const c of page.results) {
    const m = { name: c.name, hp: c.hit_points, ac: c.armor_class, init: c.initiative_bonus ?? c.modifiers.dexterity, type: c.type.key, cr: challengeRating(c.challenge_rating) }
    if (WITHOUT_XP.includes(m.name)) m.xp = 0
    if (!m.name || ![m.hp, m.ac, m.init].every(Number.isInteger) || !m.type) throw new Error(`Incomplete data: ${JSON.stringify(m)}`)
    monsters.push(m)
  }
  url = page.next
}

if (monsters.length !== expected) throw new Error(`Expected ${expected} monsters, got ${monsters.length}`)
if (monsters.filter((m) => m.xp === 0).length !== WITHOUT_XP.length) throw new Error('A monster without XP is missing')
monsters.sort((a, b) => a.name.localeCompare(b.name, 'en'))
await writeFile(
  new URL('../src/data/monsters.json', import.meta.url),
  '[\n' + monsters.map((m) => JSON.stringify(m)).join(',\n') + '\n]\n',
)
console.log(`Wrote ${monsters.length} monsters`)
