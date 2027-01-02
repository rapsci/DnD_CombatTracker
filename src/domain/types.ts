import type { Monster } from './monsters'
import type { Ability } from './srd'

export const CONDITION_NAMES = [
  'Blinded', 'Charmed', 'Deafened', 'Exhaustion', 'Frightened', 'Grappled', 'Incapacitated', 'Invisible',
  'Paralyzed', 'Petrified', 'Poisoned', 'Prone', 'Restrained', 'Stunned', 'Unconscious', 'Concentration',
] as const

/** Positive Effekte sind nach den Regeln keine Conditions. Nur Namen aus dem SRD 5.2. */
export const BUFF_NAMES = [
  'Aid', 'Bardic Inspiration', 'Barkskin', 'Bless', 'Blur', 'Death Ward', 'Enlarged', 'Flying', 'Freedom of Movement',
  'Guidance', 'Haste', 'Heroism', 'Longstrider', 'Mage Armor', 'Mirror Image', 'Protection from Evil and Good', 'Rage',
  'Resistance', 'Sanctuary', 'Shield', 'Shield of Faith', 'Stoneskin',
] as const

/** Kreaturentypen aus dem SRD 5.2, zugleich Schlüssel in monsters.json und icons.json */
export const CREATURE_TYPES = [
  'aberration', 'beast', 'celestial', 'construct', 'dragon', 'elemental', 'fey', 'fiend', 'giant', 'humanoid',
  'monstrosity', 'ooze', 'plant', 'undead',
] as const
export type CreatureType = (typeof CREATURE_TYPES)[number]

export const CLASS_NAMES = [
  'barbarian', 'bard', 'cleric', 'druid', 'fighter', 'monk', 'paladin', 'ranger', 'rogue', 'sorcerer', 'warlock',
  'wizard',
] as const
export type ClassName = (typeof CLASS_NAMES)[number]

/** Challenge Ratings aus dem SRD 5.2, aufsteigend */
export const CHALLENGE_RATINGS = [
  '0', '1/8', '1/4', '1/2', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', '15', '16', '17',
  '18', '19', '20', '21', '22', '23', '24', '25', '26', '27', '28', '29', '30',
] as const
export type ChallengeRating = (typeof CHALLENGE_RATINGS)[number]

export interface Condition {
  /** aus CONDITION_NAMES, BUFF_NAMES oder eigener Text */
  name: string
  /** verbleibende Züge; fehlt = unbegrenzt */
  rounds?: number
  /** ID des Combatants, dessen Züge zählen; fehlt = die eigenen */
  by?: string
  /** zählt am Anfang statt am Ende des Zuges */
  at?: 'start'
  /** ID des Wirkers; endet dessen Concentration, endet auch dieser Effekt */
  heldBy?: string
  /** nur Exhaustion: 1–6 */
  level?: number
  /** Save, der den Effekt beendet, in jedem Zug des Ziels wieder. at fehlt = am Ende des Zuges */
  save?: { ability: Ability; dc?: number; at?: 'start' }
  /** der Save dieses Zuges steht noch aus */
  saveDue?: true
}

export type Kind = 'pc' | 'monster'
export type Side = 'ally' | 'enemy'

/** Begrenzte Einsätze, z. B. Legendary Resistance */
export interface Counter {
  name: string
  max: number
  /** fehlt = noch keiner verbraucht */
  used?: number
  /** füllt sich am Anfang des eigenen Zuges auf, z. B. Legendary Actions */
  eachTurn?: true
  /** kleinster Wurf mit 1d6, der ihn am Anfang des eigenen Zuges auffüllt: 5 für "Recharge 5–6" */
  recharge?: number
  /** verbraucht, und der Wurf steht noch aus */
  due?: true
}

/** Vorlage, aus der ein Combatant entsteht (Party-Mitglied, Encounter-Eintrag, Monster) */
export interface Template {
  name: string
  kind: Kind
  maxHp: number
  ac: number
  initiativeBonus: number
  /** nur Monster: fehlt = enemy. Spielercharaktere sind immer Verbündete, siehe sideOf */
  side?: Side
  /** nur Monster; fehlt bei älteren Ständen, siehe creatureTypeOf */
  type?: CreatureType
  /** nur Monster; fehlt bei älteren Ständen, siehe crOf */
  cr?: ChallengeRating
  /** nur Monster, nur wenn es nicht der Wert zur CR ist, z. B. im Lair */
  xp?: number
  /** nur Monster mit neuem Namen: das Monster, dessen Karte weiter gilt, siehe cardOf */
  basedOn?: string
  /** nur Spielercharaktere */
  class?: ClassName
  note?: string
  counters?: Counter[]
}

