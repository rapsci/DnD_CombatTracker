import { applyExhaustion, fillDeathSaves, newAdventure, newGroup } from '../domain/adventures'
import { newEncounter } from '../domain/encounters'
import { MAX_LEVEL } from '../domain/levels'
import { COINS, MAX_AMOUNT } from '../domain/loot'
import { SKILLS } from '../domain/sheet'
import { ABILITIES } from '../domain/srd'
import {
  CHALLENGE_RATINGS, CLASS_NAMES, CREATURE_TYPES, type Adventure, type AppData, type Combat, type Encounter,
  type PartyMember, type Template,
} from '../domain/types'

// Die Schlüssel tragen noch den ersten Namen der App. Umbenannt wären alle gespeicherten Daten verloren.
export const STORAGE_KEY = 'dnd-combat-tracker'
export const BACKUP_KEY = 'dnd-combat-tracker-unreadable'
export const VERSION = 3

export const emptyData = (): AppData => ({ adventures: [], monsters: [] })

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const isStr = (v: unknown) => typeof v === 'string'
const isNum = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
const listOf = (v: unknown, check: (item: unknown) => boolean) => Array.isArray(v) && v.every(check)

const isOptional = (v: unknown, allowed: readonly unknown[]) => v === undefined || allowed.includes(v)

const isOptionalNum = (v: unknown) => v === undefined || isNum(v)
const isOptionalStr = (v: unknown) => v === undefined || isStr(v)

const isLegendary = (v: unknown) => isObj(v) && isOptionalNum(v.resistance) && isOptionalNum(v.actions)

const isCounter = (v: unknown) =>
  isObj(v) && isStr(v.name) && isNum(v.max) && isOptionalNum(v.used) && isOptional(v.eachTurn, [true]) &&
  isOptional(v.recharge, [1, 2, 3, 4, 5, 6]) && isOptional(v.due, [true])

const isTemplate = (v: unknown): v is Template & Obj =>
  isObj(v) && isStr(v.name) && (v.kind === 'pc' || v.kind === 'monster') &&
  isNum(v.maxHp) && isNum(v.ac) && isNum(v.initiativeBonus) &&
  isOptional(v.side, ['ally', 'enemy']) && isOptional(v.type, CREATURE_TYPES) && isOptional(v.class, CLASS_NAMES) &&
  isOptional(v.cr, CHALLENGE_RATINGS) && isOptionalNum(v.xp) &&
  isOptionalStr(v.basedOn) && isOptionalStr(v.note) && (v.counters === undefined || listOf(v.counters, isCounter))

const isPair = (v: unknown, first: (x: unknown) => boolean, second: (x: unknown) => boolean) =>
  Array.isArray(v) && v.length === 2 && first(v[0]) && second(v[1])

const isStatBlock = (v: unknown) =>
  isObj(v) && [v.line, v.ac, v.initiative, v.hp, v.speed].every(isStr) &&
  listOf(v.abilities, (a) => isPair(a, isNum, isNum)) && listOf(v.details, (d) => isPair(d, isStr, isStr)) &&
  listOf(v.sections, (s) =>
    isObj(s) && isStr(s.name) && isOptionalStr(s.intro) && listOf(s.entries, (e) => isPair(e, isStr, isStr)))

const isMonster = (v: unknown) =>
  isObj(v) && isStr(v.name) && isNum(v.hp) && isNum(v.ac) && isNum(v.init) && isOptional(v.type, CREATURE_TYPES) &&
  isOptional(v.cr, CHALLENGE_RATINGS) && isOptionalNum(v.xp) && isOptionalStr(v.basedOn) &&
  (v.legendary === undefined || isLegendary(v.legendary)) && (v.stats === undefined || isStatBlock(v.stats))

const isSave = (v: unknown) =>
  isObj(v) && ABILITIES.some((a) => a === v.ability) && isOptionalNum(v.dc) && isOptional(v.at, ['start'])

const isCondition = (v: unknown) =>
  isObj(v) && typeof v.name === 'string' && v.name.trim() !== '' &&
  isOptionalNum(v.rounds) && isOptionalNum(v.level) &&
  (v.by === undefined || isStr(v.by)) && isOptional(v.at, ['start']) && (v.heldBy === undefined || isStr(v.heldBy)) &&
  (v.save === undefined || isSave(v.save)) && isOptional(v.saveDue, [true])

const isDeathSaves = (v: unknown) => isObj(v) && isNum(v.successes) && isNum(v.failures)

