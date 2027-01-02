import { CLASSES, PREPARED, RECOVERY, standardUses, type StandardUse } from './classes'
import { ABILITIES, CLASS_FEATURES, modifierOf, type Ability, type Ref } from './srd'
import type { OwnUse, PartyMember, PassiveScores, Sheet } from './types'

export const SKILLS = [
  ['Acrobatics', 'DEX'], ['Animal Handling', 'WIS'], ['Arcana', 'INT'], ['Athletics', 'STR'], ['Deception', 'CHA'],
  ['History', 'INT'], ['Insight', 'WIS'], ['Intimidation', 'CHA'], ['Investigation', 'INT'], ['Medicine', 'WIS'],
  ['Nature', 'INT'], ['Perception', 'WIS'], ['Performance', 'CHA'], ['Persuasion', 'CHA'], ['Religion', 'INT'],
  ['Sleight of Hand', 'DEX'], ['Stealth', 'DEX'], ['Survival', 'WIS'],
] as const
export type Skill = (typeof SKILLS)[number][0]

/** Ohne Level gilt Level 1 */
export const proficiencyOf = ({ level = 1 }: Pick<PartyMember, 'level'>): number => 2 + Math.floor((level - 1) / 4)

/** Kleinster Wert mit diesem Modifikator */
export const scoreFor = (modifier: number) => 10 + 2 * modifier

/** undefined = Ability Scores nicht eingetragen */
export function modOf({ sheet }: PartyMember, ability: Ability): number | undefined {
  const score = sheet?.abilities?.[ABILITIES.indexOf(ability)]
  return score === undefined ? undefined : modifierOf(score)
}

/** Ohne eigene Angabe gelten die Saves der Klasse */
export const savesOf = (m: PartyMember): Ability[] => m.sheet?.saves ?? (m.class ? CLASSES[m.class].saves : [])

export function saveOf(m: PartyMember, ability: Ability): number | undefined {
  const mod = modOf(m, ability)
  return mod === undefined ? undefined : mod + (savesOf(m).includes(ability) ? proficiencyOf(m) : 0)
}

export function skillOf(m: PartyMember, skill: Skill): number | undefined {
  const mod = modOf(m, SKILLS.find(([name]) => name === skill)![1])
  if (mod === undefined) return undefined
  const known = m.sheet?.skills?.find((s) => s.name === skill)
  const bonus = proficiencyOf(m)
  // Jack of All Trades: ein Barde kann ab Level 2 alles ein wenig
  const untrained = m.class === 'bard' && (m.level ?? 1) >= 2 ? Math.floor(bonus / 2) : 0
  return mod + (known ? bonus * (known.expertise ? 2 : 1) : untrained)
}

/** Solange nichts eingetragen ist, sind alle sechs Durchschnitt (+0), eingetragen als Modifikatoren */
export const withAbilities = (m: PartyMember): PartyMember =>
  m.sheet?.abilities ? m : editSheet(m, { abilities: ABILITIES.map(() => 10), byModifier: true })

/** Ändert den Modifikator um 1, oder den Score, wenn der eingetragen ist. An der Grenze bleibt es derselbe Charakter. */
export function stepAbility(m: PartyMember, ability: Ability, by: 1 | -1): PartyMember {
  const { abilities, byModifier } = withAbilities(m).sheet!
  const i = ABILITIES.indexOf(ability)
  const old = abilities![i]
  const next = byModifier ? scoreFor(modifierOf(old) + by) : old + by
  // −5 bis +10. Der kleinste Score ist 1, scoreFor(−5) wäre 0
  if (byModifier ? modifierOf(next) < -5 || modifierOf(next) > 10 : next < 1 || next > 30) return m
  return editSheet(m, { abilities: abilities!.map((s, k) => (k === i ? next : s)), byModifier })
}

/** Solange die Saves der Klasse entsprechen, steht nichts im Bogen. Dann gelten nach einem Wechsel die der neuen. */
export function toggleSave(m: PartyMember, ability: Ability): PartyMember {
  const old = savesOf(m)
  const saves = old.includes(ability) ? old.filter((a) => a !== ability) : [...old, ability]
  const standard = savesOf({ ...m, sheet: undefined })
  const isStandard = saves.length === standard.length && saves.every((a) => standard.includes(a))
  return editSheet(withAbilities(m), { saves: isStandard ? undefined : saves })
}

/** Von "nicht geübt" über "geübt" zu Expertise und zurück */
export function cycleSkill(m: PartyMember, name: Skill): PartyMember {
  const skills = m.sheet?.skills ?? []
  const known = skills.find((s) => s.name === name)
  const others = skills.filter((s) => s.name !== name)
  return editSheet(withAbilities(m), {
    skills: !known ? [...others, { name }] : known.expertise ? others : [...others, { name, expertise: true }],
  })
}

