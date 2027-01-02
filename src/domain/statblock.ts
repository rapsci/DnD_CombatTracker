import { xpForCr } from './challenge'
import type { Monster } from './monsters'
import { ABILITIES, modifierOf, SRD_INDEX, type StatBlock } from './srd'
import { CHALLENGE_RATINGS, CREATURE_TYPES, type ChallengeRating } from './types'

/**
 * Liest einen eingefügten Stat Block, z. B. aus D&D Beyond oder einem PDF, im Aufbau von 2024 oder von 2014. Der Text
 * kommt ohne Auszeichnung und mit beliebigen Umbrüchen an.
 */
export interface ParsedMonster {
  /** fehlende Zahlen sind 0, ein fehlender Name ist leer */
  monster: Monster
  /** was fehlt oder nicht erkannt wurde, für den DM */
  problems: string[]
}

const SIZE = /^(?:Tiny|Small|Medium|Large|Huge|Gargantuan)\b/i
const SECTIONS = [
  'Traits', 'Actions', 'Bonus Actions', 'Reactions', 'Legendary Actions', 'Mythic Actions', 'Lair Actions', 'Regional Effects',
]
/** Beschriftungen im Kopf und wie sie auf der Karte heißen. Längere zuerst, damit "Damage Immunities" nicht zerfällt. */
const LABELS: Record<string, string> = {
  'Armor Class': 'AC', AC: 'AC', 'Roll Initiative': 'Initiative', Initiative: 'Initiative', 'Hit Points': 'HP', HP: 'HP',
  Speed: 'Speed', 'Saving Throws': 'Saves', Skills: 'Skills', 'Damage Vulnerabilities': 'Vulnerabilities',
  Vulnerabilities: 'Vulnerabilities', 'Damage Resistances': 'Resistances', Resistances: 'Resistances',
  'Damage Immunities': 'Immunities', 'Condition Immunities': 'Condition Immunities', Immunities: 'Immunities', Gear: 'Gear',
  Senses: 'Senses', Languages: 'Languages', 'Challenge Rating': 'CR', Challenge: 'CR', CR: 'CR', 'Proficiency Bonus': 'PB',
}
const LABEL = new RegExp(`(?:^|\\s)(${Object.keys(LABELS).sort((a, b) => b.length - a.length).join('|')})(?::|(?=\\s)|$)`, 'g')
const DETAILS = ['Skills', 'Vulnerabilities', 'Resistances', 'Immunities', 'Gear', 'Senses', 'Languages', 'CR']
/** Danach steht bei D&D Beyond nur noch, was nicht zur Karte gehört */
const AFTERWARDS = /^(?:Monster Tags|Environment|Habitat|Treasure|Source):/i