const isCombatant = (v: unknown) =>
  isTemplate(v) && isStr(v.id) && (v.initiative === null || isNum(v.initiative)) &&
  isOptionalNum(v.roll) && (v.memberId === undefined || isStr(v.memberId)) &&
  isNum(v.hp) && isNum(v.tempHp) && listOf(v.conditions, isCondition) &&
  isDeathSaves(v.deathSaves) && isOptional(v.reacted, [true]) &&
  (v.concentrationDcs === undefined || listOf(v.concentrationDcs, isNum))

const isDefeated = (v: unknown) =>
  isObj(v) && isStr(v.name) && isOptional(v.cr, CHALLENGE_RATINGS) && isOptionalNum(v.xp)

const isCombat = (v: unknown): v is Combat =>
  isObj(v) && listOf(v.combatants, isCombatant) && (v.activeId === null || isStr(v.activeId)) && isNum(v.round) &&
  (v.defeated === undefined || listOf(v.defeated, isDefeated))

const isLevel = (v: unknown) => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= MAX_LEVEL

const isPassive = (v: unknown) =>
  isObj(v) && isOptionalNum(v.perception) && isOptionalNum(v.insight) && isOptionalNum(v.investigation)

/** Dateien können von überall kommen: nur ganze Zahlen ab 0, mit denen sich noch genau rechnen lässt */
const isAmount = (v: unknown) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= MAX_AMOUNT
const isOptionalAmount = (v: unknown) => v === undefined || isAmount(v)
const isOptionalList = (v: unknown, check: (item: unknown) => boolean) => v === undefined || listOf(v, check)

const isAttack = (v: unknown) =>
  isObj(v) && isStr(v.id) && isStr(v.name) && (v.bonus === undefined || (isNum(v.bonus) && isAmount(Math.abs(v.bonus as number)))) &&
  isOptionalStr(v.damage) && isOptionalStr(v.note) && isOptionalStr(v.entry)

const isSpell = (v: unknown) =>
  isObj(v) && isStr(v.id) && isStr(v.name) && isAmount(v.level) && (v.level as number) <= 9 && isOptionalStr(v.entry) &&
  isOptional(v.unprepared, [true])

const isSheet = (v: unknown) =>
  isObj(v) && [v.species, v.background, v.speed, v.senses, v.languages].every(isOptionalStr) &&
  (v.abilities === undefined || (listOf(v.abilities, isAmount) && (v.abilities as unknown[]).length === ABILITIES.length)) &&
  isOptional(v.byModifier, [true]) && isOptionalAmount(v.restHp) &&
  isOptionalList(v.saves, (a) => ABILITIES.some((x) => x === a)) &&
  isOptionalList(v.skills, (s) => isObj(s) && SKILLS.some(([name]) => name === s.name) && isOptional(s.expertise, [true])) &&
  isOptionalList(v.attacks, isAttack) && isOptionalList(v.spells, isSpell) &&
  isOptionalList(v.features, (f) => isObj(f) && isStr(f.id) && isStr(f.name) && isOptionalStr(f.text) && isOptionalStr(f.entry)) &&
  isOptionalList(v.uses, (u) => isObj(u) && isStr(u.name) && isAmount(u.max) && isOptional(u.short, ['all', 1])) &&
  isOptionalList(v.spent, (s) => isObj(s) && isStr(s.name) && isAmount(s.used))

const isMember = (v: unknown) =>
  isTemplate(v) && isStr(v.id) && isOptionalNum(v.hp) && isOptionalNum(v.tempHp) && isOptionalNum(v.exhaustion) &&
  (v.deathSaves === undefined || isDeathSaves(v.deathSaves)) &&
  (v.level === undefined || isLevel(v.level)) && isOptionalNum(v.totalXp) &&
  (v.passive === undefined || isPassive(v.passive)) && isOptionalNum(v.spellDc) &&
  isOptional(v.inspired, [true]) && (v.sheet === undefined || isSheet(v.sheet))

const isGroup = (v: unknown) => isObj(v) && isStr(v.id) && isStr(v.name) && listOf(v.members, isMember)

const hasCombat = (v: Obj) =>
  isCombat(v.combat) && listOf(v.history, isCombat) && (v.redo === undefined || listOf(v.redo, isCombat))

const isAward = (v: unknown) => isObj(v) && isNum(v.each) && listOf(v.members, isStr)