const PASSIVE: Record<keyof PassiveScores, Skill> = {
  perception: 'Perception', insight: 'Insight', investigation: 'Investigation',
}

/** Aus dem Bogen berechnet, steigt also mit dem Level; undefined = Ability Scores fehlen */
export function computedPassive(m: PartyMember, key: keyof PassiveScores): number | undefined {
  const skill = skillOf(m, PASSIVE[key])
  return skill === undefined ? undefined : 10 + skill
}

export function computedSpellDc(m: PartyMember): number | undefined {
  const casting = m.class && CLASSES[m.class].casting
  const mod = casting && modOf(m, casting)
  return mod === undefined ? undefined : 8 + proficiencyOf(m) + mod
}

/** Was der DM selbst einträgt, geht vor */
export const passiveOf = (m: PartyMember, key: keyof PassiveScores) => m.passive?.[key] ?? computedPassive(m, key)
export const spellDcOf = (m: PartyMember) => m.spellDc ?? computedSpellDc(m)

export interface Use extends StandardUse {
  used: number
  /** Anzahl der Klasse; fehlt = ein eigener Token */
  standard?: number
}

const usedOf = (m: PartyMember, name: string, max: number) =>
  Math.min(max, m.sheet?.spent?.find((s) => s.name === name)?.used ?? 0)

const isSame = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()

/**
 * Alle Tokens eines Charakters. Die Anzahl kommt aus Klasse und Level und steigt von selbst mit, gespeichert ist nur das
 * Verbrauchte. Eigene Angaben mit demselben Namen ersetzen sie, auch durch 0.
 */
export function usesOf(m: PartyMember): Use[] {
  const own = (m.sheet?.uses ?? []).filter((u, i, all) => all.findIndex((o) => isSame(o.name, u.name)) === i)
  const standard = m.class && m.level ? standardUses(m.class, m.level, (a) => modOf(m, a) ?? 0) : []
  return [
    ...standard.map((s): Use => {
      const max = own.find((o) => isSame(o.name, s.name))?.max ?? s.max
      return { ...s, max, used: usedOf(m, s.name, max), standard: s.max }
    }),
    ...own.filter((o) => !standard.some((s) => isSame(s.name, o.name)))
      .map((o): Use => ({ ...o, used: usedOf(m, o.name, o.max) })),
  ]
}

const DICE = 'Hit Point Dice'

/** So viele wie Level. null = Level fehlt, oder ein Short rest heilt eine feste Zahl und niemand würfelt */
export const hitDiceOf = (m: PartyMember): (Use & { die?: number }) | null =>
  m.level && !m.sheet?.restHp ? { name: DICE, max: m.level, used: usedOf(m, DICE, m.level), ...(m.class ? { die: CLASSES[m.class].die } : {}) } : null

/** Ändert den Bogen. Leere Felder fallen weg, ein leerer Bogen auch. */
export function editSheet(m: PartyMember, changes: Partial<Sheet>): PartyMember {
  const { sheet, ...rest } = m
  const entries = Object.entries({ ...sheet, ...changes })
    .filter(([key, v]) => v !== undefined && v !== '' && (!Array.isArray(v) || v.length > 0 || key === 'saves'))
  return entries.length ? { ...rest, sheet: Object.fromEntries(entries) } : rest
}

/** Ändert sich nichts, bleibt es derselbe Charakter. */
export function setUsed(m: PartyMember, name: string, used: number): PartyMember {
  const use = name === DICE ? hitDiceOf(m) : usesOf(m).find((u) => u.name === name)
  const next = use && Math.max(0, Math.min(use.max, used))
  if (!use || next === null || next === use.used) return m
  const others = (m.sheet?.spent ?? []).filter((s) => s.name !== name)
  return editSheet(m, { spent: next ? [...others, { name, used: next! }] : others })
}

export const spendDice = (m: PartyMember, count: number): PartyMember =>
  count > 0 ? setUsed(m, DICE, (hitDiceOf(m)?.used ?? 0) + count) : m

/** Was ein Short rest zurückbringt; leer = nichts */
export const shortRefills = (m: PartyMember): Use[] => usesOf(m).filter((u) => u.short && u.used > 0)

export const refillShort = (m: PartyMember): PartyMember =>
  shortRefills(m).reduce((acc, u) => setUsed(acc, u.name, u.short === 'all' ? 0 : u.used - 1), m)

/** Diese Tokens heißen anders als die Fähigkeit, die sie erklärt */
const EXPLAINED_BY = [['Focus Points', "Monk's Focus"], ['Sorcery Points', 'Font of Magic']]