const number = (text: string) => Number(text.replace(/[−–]/, '-').replace(/[, ]/g, ''))
/** Manche Seiten trennen Tausender mit Leerzeichen: "XP 10 000" */
const XP = /XP:? ?(\d{1,3}(?: \d{3})+(?!\d)|[\d,]+)|((?<=\()\d{1,3}(?: \d{3})+|[\d,]+) ?XP/

const normalized = (text: string) =>
  text.replace(/\r/g, '').replace(/[\u200b-\u200d\ufeff\u00ad]/g, '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
    .replace(/\*\*|__/g, '').split('\n').map((line) => line.replace(/\s+/g, ' ').trim()).filter(Boolean)

const headingOf = (line: string) => SECTIONS.find((name) => name.toLowerCase() === line.replace(/:$/, '').toLowerCase())

const SMALL_WORDS = ['a', 'an', 'and', 'as', 'at', 'by', 'for', 'from', 'in', 'into', 'of', 'on', 'or', 'the', 'to', 'with']

/** "Fire Breath (Recharge 5–6). The dragon ..." -> Name und Text; undefined, wenn die Zeile keinen Eintrag beginnt */
function entryOf(line: string): [name: string, text: string] | undefined {
  const m = /^([A-Z][^.:!?()]{0,60}(?:\([^)]*\))?)\.(?: (.*))?$/.exec(line)
  const words = m?.[1].replace(/\(.*$/, '').trim().split(' ')
  if (!m || !words || words.length > 8) return undefined
  return words.every((word) => /^[A-Z0-9+]/.test(word) || SMALL_WORDS.includes(word)) ? [m[1].trim(), m[2] ?? ''] : undefined
}

const SPELL_LIST = /^(?:At Will|\d+\/Day(?: Each)?|Cantrips?\b[^:]*|\d(?:st|nd|rd|th)[- ][Ll]evel\b[^:]*):/i
/** Auch im neuen Aufbau endet jede Zeile einer Zauberliste ohne Punkt */
const endsSentence = (line: string) => /[.:!?)"]$/.test(line)
const continues = (previous: string, line: string) =>
  !SPELL_LIST.test(line) && (/^[a-z(]/.test(line) || (!endsSentence(previous) && !SPELL_LIST.test(previous)) ||
    (SPELL_LIST.test(previous) && /,$/.test(previous)))

const ROLLS = /(?<![\w_])((?:Melee|Ranged|Melee or Ranged) (?:Weapon |Spell )?Attack(?: Roll)?|(?:Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) Saving Throw|(?:First |Second )?Failure|Subsequent Failures|Failure by \d+ or More|Success|Failure or Success|Hit or Miss|Hit|Miss|Trigger|Response(?:—[^:]+)?):/g
const SPELLS = new RegExp(
  `(?<![\\w_])(${SRD_INDEX.spells.map(([name]) => name).sort((a, b) => b.length - a.length).join('|')})(?![\\w_]| Speed)`, 'g',
)

/** Setzt kursiv und fett, was auf gedruckten Karten so steht. Kursive Zauber werden dadurch zu Verweisen. */
function marked(text: string): string {
  return text.split('\n').map((line) => {
    const list = SPELL_LIST.exec(line)?.[0]
    const rest = list ? line.slice(list.length) : line
    const isList = list !== undefined || /\bspell save DC\b/.test(rest)
    const spells = rest.replace(SPELLS, (name, _, at: number) => {
      // Viele Zauber heißen wie gewöhnliche Wörter (Light, Shield, Command), deshalb muss der Satz vom Zaubern handeln
      const casts = /\bcast(?:s|ing)?\b[^.]*$/.test(rest.slice(0, at)) || /^(?: spell| is cast)\b/.test(rest.slice(at + name.length))
      return isList || casts ? `_${name}_` : name
    })
    return `${list ? `**${list}**` : ''}${spells.replace(ROLLS, '_$1:_')}`
  }).join('\n')
}

function readSections(lines: string[]): StatBlock['sections'] {
  const sections: StatBlock['sections'] = []
  let section: StatBlock['sections'][number] | undefined
  /** Zeile davor im selben Abschnitt, leer am Anfang */
  let previous = ''
  /** Zauberlisten enden ohne Punkt, auch wenn sie über mehrere Zeilen gehen */
  let inList = false
  for (const line of lines) {
    const heading = headingOf(line)
    // 2014 stehen die Traits ohne Überschrift direkt unter dem Kopf
    if (heading || !section) {
      const title = heading ?? 'Traits'
      section = sections.find((s) => s.name === title)
      if (!section) sections.push((section = { name: title, entries: [] }))
      previous = ''
      inList = false
      if (heading) continue
    }
    const entry: [string, string] | undefined = !previous || endsSentence(previous) || inList ? entryOf(line) : undefined
    const last = section.entries[section.entries.length - 1]
    const joined = (text: string) => `${text}${!text ? '' : continues(previous, line) ? ' ' : '\n'}${line}`
    if (entry) section.entries.push(entry)
    else if (last) last[1] = joined(last[1])
    else section.intro = joined(section.intro ?? '')
    inList = !entry && (inList || SPELL_LIST.test(line))
    previous = line
  }
  return sections.filter((s) => s.entries.length || s.intro)
    .map((s) => ({ ...s, entries: s.entries.map(([name, text]) => [name, marked(text)]) }))
}

/** Werte der Beschriftungen im Kopf */
function readLabels(head: string): Map<string, string> {
  const found = [...head.matchAll(LABEL)]
  const values = new Map<string, string>()
  found.forEach((m, i) => {
    const text = head.slice(m.index + m[0].length, found[i + 1]?.index).replace(/^:/, '').trim()
    const label = LABELS[m[1]]
    if (text && !values.has(label)) values.set(label, text)
  })
  return values
}

const SIGNED = '[+−–-]?\\d+'
/** Attribute untereinander oder nebeneinander. used = was davon im Kopf gelesen wurde */
function readAbilities(head: string): { found: ([number, number] | undefined)[]; rest: string } {
  // 2014 im PDF: erst die sechs Namen, dann die sechs Werte
  const wide = new RegExp(`STR\\s+DEX\\s+CON\\s+INT\\s+WIS\\s+CHA\\s+((?:\\d+\\s*\\(\\s*${SIGNED}\\s*\\)\\s*){6})`, 'i').exec(head)
  if (wide) {
    const scores = [...wide[1].matchAll(/(\d+)\s*\(/g)].map((m) => Number(m[1]))
    return { found: scores.map((score) => [score, modifierOf(score)]), rest: head.replace(wide[0], ' ') }
  }
  let rest = head.replace(/\bMod(?:ifier)?\s+Save\b/gi, ' ')
  const names = ['Strength', 'Dexterity', 'Constitution', 'Intelligence', 'Wisdom', 'Charisma']
  const found = ABILITIES.map((key, i): [number, number] | undefined => {
    const m = new RegExp(`(?<![\\w])(?:${key}|${names[i]})\\s*:?\\s*(\\d+)\\s*(?:\\(\\s*${SIGNED}\\s*\\)|(${SIGNED})(?:\\s+(${SIGNED}))?)?`, 'i').exec(rest)
    if (!m) return undefined
    rest = rest.replace(m[0], ' ')
    const score = Number(m[1])
    return [score, m[3] === undefined ? modifierOf(score) : number(m[3])]
  })
  return { found, rest }
}

const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`)

/** Die Karte als reiner Text, so wie man sie kopieren würde. parseStatBlock liest daraus wieder dieselbe Karte. */
export const statBlockText = (name: string, b: StatBlock): string => [
  name, b.line, `AC ${b.ac} Initiative ${b.initiative}`, `HP ${b.hp}`, `Speed ${b.speed}`,
  ...b.abilities.map(([score, save], i) => `${ABILITIES[i]} ${score} ${signed(modifierOf(score))} ${signed(save)}`),
  ...b.details.map(([label, text]) => `${label} ${text}`),
  ...b.sections.flatMap((s) => [s.name, s.intro ?? '', ...s.entries.map(([title, text]) => `${title}. ${text}`)]),
].map((line) => line.replace(/\*\*|_/g, '').trim()).filter(Boolean).join('\n')

export function parseStatBlock(text: string): ParsedMonster {
  const problems: string[] = []
  let lines = normalized(text)
  const end = lines.findIndex((line, i) => i > 3 && AFTERWARDS.test(line))
  if (end !== -1) lines = lines.slice(0, end)

  // Der Name steht über der Zeile mit Größe und Typ. Davor kann beim Kopieren noch etwas anderes stehen.
  const typeAt = lines.findIndex((line) => SIZE.test(line) && /,|\b(?:swarm|any)\b/i.test(line))
  const name = lines[typeAt === -1 ? 0 : typeAt - 1] ?? ''
  const line = typeAt === -1 ? '' : lines[typeAt]
  const body = lines.slice(typeAt === -1 ? 1 : typeAt + 1)

  const firstHeading = body.findIndex((l) => headingOf(l) !== undefined)
  const limit = firstHeading === -1 ? body.length : firstHeading
  const lastLabel = body.slice(0, limit)
    .reduce((at, l, i) => (/^(?:Senses|Languages|CR|Challenge|Proficiency Bonus)\b/.test(l) ? i : at), -1)
  // Der Wert steht beim Kopieren manchmal erst in der nächsten Zeile, oder die Klammer dahinter ist umbrochen
  const unfinished = lastLabel !== -1 &&
    (new RegExp(LABEL.source + '$').test(body[lastLabel]) || /\([^)]*$/.test(body[lastLabel]))
  const split = lastLabel === -1 ? limit : lastLabel + (unfinished ? 2 : 1)

  const { found, rest } = readAbilities(body.slice(0, split).join(' \n ').replace(/\s*\n\s*/g, ' '))
  const labels = readLabels(rest)
  // 2014 stehen nur die geübten Saves da, in einer eigenen Zeile
  for (const [, key, bonus] of (labels.get('Saves') ?? '').matchAll(/\b(Str|Dex|Con|Int|Wis|Cha)\w*\s+([+−–-]?\d+)/gi)) {
    const ability = found[ABILITIES.findIndex((a) => a === key.toUpperCase())]
    if (ability) ability[1] = number(bonus)
  }
  const immunities = [labels.get('Immunities'), labels.get('Condition Immunities')].filter(Boolean).join('; ')
  if (immunities) labels.set('Immunities', immunities)

  const missing = ABILITIES.filter((_, i) => !found[i])
  const abilities = found.map((a) => a ?? [10, 0]) as StatBlock['abilities']
  const dexterity = modifierOf(abilities[1][0])
  const initiative = labels.get('Initiative') ?? `${signed(dexterity)} (${10 + dexterity})`
  const challenge = labels.get('CR') ?? ''
  const proficiency = labels.get('PB')
  const sections = readSections(body.slice(split))
  const details = DETAILS.flatMap((label): [string, string][] => {
    const value = labels.get(label)
    if (!value) return []
    return [[label, label === 'CR' && proficiency && !/PB/.test(value) ? `${value}; PB ${proficiency}` : value]]
  })

  const ac = parseInt(labels.get('AC') ?? '')
  const hp = number(/^\d{1,3}(?: \d{3})+(?!\d)|^[\d,]+/.exec(labels.get('HP') ?? '')?.[0] ?? '0')
  const type = CREATURE_TYPES.find((t) => new RegExp(`\\b${t}`, 'i').test(line))
    ?? (/\bmonstrosit/i.test(line) ? 'monstrosity' : undefined)
  const rating = challenge.split(/[\s(]/)[0].replace('½', '1/2').replace('¼', '1/4').replace('⅛', '1/8')
  const cr = (CHALLENGE_RATINGS as readonly string[]).includes(rating) ? (rating as ChallengeRating) : undefined
  const xp = XP.exec(challenge)
  const points = xp ? number(xp[1] ?? xp[2]) : undefined
  const everything = sections.flatMap((s) => [s.intro ?? '', ...s.entries.map(([title]) => title)]).join('\n')
  const resistance = /Legendary Resistance \((\d+)\/Day/i.exec(everything)?.[1]
  const uses = /Legendary Action Uses: (\d+)|can take (\d+) legendary actions/i.exec(everything)
  const legendary = {
    ...(resistance ? { resistance: Number(resistance) } : {}), ...(uses ? { actions: Number(uses[1] ?? uses[2]) } : {}),
  }

  if (!name) problems.push('No name found.')
  if (typeAt === -1) problems.push('No line with size and type found, e.g. "Large Aberration, Lawful Evil".')
  else if (!type) problems.push('The creature type is unknown.')
  if (!ac) problems.push('No AC found.')
  if (!hp) problems.push('No HP found.')
  if (missing.length) problems.push(`No ability scores found for ${missing.join(', ')}. They show as 10.`)
  if (!cr) problems.push('No Challenge Rating found.')
  if (!sections.some((s) => s.name !== 'Traits')) problems.push('No actions found.')
  const empty = sections.flatMap((s) => s.entries).filter(([, text]) => !text.trim()).map(([title]) => title)
  if (empty.length) problems.push(`No description for ${empty.join(', ')}. Your source may only list the names.`)
  const unread = sections.find((s) => s.name === 'Traits' && s.intro)?.intro
  if (unread) problems.push(`Not sure where this belongs, it is under Traits: "${unread.slice(0, 80)}${unread.length > 80 ? '…' : ''}"`)

  return {
    monster: {
      name, hp: hp || 0, ac: ac || 0, init: number(/[+−–-]?\d+/.exec(initiative)?.[0] ?? '0'),
      ...(type ? { type } : {}), ...(cr ? { cr } : {}),
      ...(points !== undefined && cr && points !== xpForCr(cr) ? { xp: points } : {}),
      ...(Object.keys(legendary).length ? { legendary } : {}),
      stats: {
        line, ac: labels.get('AC') ?? '', initiative, hp: labels.get('HP') ?? '', speed: labels.get('Speed') ?? '', abilities,
        details, sections,
      },
    },
    problems,
  }
}
