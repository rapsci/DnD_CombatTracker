// Holt das SRD 5.2.1 als Markdown, prüft es gegen Open5e und schreibt die Daten der App.
// Aufruf: npm run fetch-srd
// Passt etwas nicht zusammen, bricht das Skript ab, statt falsche Werte zu übernehmen.
import { mkdir, writeFile } from 'node:fs/promises'
import { defensesIn, limitedUses } from '../src/domain/limits.ts'

const SOURCE = 'https://raw.githubusercontent.com/downfallx/dnd-5e-srd-markdown/1b4b99dcb786cdd1a2fb26f8acec1551191f1ca4/'
const OPEN5E = 'https://api.open5e.com/v2/'

/** Diese Überschriften stehen in der Quelle eine Ebene zu hoch */
const DEMOTE = ['Time and Cost', 'Sentient Magic Item Traits', 'Special Purpose', 'Troubleshooting']

/** Hier weicht Open5e vom Original-PDF ab, im PDF nachgesehen. Es gilt das PDF. */
const OPEN5E_IS_WRONG = {
  Mastiff: ['wisdom'],
  Octopus: ['constitution'],
  'Swarm of Rats': ['dexterity'],
  'Black Pudding': ['names'],
}

/** Diese Zelle fehlt in der Quelle: Score, Mod, Save */
const SCORES_FROM_PDF = { "Will-o'-Wisp": { STR: [1, -5, -5] } }

/** Nur diese drei Monster geben laut SRD 5.2.1 wirklich keine XP, bei allen anderen leitet die App sie aus der CR ab. */
const WITHOUT_XP = ['Giant Fly', 'Seahorse', 'Shrieker Fungus']

const ABILITIES = ['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma']
const SCHOOLS = 'Abjuration|Conjuration|Divination|Enchantment|Evocation|Illusion|Necromancy|Transmutation'
const SIZE = '(?:Tiny|Small|Medium|Large|Huge|Gargantuan)'

const problems = []
const check = (ok, message) => ok || problems.push(message)

// ---------- Text ----------

