import { emptyCombat } from '../domain/combat'
import { CLASS_NAMES, CREATURE_TYPES, type AppData, type Combat, type Template } from '../domain/types'

export const STORAGE_KEY = 'dnd-combat-tracker'
export const BACKUP_KEY = 'dnd-combat-tracker-unreadable'
export const VERSION = 1

export const emptyData = (): AppData => ({ combat: emptyCombat, history: [], party: [], encounters: [], monsters: [] })

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const isStr = (v: unknown) => typeof v === 'string'
const isNum = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
const listOf = (v: unknown, check: (item: unknown) => boolean) => Array.isArray(v) && v.every(check)

const isOptional = (v: unknown, allowed: readonly unknown[]) => v === undefined || allowed.includes(v)

const isTemplate = (v: unknown): v is Template & Obj =>
  isObj(v) && isStr(v.name) && (v.kind === 'pc' || v.kind === 'monster') &&
  isNum(v.maxHp) && isNum(v.ac) && isNum(v.initiativeBonus) &&
  isOptional(v.side, ['ally', 'enemy']) && isOptional(v.type, CREATURE_TYPES) && isOptional(v.class, CLASS_NAMES)

const isMonster = (v: unknown) =>
  isObj(v) && isStr(v.name) && isNum(v.hp) && isNum(v.ac) && isNum(v.init) && isOptional(v.type, CREATURE_TYPES)

const isCondition = (v: unknown) =>
  isObj(v) && typeof v.name === 'string' && v.name.trim() !== '' &&
  (v.rounds === undefined || isNum(v.rounds)) && (v.level === undefined || isNum(v.level))

const isCombatant = (v: unknown) =>
  isTemplate(v) && isStr(v.id) && (v.initiative === null || isNum(v.initiative)) &&
  (v.roll === undefined || isNum(v.roll)) &&
  isNum(v.hp) && isNum(v.tempHp) && listOf(v.conditions, isCondition) &&
  isObj(v.deathSaves) && isNum(v.deathSaves.successes) && isNum(v.deathSaves.failures)

const isCombat = (v: unknown): v is Combat =>
  isObj(v) && listOf(v.combatants, isCombatant) && (v.activeId === null || isStr(v.activeId)) && isNum(v.round)

export function serialize(data: AppData): string {
  return JSON.stringify({ version: VERSION, ...data })
}

/** Wirft, wenn der Text kein gültiger Stand dieser App ist. */
export function deserialize(text: string): AppData {
  const v: unknown = JSON.parse(text)
  if (
    !isObj(v) || v.version !== VERSION || !isCombat(v.combat) || !listOf(v.history, isCombat) ||
    !listOf(v.party, (p) => isTemplate(p) && isStr(p.id)) ||
    !listOf(v.encounters, (e) => isObj(e) && isStr(e.id) && isStr(e.name) && listOf(e.creatures, isTemplate)) ||
    // fehlt bei Ständen aus älteren Versionen
    (v.monsters !== undefined && !listOf(v.monsters, isMonster))
  ) {
    throw new Error('Not a combat tracker file')
  }
  const { combat, history, party, encounters, monsters = [] } = v as unknown as AppData
  return { combat, history, party, encounters, monsters }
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

/** false, wenn der Browser das Speichern verweigert */
export function save(storage: Pick<Storage, 'setItem'>, data: AppData): boolean {
  try {
    storage.setItem(STORAGE_KEY, serialize(data))
    return true
  } catch {
    return false
  }
}