export interface Combatant extends Template {
  id: string
  /** PartyMember, aus dem er entstand; dorthin wandern seine HP, siehe syncParty */
  memberId?: string
  /** Initiative gesamt, danach wird sortiert */
  initiative: number | null
  /** gewürfelter Wert ohne Bonus; fehlt bei Ständen aus älteren Versionen */
  roll?: number
  hp: number
  tempHp: number
  conditions: Condition[]
  deathSaves: { successes: number; failures: number }
  /** Reaction verbraucht, bis zum Anfang des eigenen Zuges */
  reacted?: true
  /** offene CON saves, einer pro Treffer; fehlt = keine */
  concentrationDcs?: number[]
}

export interface Combat {
  /** Reihenfolge des Arrays = Zugreihenfolge */
  combatants: Combatant[]
  activeId: string | null
  /** 0 = Kampf noch nicht gestartet */
  round: number
  /** besiegte Gegner, die aus der Liste entfernt wurden; ihre XP zählen weiter. fehlt = keine */
  defeated?: Pick<Template, 'name' | 'cr' | 'xp'>[]
}

/** Was der DM am Tisch nachsieht, ohne dass jemand würfelt; fehlt = nicht eingetragen */
export interface PassiveScores {
  perception?: number
  insight?: number
  investigation?: number
}

/** Begrenzte Einsätze eines Charakters, im Starter-Set "Power Tokens" */
export interface OwnUse {
  /** wie ein Token der Klasse = ersetzt dessen Anzahl, sonst ein eigener, z. B. eines Zauberstabs */
  name: string
  /** 0 = hat er nicht */
  max: number
  /** was ein Short rest auffüllt; fehlt = nur ein Long rest */
  short?: 'all' | 1
}

export interface Attack {
  id: string
  name: string
  /** auf den Angriffswurf */
  bonus?: number
  /** z. B. "1d8 + 3 Slashing" */
  damage?: string
  note?: string
  /** Waffe im SRD, deren Beschreibung gilt */
  entry?: string
}

export interface KnownSpell {
  id: string
  name: string
  /** 0 = Cantrip */
  level: number
  /** Zauber im SRD; fehlt = eigener */
  entry?: string
  /** steht im Zauberbuch, ist heute aber nicht vorbereitet */
  unprepared?: true
}

export interface Feature {
  id: string
  name: string
  text?: string
  /** Regel im SRD, die ihn erklärt */
  entry?: string
}

/** Was ein Charakter kann. Gehört ihm in der Party und geht nie in den Kampf, sonst läge es in allen Undo-Ständen. */
export interface Sheet {
  species?: string
  background?: string
  speed?: string
  senses?: string
  languages?: string
  /** Werte in der Reihenfolge von ABILITIES */
  abilities?: number[]
  /** Eingetragen wurden nur Modifikatoren, wie im Starter-Set. Die Werte in abilities stehen dann nur für sie. */
  byModifier?: true
  /** feste HP bei einem Short rest, wie im Starter-Set; fehlt = Hit Point Dice werden gewürfelt */
  restHp?: number
  /** fehlt = die der Klasse */
  saves?: Ability[]
  skills?: { name: string; expertise?: true }[]
  attacks?: Attack[]
  spells?: KnownSpell[]
  features?: Feature[]
  uses?: OwnUse[]
  /** Verbrauchtes. Eine Liste, damit Namen aus importierten Dateien nie Schlüssel eines Objekts werden. */
  spent?: { name: string; used: number }[]
}

export interface PartyMember extends Template {
  id: string
  passive?: PassiveScores
  /** DC der Saves gegen die Zauber des Charakters */
  spellDc?: number
  /** Stand nach dem letzten Kampf; fehlt = volle HP */
  hp?: number
  tempHp?: number
  /** Stufe 1–6, bleibt nach dem Kampf; fehlt = keine */
  exhaustion?: number
  /** nur bei 0 HP; fehlt dort nur bei älteren Ständen, siehe fillDeathSaves */
  deathSaves?: Combatant['deathSaves']
  /** 1–20; fehlt = nicht eingetragen */
  level?: number
  /**
   * gesammelte XP; fehlt = so viele, wie das Level verlangt, siehe totalXpOf. Ohne Level zählen hier nur die seitdem
   * verdienten, siehe xpAtLevel. xp gehört den Monstern.
   */
  totalXp?: number
  /** hat Heroic Inspiration */
  inspired?: true
  sheet?: Sheet
}