const cellsOf = (row) =>
  [...row.matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map(([, text]) =>
    text.replace(/<\/?strong>/g, '**').replace(/<\/?em>/g, '_').replace(/<br\s*\/?>/g, ' ').replace(/\s+/g, ' ')
      // In Tabellen steht kursiv auch als *Text*, überall sonst als _Text_
      .replace(/(?<!\*)\*([^*]+)\*(?!\*)/g, '_$1_').trim())

/** HTML-Tabellen werden zu "| a | b |". Eine Zeile mit nur einer Zelle ist eine Zwischenüberschrift über die ganze Breite. */
function tableToPipes(html) {
  // Attribute stehen zu dritt nebeneinander, untereinander passen sie auch aufs Handy
  const scores = cellsOf(html).join(' ').match(/(STR|DEX|CON|INT|WIS|CHA)\** \d+ [+−–-]?\d+ [+−–-]?\d+/g)
  if (scores?.length >= 5) {
    return ['|  | Score | Mod | Save |', '| --- |', ...scores.map((x) => `| ${x.replaceAll('*', '').split(' ').join(' | ')} |`)].join('\n')
  }
  const rows = (part) => [...part.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(([, row]) => `| ${cellsOf(row).join(' | ')} |`)
  const head = /<thead>([\s\S]*?)<\/thead>/.exec(html)
  return head ? [...rows(head[1]), '| --- |', ...rows(html.replace(head[0], ''))].join('\n') : rows(html).join('\n')
}

const clean = (source) =>
  source.replace(/^\uFEFF/, '').replace(/\r/g, '')
    .replace(new RegExp(`^## (${DEMOTE.join('|')})$`, 'gm'), '### $1')
    .replace(/<table>[\s\S]*?<\/table>/g, (html) => `\n${tableToPipes(html)}\n`)
    .replace(/<hr\s*\/?>/g, '')
    .replace(/[ \t]*<br\s*\/?>[ \t]*\n?/g, '\n')
    .replace(/&emsp;|&nbsp;/g, '')
    .replaceAll('\\*', '*')
    // Trennstrich vom Zeilenende im PDF
    .replaceAll('Long-strider', 'Longstrider')
    // Satzfehler im PDF: Die Schritte der D20 Tests zählen dort hinter "Rhythm of Play" weiter
    .replace('**4: Roll 1d20.**', '**1: Roll 1d20.**')
    .replace('**5: Add Modifiers.**', '**2: Add Modifiers.**')
    .replace('**6: Compare the Total', '**3: Compare the Total')
    // Im PDF steht diese Zwischenzeile über den Preisen für Übernachtung und Essen, in der Quelle ganz oben
    .replace(/(\| Inn Stay per Day \|  \| Meal \|  \|\n)(\| --- \|\n(?:\| (?:Ale|Bread|Cheese) .*\n){3})/, '$2$1')
    .replace(/[ \t]+$/gm, '')

/**
 * Ein Umbruch steht in der Quelle mal für einen neuen Absatz, mal nur für das Ende einer Zeile oder Spalte im PDF.
 * Mitten im Satz fällt er weg.
 */
function tidy(text) {
  const lines = []
  for (const line of text.trim().split('\n')) {
    if (/^[a-z]/.test(line) && lines.at(-1) === '' && /^[^|#].*[a-z,]$/.test(lines.at(-2))) lines.pop()
    const last = lines.at(-1)
    if (last && /[a-z0-9,;)_]$/i.test(last) && !/^[|#-]/.test(last) && /^[a-z0-9(_]/.test(line) && !/^\d+\./.test(line)) {
      lines[lines.length - 1] = `${last} ${line}`
    } else {
      lines.push(line.replace(/^( *)• /, '$1- '))
    }
  }
  return lines.join('\n').replace(/\n{3,}/g, '\n\n')
}

/** Zerlegt an Überschriften. body reicht bis zur nächsten Überschrift jeder Ebene. */
function sectionsOf(text) {
  const heads = [...text.matchAll(/^(#{1,6}) (.+)$/gm)]
  return heads.map((m, i) => ({
    level: m[1].length,
    title: m[2].trim(),
    body: text.slice(m.index + m[0].length, heads[i + 1]?.index).trim(),
  }))
}

// ---------- Laden ----------

async function get(url, type) {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`)
  return res[type]()
}

async function open5e(name) {
  const page = await get(`${OPEN5E}${name}/?document__key=srd-2024&limit=1000`, 'json')
  if (page.results.length !== page.count) throw new Error(`Open5e returned only ${page.results.length} ${name}`)
  return page.results
}

const CHAPTERS = [
  'animals', 'classes', 'equipment', 'gameplay-toolbox', 'magic-items', 'monsters', 'monsters-A-Z', 'playing-the-game',
  'rules-glossary', 'spells',
]
const [creatures, openSpells, ...texts] = await Promise.all([
  open5e('creatures'),
  open5e('spells'),
  ...CHAPTERS.map((name) => get(`${SOURCE}${name}.md`, 'text')),
])
const chapter = Object.fromEntries(CHAPTERS.map((name, i) => [name, clean(texts[i])]))

// ---------- Monster ----------

const number = (text) => Number(text.replace(/[−–]/, '-').replace(',', ''))

const DETAILS = ['Skills', 'Vulnerabilities', 'Resistances', 'Immunities', 'Gear', 'Senses', 'Languages', 'CR']

/** Bei fünf Monstern fehlen in der Quelle einzelne Kursivstellen, ohne sie gäbe es dort keine Verweise auf die Zauber. */
const marked = (text) =>
  text.replace('Melee or _Ranged Attack Roll:_', '_Melee or Ranged Attack Roll:_')
    .replace(/(?<!_)\b(Trigger|Response):(?!_)/g, '_$1:_')
    .replace('casts Dominate Person', 'casts _Dominate Person_').replace('a Magic Missile spell', 'a _Magic Missile_ spell')
    .replace(/^(\*\*(?:At Will|\d\/Day(?: Each)?):\*\* )([^_\n]+)$/gm, '$1_$2_')

/** body = alles vor "Traits" oder "Actions", following = diese Abschnitte */
function readStatBlock(name, body, following) {
  const fail = (what) => { throw new Error(`${name}: ${what}`) }
  const [, line] = /^_(.+?)_/.exec(body)
  const value = (label) => new RegExp(`\\*\\*${label}\\*\\* (.+?)(?= \\*\\*|$)`, 'm').exec(body)?.[1].trim() ?? fail(`no ${label}`)

  const abilities = ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'].map((key) => {
    const m = new RegExp(`^\\| \\**${key}\\** \\| (\\d+) \\| ([+−–-]?\\d+) \\| ([+−–-]?\\d+)`, 'm').exec(body)
    const [score, mod, save] = m?.slice(1).map(number) ?? SCORES_FROM_PDF[name]?.[key] ?? fail(`no ${key}`)
    if (mod !== Math.floor((score - 10) / 2)) fail(`${key} ${score} does not give ${mod}`)
    // Druckfehler im SRD: Beim Save des Young White Dragon fehlt das Minus
    return [score, name === 'Young White Dragon' && key === 'INT' ? -save : save]
  })

  const details = body.split('\n').flatMap((row) =>
    [...row.matchAll(/\*\*([A-Z][A-Za-z ]*)\*\* ?(.*?)(?= \*\*[A-Z]|$)/g)].map(([, label, text]) => [label, text.trim()]))
    .filter(([label]) => DETAILS.includes(label))

  const sections = following.map(({ title, body: text }) => {
    const entries = []
    let intro = ''
    for (const part of tidy(text).split(/\n+(?=\*\*_)/)) {
      const m = /^\*\*_(.+?)\.?_\*\*\s*([\s\S]*)$/.exec(part)
      if (m) entries.push([m[1], marked(m[2].trim())])
      else intro = part.trim().replace(/^_([\s\S]*)_$/, '$1')
    }
    if (!entries.length) fail(`no entries in ${title}`)
    return { name: title, ...(intro ? { intro } : {}), entries }
  })

  for (const key of ['Senses', 'Languages', 'CR']) if (!details.some(([label]) => label === key)) fail(`no ${key}`)
  return {
    line, ac: value('AC'), initiative: value('Initiative'), hp: value('HP'), speed: value('Speed'), abilities, details,
    sections,
  }
}

const SECTION_NAMES = ['Traits', 'Actions', 'Bonus Actions', 'Reactions', 'Legendary Actions']

function readStatBlocks(text, only) {
  const sections = sectionsOf(text)
  return sections.flatMap(({ title, body }, i) => {
    if (!new RegExp(`^_${SIZE}[^_]*_`).test(body) || (only && !only.includes(title))) return []
    const following = []
    for (let j = i + 1; SECTION_NAMES.includes(sections[j]?.title); j++) following.push(sections[j])
    return [[title, readStatBlock(title, body, following)]]
  })
}

const blocks = Object.fromEntries([
  ...readStatBlocks(chapter['monsters-A-Z']),
  ...readStatBlocks(chapter.animals),
  // steht nur bei der Figurine of Wondrous Power
  ...readStatBlocks(chapter['magic-items'], ['Giant Fly']),
].sort(([a], [b]) => a.localeCompare(b, 'en')))

/** Einsätze außerhalb des Lairs, für die Zähler im Kampf */
function legendaryOf({ sections }) {
  const actions = /Legendary Action Uses: (\d+)/.exec(sections.find((s) => s.name === 'Legendary Actions')?.intro)?.[1]
  const resistance = sections.flatMap((s) => s.entries).map(([name]) => /^Legendary Resistance \((\d+)\/Day/.exec(name)?.[1]).find(Boolean)
  return { ...(resistance ? { resistance: Number(resistance) } : {}), ...(actions ? { actions: Number(actions) } : {}) }
}

/** "Large Swarm of Tiny Beasts, Unaligned" -> "beast" */
const typeOf = (line) =>
  new RegExp(`^${SIZE}(?: or ${SIZE})? (?:Swarm of ${SIZE} )?(\\w+)`).exec(line)[1].toLowerCase().replace(/^(beast)s$/, '$1')

const monsters = Object.entries(blocks).map(([name, block]) => {
  const legendary = legendaryOf(block)
  const limits = limitedUses(block)
  const defenses = defensesIn(block)
  return {
    name,
    hp: number(/^[\d,]+/.exec(block.hp)[0]),
    ac: number(/^\d+/.exec(block.ac)[0]),
    init: number(/^[+−–-]?\d+/.exec(block.initiative)[0]),
    type: typeOf(block.line),
    cr: /^[\d/]+/.exec(block.details.find(([label]) => label === 'CR')[1])[0],
    ...(WITHOUT_XP.includes(name) ? { xp: 0 } : {}),
    ...(Object.keys(legendary).length ? { legendary } : {}),
    ...(limits.length ? { limits } : {}),
    ...(defenses.length ? { defenses } : {}),
  }
})

const plain = (name) => name.toLowerCase().replace(/\(.*?\)/g, '').replace(/[^a-z]/g, '')
check(monsters.length === creatures.length, `${monsters.length} monsters, Open5e has ${creatures.length}`)
for (const c of creatures) {
  const m = monsters.find((x) => x.name === c.name)
  if (!m) {
    problems.push(`${c.name} is missing`)
    continue
  }
  const known = OPEN5E_IS_WRONG[c.name] ?? []
  const cr = { 0.125: '1/8', 0.25: '1/4', 0.5: '1/2' }[Number(c.challenge_rating)] ?? String(Number(c.challenge_rating))
  const expected = { hp: c.hit_points, ac: c.armor_class, init: c.initiative_bonus ?? c.modifiers.dexterity, type: c.type.key, cr }
  for (const [key, value] of Object.entries(expected)) check(m[key] === value, `${c.name}: ${key} ${m[key]}, Open5e ${value}`)
  ABILITIES.forEach((key, i) => {
    const [score, save] = blocks[c.name].abilities[i]
    const same = score === c.ability_scores[key] && save === c.saving_throws_all[key]
    check(same || known.includes(key), `${c.name}: ${key} ${score}/${save}, Open5e ${c.ability_scores[key]}/${c.saving_throws_all[key]}`)
  })
  const names = blocks[c.name].sections.flatMap((s) => s.entries.map(([name]) => plain(name)))
  for (const { name } of [...c.traits, ...c.actions]) {
    check(names.includes(plain(name)) || known.includes('names'), `${c.name}: no "${name}"`)
  }
}

// ---------- Zauber und magische Items ----------

/** Statblock oder Tabelle hinter einem Eintrag gehört zu ihm */
const append = (entry, title, body) => {
  entry.text += `\n\n### ${title}\n\n${tidy(body)}`
}

const spells = []
const spellSections = sectionsOf(chapter.spells)
for (const { title, body } of spellSections.slice(spellSections.findIndex((s) => s.title === 'Spell Descriptions') + 1)) {
  const head = new RegExp(`^_(?:Level (\\d) (${SCHOOLS})|(${SCHOOLS}) Cantrip) \\((.+?)\\)_`).exec(body)
  if (!head) {
    append(spells.at(-1), title, body)
    continue
  }
  const field = (label) => {
    const m = new RegExp(`\\*\\*${label}:\\*\\* (.+)`).exec(body)
    if (!m) throw new Error(`${title}: no ${label}`)
    return m
  }
  const duration = field('Duration')
  spells.push({
    name: title,
    level: Number(head[1] ?? 0),
    school: head[2] ?? head[3],
    classes: head[4].split(', '),
    time: field('Casting Time')[1],
    range: field('Range')[1],
    components: field('Components?')[1],
    duration: duration[1],
    text: tidy(body.slice(duration.index + duration[0].length)),
  })
}
check(spells.length === openSpells.length, `${spells.length} spells, Open5e has ${openSpells.length}`)
for (const s of openSpells) {
  const own = spells.find((x) => x.name.toLowerCase() === s.name.toLowerCase())
  if (!own) problems.push(`Spell ${s.name} is missing`)
  else check(own.level === s.level && own.school === s.school.name, `${s.name}: ${own.level} ${own.school}, Open5e ${s.level} ${s.school.name}`)
}

const RARITIES = ['Common', 'Uncommon', 'Rare', 'Very Rare', 'Legendary', 'Artifact']
const items = []
const itemSections = sectionsOf(chapter['magic-items'])
for (const { title, body } of itemSections.slice(itemSections.findIndex((s) => /^Magic Items A/.test(s.title)) + 1)) {
  const line = /^_((Armor|Potion|Ring|Rod|Scroll|Staff|Wand|Weapon|Wondrous Item)\b.*)_/.exec(body)
  if (!line) {
    // Den Statblock gibt es schon bei den Monstern, dahinter geht der Text des Items weiter
    if (blocks[title]) items.at(-1).text += `\n\n${tidy(body.slice(body.search(/^\*\*CR\*\*/m)).replace(/^.+/, ''))}`
    else append(items.at(-1), title, body)
    continue
  }
  const rarity = RARITIES.filter((r) => new RegExp(`(?:, |or |\\) )${r}\\b`).test(line[1].replace(/\(Requires.*$/, '')))
  items.push({
    name: title,
    kind: line[2],
    rarity: rarity.length ? rarity : ['Varies'],
    ...(/Requires Attunement/i.test(line[1]) ? { attunement: true } : {}),
    line: line[1],
    text: tidy(body.slice(line[0].length)),
  })
}
check(items.length >= 250, `Only ${items.length} magic items`)

// ---------- Regeln ----------

/** Fasst ein Kapitel zu Einträgen zusammen. Überschriften unter depth bleiben im Text des Eintrags. */
function readRules(text, groupOf, depth = 2) {
  const entries = []
  let parent = ''
  for (const { level, title, body } of sectionsOf(text)) {
    if (level === 1) continue
    if (level === 2) parent = title
    if (level <= depth) entries.push({ name: title, group: groupOf(parent), parent, text: tidy(body) })
    else append(entries.at(-1), title, body)
  }
  return entries.filter((e) => e.text.trim())
}

const GROUP_OF_TAG = {
  Condition: 'Conditions', Action: 'Actions', Hazard: 'Hazards', 'Area of Effect': 'Areas of effect', Attitude: 'Glossary',
}
const definitions = sectionsOf(chapter['rules-glossary'])
const glossary = definitions.slice(definitions.findIndex((s) => s.title === 'Rules Definitions') + 1).map(({ title, body }) => {
  const [, name, tag] = /^(.+?)(?: \[(.+)\])?$/.exec(title)
  check(body, `Glossary entry ${title} is empty`)
  check(!tag || GROUP_OF_TAG[tag], `Unknown tag ${tag}`)
  return { name, group: tag ? GROUP_OF_TAG[tag] : 'Glossary', text: tidy(body) }
})

/** Kapitel der Toolbox, deren Abschnitte man einzeln nachschlägt */
const HAZARDS = {
  'Curses and Magical Contagions': 'Curses and contagions', 'Environmental Effects': 'Environment',
  'Fear and Mental Stress': 'Fear and stress', Poison: 'Poisons', Traps: 'Traps',
}
/** Darunter steht jedes Beispiel für sich, z. B. "Hidden Pit" */
const EXAMPLES = ['Example Traps', 'Sample Poisons', 'Example Contagions']
function readHazards() {
  const entries = []
  let parent = ''
  let examples = false
  for (const { level, title, body } of sectionsOf(chapter['gameplay-toolbox'])) {
    if (level === 2) parent = title
    if (!HAZARDS[parent]) continue
    if (EXAMPLES.includes(title)) examples = true
    else if (level <= 3) examples = false
    if (level <= 3 || examples) entries.push({ name: title, group: HAZARDS[parent], text: tidy(body) })
    else append(entries.at(-1), title, body)
  }
  return entries.filter((e) => e.text.trim() && !EXAMPLES.includes(e.name))
}

/** Steht bei jeder Klasse und sagt ohne das Kapitel über die Charaktererschaffung nichts */
const EMPTY_FEATURE = /^(?:Ability Score Improvement|\w+ Subclass)$/
/** Auswahl zu einer Fähigkeit, steht in der Quelle als eigener Abschnitt weiter hinten */
const OPTIONS_OF = { 'Metamagic Options': 'Metamagic', 'Eldritch Invocation Options': 'Eldritch Invocations' }

/** Jede Fähigkeit jeder Klasse. Was eine Klasse auf mehreren Levels bekommt, steht zusammen unter dem ersten. */
function readFeatures() {
  const entries = []
  let role = ''
  let subclass
  /** Eintrag, zu dem die folgenden Abschnitte gehören; null = nichts davon übernehmen */
  let open = null
  for (const { level, title, body } of sectionsOf(chapter.classes)) {
    if (level === 2) role = title
    const feature = level === 4 && /^Level (\d+): (.+)$/.exec(title)
    if (level <= 3) {
      subclass = /^\w+ Subclass: (.+)$/.exec(title)?.[1]
      open = entries.find((e) => e.role === role && e.name === OPTIONS_OF[title]) ?? null
      if (open) open.text += `\n\n${tidy(body)}`
    } else if (feature) {
      const [, from, name] = feature
      const known = entries.find((e) => e.role === role && e.name === name)
      open = null
      if (EMPTY_FEATURE.test(name)) continue
      if (known) append(known, `Level ${from}`, body)
      else entries.push({ name, group: `${role} features`, role, level: Number(from), subclass, text: tidy(body) })
      open = known ?? entries.at(-1)
    } else if (open) append(open, title, body)
  }
  return entries
}
const features = readFeatures()
check(new Set(features.map((f) => f.role)).size === 12, 'Not every class has features')

const until = (text, heading) => text.slice(0, text.search(heading)).trim()
const tableUnder = (title) => new RegExp(`^\\*\\*${title}\\*\\*\\n+((?:\\|.*\\n?)+)`, 'm')
/** Was eigene Einträge hat, steht nicht noch einmal in den Regeln */
const equipmentText = ['Weapons', 'Armor', 'Adventuring Gear'].reduce((text, title) => text.replace(tableUnder(title), ''), chapter.equipment)

const allRules = [
  ...glossary,
  ...readRules(chapter['playing-the-game'], (parent) => (['Exploration', 'Combat', 'Damage and Healing'].includes(parent) ? parent : 'The basics'), 3),
  ...readRules(until(chapter.spells, /^## Spell Descriptions/m), () => 'Spellcasting'),
  ...readRules(chapter['gameplay-toolbox'], (parent) => (parent === 'Travel Pace' ? 'Exploration' : 'Running the game'))
    .filter((e) => !HAZARDS[e.parent] && e.parent !== 'Creating a Background'),
  ...readRules(chapter.monsters, () => 'Running the game'),
  ...readHazards(),
  ...readRules(equipmentText, () => 'Equipment').filter((e) => e.name !== 'Adventuring Gear')
    .map((e) => (e.name === 'Tools' ? { ...e, text: until(e.text, /^### Artisan's Tools/m) } : e)),
  ...readRules(until(chapter['magic-items'], /^## Magic Items A/m), () => 'Magic items'),
  // zuletzt, damit die Regeln davor ihren Namen ohne Zusatz behalten
  ...features,
]
/** Der Name ist zugleich der Schlüssel. Kommt er noch einmal vor, steht der Bereich dahinter. */
const taken = new Set()
const rules = allRules.map(({ name, group, text }) => {
  const unique = taken.has(name) ? `${name} (${group === name ? 'overview' : group})` : name
  check(!taken.has(unique), `Two rules are called ${unique}`)
  taken.add(unique)
  return { name: unique, group, text: text.trim() }
})

// ---------- Ausrüstung ----------

/** Zeilen der Tabelle unter diesem Titel, mit der Zwischenüberschrift, unter der sie stehen */
function tableOf(title) {
  const text = tableUnder(title).exec(chapter.equipment)?.[1]
  if (!text) throw new Error(`No table ${title}`)
  const [header, ...rows] = text.trim().split('\n').filter((line) => !/^\| --- /.test(line))
    .map((line) => line.slice(2, -2).split(' | ').map((cell) => cell.replace(/^[_*]+|[_*]+$/g, '').trim()))
  let heading = ''
  return rows.flatMap((cells) => {
    if (cells.length > 1) return [{ heading, ...Object.fromEntries(header.map((column, i) => [column, cells[i]])) }]
    heading = cells[0]
    return []
  })
}

const gear = [
  ...tableOf('Weapons').map((r) => ({
    name: r.Name, group: r.heading, cost: r.Cost, weight: r.Weight,
    text: `**Damage:** ${r.Damage}\n**Properties:** ${r.Properties}\n**Mastery:** ${r.Mastery}`,
  })),
  ...tableOf('Armor').map((r) => {
    const [, group, time] = /^(.+?)(?: \((.+)\))?$/.exec(r.heading)
    return {
      name: r.Armor, group, cost: r.Cost, weight: r.Weight,
      text: [
        `**Armor Class:** ${r['Armor Class (AC)']}`, `**Strength:** ${r.Strength}`, `**Stealth:** ${r.Stealth}`,
        ...(time ? [`**Time:** ${time}`] : []),
      ].join('\n'),
    }
  }),
]
for (const { title, body } of sectionsOf(chapter.equipment).filter((s) => /^(Artisan's|Other) Tools$/.test(s.title))) {
  for (const [, name, cost, text] of body.matchAll(/^\*\*(.+) \((.+)\)\*\*\n+((?:\*\*[A-Z]\w+:\*\* .+\n?)+)/gm)) {
    gear.push({
      name, group: title, cost, weight: /\*\*Weight:\*\* (.+)/.exec(text)[1],
      text: text.replace(/ \*\*Weight:\*\* .+/, '').trim(),
    })
  }
}
const weights = new Map(tableOf('Adventuring Gear').map((r) => [r.Item, r.Weight]))
const gearSections = sectionsOf(equipmentText)
for (const { level, title, body } of gearSections.slice(gearSections.findIndex((s) => s.title === 'Adventuring Gear') + 1)) {
  if (level < 4) break
  const [, name, cost] = /^(.+?) \((.+)\)$/.exec(title) ?? [null, title, '']
  gear.push({ name, group: 'Adventuring gear', cost, weight: weights.get(name) ?? '', text: tidy(body) })
}
for (const e of gear) check(e.name && e.group && e.cost && e.text && !e.text.includes('undefined'), `Incomplete gear: ${JSON.stringify(e)}`)

// ---------- Namen für Suche und Verweise ----------

/** Immer geladen, deshalb nur Name und eine kurze Angabe dazu */
const index = {
  spells: spells.map((s) => [s.name, s.level ? `Level ${s.level} ${s.school}` : `${s.school} cantrip`]),
  items: items.map((x) => [x.name, `${x.kind}, ${x.rarity.join(' / ')}`]),
  gear: gear.map((g) => [g.name, g.group]),
  rules: rules.map((r) => [r.name, r.group]),
  // Dieselben Einträge stehen auch unter rules, am Ende und in derselben Reihenfolge
  features: features.map((f, i) => [
    rules[rules.length - features.length + i].name, f.role.toLowerCase(), f.level, ...(f.subclass ? [f.subclass] : []),
  ]),
}

// ---------- Schreiben ----------

if (problems.length) {
  console.error(problems.join('\n'))
  throw new Error(`${problems.length} problems, nothing written`)
}
/** Ein Eintrag pro Zeile, damit man Änderungen im Diff erkennt */
const lines = (list) => `[\n${list.map((x) => JSON.stringify(x)).join(',\n')}\n]\n`
const write = (path, text) => writeFile(new URL(`../src/data/${path}`, import.meta.url), text)
await mkdir(new URL('../src/data/srd/', import.meta.url), { recursive: true })
await Promise.all([
  write('monsters.json', lines(monsters)),
  write('srd/statblocks.json', `{\n${Object.entries(blocks).map(([name, b]) => `${JSON.stringify(name)}:${JSON.stringify(b)}`).join(',\n')}\n}\n`),
  write('srd/spells.json', lines(spells)),
  write('srd/items.json', lines(items)),
  write('srd/gear.json', lines(gear)),
  write('srd/rules.json', lines(rules)),
  write('srd-index.json', `{\n${Object.entries(index).map(([key, list]) => `"${key}":${lines(list).trim()}`).join(',\n')}\n}\n`),
])
console.log(`${monsters.length} monsters, ${spells.length} spells, ${items.length} magic items, ${gear.length} gear, ${rules.length} rules, ${features.length} of them class features`)