/** Was die Regel zu einem Token sagt; undefined = ein eigener, dazu steht nichts im SRD */
export function ruleOf(m: PartyMember, name: string): Ref | undefined {
  if (name === DICE) return { kind: 'rule', name: DICE }
  const title = /^Level \d slots$/.test(name) ? 'Spellcasting'
    : EXPLAINED_BY.find(([token]) => token === name)?.[1] ?? name.replace(/ slots$| \(level \d\)$/, '')
  const rule = CLASS_FEATURES.find((f) => f.role === m.class && isSame(f.name, title))?.rule
  return rule === undefined ? undefined : { kind: 'rule', name: rule }
}

/** Was die Klasse bis zu diesem Level kann. Subklassen wählt der Spieler, sie gehören nicht dazu. */
export const classFeaturesOf = (m: PartyMember) =>
  CLASS_FEATURES.filter((f) => f.role === m.class && !f.subclass && f.level <= (m.level ?? 0))

/** Vorbereitete Zauber ab Grad 1. max fehlt = die Klasse zaubert nicht oder das Level fehlt */
export const preparedOf = (m: PartyMember): { count: number; max?: number } => ({
  count: m.sheet?.spells?.filter((s) => s.level > 0 && !s.unprepared).length ?? 0,
  max: m.class && m.level ? PREPARED[m.class]?.[m.level - 1] : undefined,
})

/**
 * Arcane Recovery des Wizards: Bei einem Short rest kommen Zauberplätze zurück, zusammen höchstens das halbe Level
 * (aufgerundet) und keiner ab Grad 6. null = schon benutzt, oder es fehlt keiner
 */
export function recoveryOf(m: PartyMember): { levels: number; slots: (Use & { slot: number })[] } | null {
  const uses = usesOf(m)
  const token = uses.find((u) => u.name === RECOVERY)
  const levels = Math.ceil((m.level ?? 0) / 2)
  const slots = uses.filter((u): u is Use & { slot: number } => !!u.slot && u.slot <= Math.min(5, levels) && u.used > 0)
  return m.class === 'wizard' && token && token.used < token.max && slots.length ? { levels, slots } : null
}

export interface Recovered {
  /** Name der Zauberplätze */
  name: string
  count: number
}

/** Level, die diese Zauberplätze zusammen kosten */
export const recoveryCost = (m: PartyMember, slots: Recovered[]): number =>
  slots.reduce((sum, { name, count }) => sum + count * (usesOf(m).find((u) => u.name === name)?.slot ?? 0), 0)

/** Holt die Zauberplätze zurück und verbraucht den Token. Zu viel verlangt ändert nichts. */
export function recover(m: PartyMember, slots: Recovered[]): PartyMember {
  const wanted = slots.filter((s) => s.count > 0)
  const recovery = recoveryOf(m)
  const allowed = recovery && recoveryCost(m, wanted) <= recovery.levels &&
    wanted.every((w) => recovery.slots.some((s) => s.name === w.name && w.count <= s.used))
  if (!wanted.length || !allowed) return m
  const token = usesOf(m).find((u) => u.name === RECOVERY)!
  return wanted.reduce(
    (acc, w) => setUsed(acc, w.name, recovery.slots.find((s) => s.name === w.name)!.used - w.count),
    setUsed(m, RECOVERY, token.used + 1),
  )
}

/** Alles, auch die Hit Point Dice */
export const refillLong = (m: PartyMember): PartyMember => (m.sheet?.spent ? editSheet(m, { spent: undefined }) : m)

export function toggleInspired({ inspired, ...m }: PartyMember): PartyMember {
  return inspired ? m : { ...m, inspired: true }
}

/** Gleicher Name ersetzt. null = es gilt wieder die Anzahl der Klasse, ein eigener Token verschwindet. */
export const setUse = (m: PartyMember, name: string, use: OwnUse | null): PartyMember =>
  editSheet(m, { uses: [...(m.sheet?.uses ?? []).filter((u) => !isSame(u.name, name)), ...(use ? [use] : [])] })

export interface Gain {
  name: string
  from: number
  to: number
  /** neuer Grad, nur bei Pact Magic */
  slot?: number
}

/** Welche Tokens ein Aufstieg bringt */
export function gainsAt(m: PartyMember, level: number): Gain[] {
  const before = usesOf(m)
  return usesOf({ ...m, level }).flatMap((u) => {
    const old = before.find((b) => b.name === u.name)
    const stronger = old && u.slot !== old.slot
    return old && old.max >= u.max && !stronger ? [] : [{ name: u.name, from: old?.max ?? 0, to: u.max, ...(stronger ? { slot: u.slot } : {}) }]
  })
}