const isEncounter = (v: unknown) =>
  isObj(v) && isStr(v.id) && isStr(v.name) && hasCombat(v) &&
  isOptional(v.finished, [true]) && isOptional(v.xpForAll, [true]) &&
  (v.awarded === undefined || isAward(v.awarded))

const isLootItem = (v: unknown) =>
  isObj(v) && isStr(v.id) && isStr(v.name) && isOptionalAmount(v.count) && v.count !== 0 && isOptionalAmount(v.worth) &&
  isOptionalStr(v.note) && isOptional(v.attuned, [true]) &&
  (v.entry === undefined || (isObj(v.entry) && isStr(v.entry.name) && ['item', 'gear'].includes(v.entry.kind as string)))

const isPocket = (v: unknown): v is Obj => {
  if (!isObj(v) || !isObj(v.coins)) return false
  const { coins } = v
  return COINS.every((c) => isOptionalAmount(coins[c])) && listOf(v.items, isLootItem)
}

const isTreasure = (v: unknown) =>
  isPocket(v) && isStr(v.id) && isStr(v.name) && isOptionalStr(v.note) && isOptionalStr(v.encounter) &&
  isOptionalStr(v.quest) && isOptional(v.found, [true])

const isLoot = (v: unknown) =>
  isObj(v) && isPocket(v.stash) && listOf(v.carried, (p) => isPocket(p) && isStr(p.member)) && listOf(v.treasures, isTreasure)

const isQuest = (v: unknown) =>
  isObj(v) && isStr(v.id) && isStr(v.name) && isOptionalStr(v.giver) && isOptionalStr(v.note) && isOptionalAmount(v.xp) &&
  isOptional(v.status, ['done', 'failed']) && (v.awarded === undefined || (isAward(v.awarded) && isAmount((v.awarded as Obj).each)))

const isNpc = (v: unknown) =>
  isObj(v) && isStr(v.id) && isStr(v.name) && isOptionalStr(v.role) && isOptionalStr(v.place) && isOptionalStr(v.note) &&
  isOptional(v.attitude, ['friendly', 'hostile']) && isOptional(v.dead, [true]) && isOptionalStr(v.monster)

const isNote = (v: unknown) =>
  isObj(v) && isStr(v.id) && isStr(v.title) && isStr(v.text) &&
  (v.date === undefined || (isStr(v.date) && /^\d{4}-\d{2}-\d{2}$/.test(v.date as string)))

const isAdventure = (v: unknown) =>
  isObj(v) && isStr(v.id) && isStr(v.name) && listOf(v.parties, isGroup) && listOf(v.encounters, isEncounter) &&
  (v.loot === undefined || isLoot(v.loot)) &&
  isOptionalList(v.quests, isQuest) && isOptionalList(v.npcs, isNpc) && isOptionalList(v.notes, isNote)

/** Bis Version 2 gab es einen einzigen Kampf, Encounters waren Listen von Monstern. */
interface OldCombat extends Pick<Encounter, 'combat' | 'history' | 'redo'> {
  encounters: { id: string; name: string; creatures: Template[] }[]
}
type AdventureV2 = Pick<Adventure, 'id' | 'name' | 'parties'> & OldCombat
type DataV1 = OldCombat & { party: PartyMember[] }

const isOldEncounter = (v: unknown) => isObj(v) && isStr(v.id) && isStr(v.name) && listOf(v.creatures, isTemplate)
const hasOldCombat = (v: Obj) => hasCombat(v) && listOf(v.encounters, isOldEncounter)
const isAdventureV2 = (v: unknown) =>
  isObj(v) && isStr(v.id) && isStr(v.name) && hasOldCombat(v) && listOf(v.parties, isGroup)

/** Die Listen werden vorbereitete Encounters, der Kampf wird einer davon. */
function migrateV2({ id, name, parties, encounters, combat, history, redo }: AdventureV2): Adventure {
  const prepared = encounters.map((e): Encounter => ({ ...newEncounter(e.name, e.creatures), id: e.id }))
  const current = { ...newEncounter('Current combat'), combat, history, ...(redo ? { redo } : {}) }
  return { id, name, parties, encounters: combat.combatants.length ? [...prepared, current] : prepared }
}

/** Version 1 kannte nur einen Kampf und eine Party. Sie werden zu einem Adventure, ein leerer Stand zu keinem. */
function migrateV1({ party, ...old }: DataV1): Adventure[] {
  if (![old.combat.combatants, party, old.encounters].some((list) => list.length)) return []
  return [migrateV2({ ...newAdventure('My adventure'), ...old, parties: [newGroup('Party', party)] })]
}