/** Ein Kampf von der Vorbereitung bis zum Ende */
export interface Encounter {
  id: string
  name: string
  combat: Combat
  /** frühere Kampfstände für Undo, neuester zuletzt; nur der zuletzt geöffnete Encounter behält sie, das spart Speicher */
  history: Combat[]
  /** mit Undo zurückgenommene Stände, zuletzt zurückgenommener zuletzt; fehlt = keine */
  redo?: Combat[]
  finished?: true
  /** XP gibt es auch für die Gegner, die am Ende noch standen */
  xpForAll?: true
  /** schon gutgeschriebene XP und die IDs der Charaktere, die sie bekamen; fehlt = noch nicht */
  awarded?: { each: number; members: string[] }
}

export interface PartyGroup {
  id: string
  name: string
  members: PartyMember[]
}

/** Münzen je Sorte, fehlt = keine */
export type Coins = Partial<Record<'pp' | 'gp' | 'ep' | 'sp' | 'cp', number>>

export interface LootItem {
  id: string
  name: string
  /** fehlt = 1 */
  count?: number
  /** Eintrag im SRD, dessen Beschreibung gilt, auch wenn der Name geändert wurde */
  entry?: { kind: 'item' | 'gear'; name: string }
  /** Wert eines Stücks in Kupfer; fehlt = unbekannt */
  worth?: number
  note?: string
  attuned?: true
}

export interface Pocket {
  coins: Coins
  items: LootItem[]
}

/** Vorbereiteter Loot. Gefunden bleibt er als Erinnerung stehen, sein Inhalt liegt dann im Vorrat. */
export interface Treasure extends Pocket {
  id: string
  name: string
  note?: string
  /** ID des Encounters, nach dem es ihn gibt */
  encounter?: string
  /** ID der Quest, deren Belohnung er ist */
  quest?: string
  found?: true
}

/**
 * Liegt am Adventure und nicht am Charakter, sonst käme er mit in den Kampf und damit in jeden Undo-Stand. carried ist
 * eine Liste, damit IDs aus importierten Dateien nie Schlüssel eines Objekts werden.
 */
export interface Loot {
  /** gehört der Gruppe, noch nicht verteilt */
  stash: Pocket
  carried: (Pocket & { member: string })[]
  /** ältester zuerst */
  treasures: Treasure[]
}

export interface Quest {
  id: string
  name: string
  /** Name des Auftraggebers, oft der eines NPCs */
  giver?: string
  note?: string
  /** für jeden Charakter; weitere Belohnungen sind Schätze mit dieser Quest */
  xp?: number
  /** fehlt = offen */
  status?: 'done' | 'failed'
  /** gutgeschriebene XP und wer sie bekam, wie bei Encounter */
  awarded?: Encounter['awarded']
}

export interface Npc {
  id: string
  name: string
  role?: string
  /** wo man ihn findet */
  place?: string
  /** Haltung zur Gruppe; fehlt = indifferent */
  attitude?: 'friendly' | 'hostile'
  dead?: true
  note?: string
  /** Name des Monsters, dessen Werte und Karte für ihn gelten */
  monster?: string
}

export interface Note {
  id: string
  title: string
  text: string
  /** Tag der Sitzung, "2027-01-02"; fehlt = freie Notiz */
  date?: string
}

/** In sich geschlossen: Gruppen und Encounters gehören nur zu diesem Adventure */
export interface Adventure {
  id: string
  name: string
  parties: PartyGroup[]
  /** ältester zuerst, beendete rücken ans Ende */
  encounters: Encounter[]
  /** fehlt = keiner, siehe lootOf */
  loot?: Loot
  /** älteste zuerst, wie bei allen Listen hier; fehlt = keine */
  quests?: Quest[]
  npcs?: Npc[]
  notes?: Note[]
}

export interface AppData {
  adventures: Adventure[]
  /** selbst angelegte Monster, ergänzen die mitgelieferte Liste und gelten in allen Adventures */
  monsters: Monster[]
}