export function serialize(data: AppData): string {
  return JSON.stringify({ version: VERSION, ...data })
}

/** Wirft, wenn der Text kein gültiger Stand dieser App ist. */
export function deserialize(text: string): AppData {
  const data = parse(text)
  return { ...data, adventures: data.adventures.map((a) => applyExhaustion(fillDeathSaves(a))) }
}

function parse(text: string): AppData {
  const v: unknown = JSON.parse(text)
  // eigene Monster fehlen bei frühen Ständen der Version 1
  if (isObj(v) && (v.monsters === undefined || listOf(v.monsters, isMonster))) {
    const { adventures, monsters = [] } = v as Partial<AppData>
    if (v.version === VERSION && listOf(adventures, isAdventure)) return { adventures: adventures!, monsters }
    if (v.version === 2 && listOf(adventures, isAdventureV2)) {
      return { adventures: (adventures as unknown as AdventureV2[]).map(migrateV2), monsters }
    }
    if (v.version === 1 && hasOldCombat(v) && listOf(v.party, isMember)) {
      return { adventures: migrateV1(v as unknown as DataV1), monsters }
    }
  }
  throw new Error('Not a Dungeonal file')
}

export function load(storage: Pick<Storage, 'getItem' | 'setItem'>): { data: AppData; warning?: string } {
  let text: string | null = null
  try {
    text = storage.getItem(STORAGE_KEY)
    return { data: text === null ? emptyData() : deserialize(text) }
  } catch {
    // Unlesbare Daten aufheben, bevor sie beim nächsten Speichern überschrieben werden
    try {
      if (text !== null) storage.setItem(BACKUP_KEY, text)
    } catch { /* Speicher nicht verfügbar */ }
    return { data: emptyData(), warning: 'Saved data could not be read. Starting empty.' }
  }
}

/** Liefert den geschriebenen Text; null, wenn der Browser das Speichern verweigert */
export function save(storage: Pick<Storage, 'setItem'>, data: AppData): string | null {
  try {
    const text = serialize(data)
    storage.setItem(STORAGE_KEY, text)
    return text
  } catch {
    return null
  }
}

function read(storage: Pick<Storage, 'getItem'>, key: string): string | null {
  try {
    return storage.getItem(key)
  } catch {
    return null
  }
}

export const storedText = (storage: Pick<Storage, 'getItem'>) => read(storage, STORAGE_KEY)

/**
 * Stand, den ein anderes Fenster gespeichert hat. known ist der Text, den dieses Fenster zuletzt gelesen oder
 * geschrieben hat. null = nichts Neues, gelöscht oder unlesbar; dann gilt der eigene Stand weiter.
 */
export function readForeign(
  storage: Pick<Storage, 'getItem'>,
  known: string | null,
): { text: string; data: AppData } | null {
  const text = storedText(storage)
  if (text === null || text === known) return null
  try {
    return { text, data: deserialize(text) }
  } catch {
    return null
  }
}

/** Daten, die beim Laden unlesbar waren und deshalb beiseitegelegt wurden */
export const unreadableText = (storage: Pick<Storage, 'getItem'>) => read(storage, BACKUP_KEY)

export const forgetUnreadable = (storage: Pick<Storage, 'removeItem'>) => storage.removeItem(BACKUP_KEY)

const EXPORT_KEY = 'dnd-combat-tracker-last-export'

/** Gilt nur für dieses Gerät und steht deshalb nicht in den Daten selbst. */
export function markExport(storage: Pick<Storage, 'setItem'>, now: number): void {
  try {
    storage.setItem(EXPORT_KEY, String(now))
  } catch { /* Speicher nicht verfügbar */ }
}

/** Ab so vielen Tagen erinnert die App an ein neues Backup. */
const REMIND_AFTER = 14

export function backupOverdue(storage: Pick<Storage, 'getItem'>, data: AppData, now: number): boolean {
  const days = daysSinceExport(storage, now)
  return data.adventures.length > 0 && (days === null || days >= REMIND_AFTER)
}

/** Volle Tage seit dem letzten Export; null = noch nie */
export function daysSinceExport(storage: Pick<Storage, 'getItem'>, now: number): number | null {
  try {
    const last = Number(storage.getItem(EXPORT_KEY) || NaN)
    return Number.isFinite(last) ? Math.max(0, Math.floor((now - last) / 86_400_000)) : null
  } catch {
    return null
  }
}
