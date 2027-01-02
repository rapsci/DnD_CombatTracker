import { newId } from './id'
import type { Combat, Combatant, Condition, Counter, PartyMember, Side, Template } from './types'

export const emptyCombat: Combat = { combatants: [], activeId: null, round: 0 }

export const sideOf = (c: Pick<Template, 'kind' | 'side'>): Side =>
  c.kind === 'pc' ? 'ally' : (c.side ?? 'enemy')

/** "Goblin 3" -> "Goblin" */
export const baseName = (name: string) => name.replace(/ \d+$/, '')

const unused = ({ used: _, due: __, ...counter }: Counter): Counter => counter

/** Nur die Vorlage, ohne den Stand aus Kampf oder Party */
export const toTemplate = (t: Template): Template => ({
  name: t.name, kind: t.kind, maxHp: t.maxHp, ac: t.ac, initiativeBonus: t.initiativeBonus,
  ...(t.side ? { side: t.side } : {}), ...(t.type ? { type: t.type } : {}), ...(t.class ? { class: t.class } : {}),
  ...(t.cr ? { cr: t.cr } : {}), ...(t.xp !== undefined ? { xp: t.xp } : {}), ...(t.basedOn ? { basedOn: t.basedOn } : {}),
  ...(t.note ? { note: t.note } : {}), ...(t.counters ? { counters: t.counters.map(unused) } : {}),
})

const score = (c: Combatant) => c.initiative ?? -Infinity

/** Fügt nach allen ein, die mindestens dieselbe Initiative haben. */
function insertByInitiative(list: Combatant[], c: Combatant): Combatant[] {
  const at = list.findIndex((other) => score(other) < score(c))
  return at === -1 ? [...list, c] : [...list.slice(0, at), c, ...list.slice(at)]
}

const CONCENTRATION = 'Concentration'
const EXHAUSTION = 'Exhaustion'

/** 0 = keine */
export const exhaustionOf = (c: Combatant): number => {
  const condition = c.conditions.find((k) => k.name === EXHAUSTION)
  return condition ? (condition.level ?? 1) : 0
}

export const MAX_EXHAUSTION = 6

/** Exhaustion 6 ist tödlich: Ein Charakter ist sofort tot, ein Monster besiegt. */
export const exhaust = (c: Combatant): Combatant =>
  exhaustionOf(c) < MAX_EXHAUSTION ? c : {
    ...c,
    hp: 0,
    ...(c.kind === 'pc' ? { deathSaves: { ...c.deathSaves, failures: 3 } } : {}),
    conditions: c.conditions.filter((k) => k.name !== CONCENTRATION),
  }

/** Wer davon betroffen ist, kann sich nicht konzentrieren. */
const INCAPACITATING = ['Incapacitated', 'Paralyzed', 'Petrified', 'Stunned', 'Unconscious']

export const isConcentrating = (c: Combatant) => c.conditions.some((k) => k.name === CONCENTRATION)

/** Leere Liste = kein offener Save, dann fällt das Feld weg. */
function withSaves(c: Combatant, dcs: number[]): Combatant {
  const { concentrationDcs: _, ...rest } = c
  return dcs.length ? { ...rest, concentrationDcs: dcs } : rest
}

/** Endet Concentration, egal wodurch, verfallen auch ihre offenen Saves. */
const settle = (c: Combatant) => (c.concentrationDcs && !isConcentrating(c) ? withSaves(c, []) : c)

/** Entfernt überall die Effekte, für die die Bedingung gilt. */
const dropEffects = (combat: Combat, ended: (k: Condition) => boolean): Combat => ({
  ...combat,
  combatants: combat.combatants.map((c) =>
    c.conditions.some(ended) ? settle({ ...c, conditions: c.conditions.filter((k) => !ended(k)) }) : c,
  ),
})

/** Endet die Concentration eines Wirkers, egal wodurch, enden ihre Effekte auf allen Zielen. */
function dropUnheld(combat: Combat): Combat {
  const casters = new Set(combat.combatants.filter(isConcentrating).map((c) => c.id))
  return dropEffects(combat, (k) => k.heldBy !== undefined && !casters.has(k.heldBy))
}

const update = (combat: Combat, id: string, fn: (c: Combatant) => Combatant): Combat =>
  dropUnheld({
    ...combat,
    combatants: combat.combatants.map((c) => (c.id === id ? settle(fn(c)) : c)),
  })

/** "Goblin 3" -> "Goblin", wenn es zur Nummerierung gehört */
function numberOf(name: string, base: string): number | null {
  if (name === base) return 0
  if (!name.startsWith(base + ' ')) return null
  const rest = name.slice(base.length + 1)
  return /^\d+$/.test(rest) ? Number(rest) : null
}

/** start: abweichender Anfangsstand, z. B. HP aus dem letzten Kampf */
export function addCombatants(
  combat: Combat,
  template: Template,
  count = 1,
  start: Pick<Partial<Combatant>, 'hp' | 'tempHp' | 'memberId' | 'conditions' | 'deathSaves'> = {},
): Combat {
  const base = template.name.trim()
  const used = combat.combatants.map((c) => numberOf(c.name, base)).filter((n): n is number => n !== null)
  const numbered = count > 1 || used.length > 0
  let next = used.length ? Math.max(...used) : 0

  // Ein bisher allein stehender "Goblin" wird zu "Goblin 1"
  let combatants = combat.combatants
  if (numbered && used.includes(0)) {
    next += 1
    const renamed = `${base} ${next}`
    combatants = combatants.map((c) => (c.name === base ? { ...c, name: renamed } : c))
  }

  for (let i = 0; i < count; i++) {
    next += 1
    combatants = insertByInitiative(combatants, {
      ...toTemplate(template),
      name: numbered ? `${base} ${next}` : base,
      id: newId(),
      initiative: null,
      hp: template.maxHp,
      tempHp: 0,
      conditions: [],
      deathSaves: { successes: 0, failures: 0 },
      ...start,
    })
  }
  return { ...combat, combatants }
}

/** Der Name zählt mit, weil ältere Stände keine memberId haben. */
export const isInCombat = (combat: Combat, member: PartyMember): boolean =>
  combat.combatants.some((c) => c.memberId === member.id || (c.kind === 'pc' && c.name === member.name))

/** Wer schon im Kampf ist, kommt nicht doppelt dazu. */
export const addMember = (combat: Combat, member: PartyMember): Combat =>
  isInCombat(combat, member)
    ? combat
    : addCombatants(combat, member, 1, {
        memberId: member.id, hp: member.hp ?? member.maxHp, tempHp: member.tempHp ?? 0,
        conditions: member.exhaustion ? [{ name: EXHAUSTION, level: member.exhaustion }] : [],
        ...(member.deathSaves ? { deathSaves: member.deathSaves } : {}),
      })

/** Ersetzt einen Combatant und sortiert ihn nur dann neu ein, wenn sich seine Initiative ändert. */
function place(combat: Combat, next: Combatant): Combat {
  const current = combat.combatants.find((c) => c.id === next.id)!
  if (current.initiative === next.initiative) return update(combat, next.id, () => next)
  const rest = combat.combatants.filter((c) => c.id !== next.id)
  return { ...combat, combatants: insertByInitiative(rest, next) }
}

/** Trägt den Würfelwert ein; die Initiative ist Wurf plus Bonus. null löscht beides. */
export function setRoll(combat: Combat, id: string, roll: number | null): Combat {
  const target = combat.combatants.find((c) => c.id === id)
  if (!target) return combat
  const { roll: _, ...rest } = target
  return place(
    combat,
    roll === null ? { ...rest, initiative: null } : { ...rest, roll, initiative: roll + rest.initiativeBonus },
  )
}

/** Alle gleichen Monster derselben Seite, auch er selbst. Ein Spielercharakter steht immer allein. */
export function sameKind(combat: Combat, id: string): Combatant[] {
  const target = combat.combatants.find((c) => c.id === id)
  if (!target) return []
  if (target.kind === 'pc') return [target]
  return combat.combatants.filter(
    (c) => c.kind === 'monster' && baseName(c.name) === baseName(target.name) && sideOf(c) === sideOf(target),
  )
}

/** Ein Wurf für alle gleichen Monster. */
export const setRollForAll = (combat: Combat, id: string, roll: number | null): Combat =>
  sameKind(combat, id).reduce((acc, c) => setRoll(acc, c.id, roll), combat)

/** Verschieben ist nur bei Gleichstand erlaubt. */
export function canMove(combat: Combat, id: string, direction: -1 | 1): boolean {
  const i = combat.combatants.findIndex((c) => c.id === id)
  const a = combat.combatants[i]
  const b = combat.combatants[i + direction]
  return !!a && !!b && a.initiative === b.initiative
}

export function move(combat: Combat, id: string, direction: -1 | 1): Combat {
  if (!canMove(combat, id, direction)) return combat
  const i = combat.combatants.findIndex((c) => c.id === id)
  const combatants = [...combat.combatants]
  ;[combatants[i], combatants[i + direction]] = [combatants[i + direction], combatants[i]]
  return { ...combat, combatants }
}

export type DeathState = 'dying' | 'stable' | 'dead'

/** Nur Spielercharaktere mit 0 HP würfeln Death Saves, sonst null. */
export function deathState(c: Pick<Combatant, 'kind' | 'hp' | 'deathSaves'>): DeathState | null {
  if (c.kind !== 'pc' || c.hp > 0) return null
  if (c.deathSaves.failures >= 3) return 'dead'
  return c.deathSaves.successes >= 3 ? 'stable' : 'dying'
}

/** Besiegte Monster und Tote werden übersprungen; Sterbende brauchen ihren Zug für Death Saves. */
export const takesTurns = (c: Combatant) => (c.kind === 'pc' ? deathState(c) !== 'dead' : c.hp > 0)

type Moment = 'start' | 'end'

/** Zählt alle Effekte herunter, die an diesem Moment im Zug von ownerId hängen, egal auf wem sie liegen. */
function tick(combat: Combat, ownerId: string, at: Moment): Combat {
  const counts = (c: Combatant, k: Condition) => (k.by ?? c.id) === ownerId && (k.at ?? 'end') === at
  return dropUnheld({
    ...combat,
    combatants: combat.combatants.map((c) =>
      settle({
        ...c,
        conditions: c.conditions
          .map((k) => (k.rounds !== undefined && counts(c, k) ? { ...k, rounds: k.rounds - 1 } : k))
          .filter((k) => k.rounds === undefined || k.rounds > 0),
      }),
    ),
  })
}

/** Füllt auf, was jeden Zug neu da ist, und verlangt die Würfe für verbrauchte Recharge-Fähigkeiten. */
const refresh = (c: Combatant, k: Counter): Counter =>
  k.eachTurn ? unused(k) : k.recharge !== undefined && k.used && takesTurns(c) ? { ...k, due: true } : k

/** Auch ein Save am Ende des Zuges steht schon ab seinem Anfang da, sonst käme die Frage erst, wenn der nächste dran ist. */
const startTurn = (combat: Combat, id: string): Combat =>
  update(tick(combat, id, 'start'), id, ({ reacted: _, ...c }) => ({
    ...c,
    ...(c.counters ? { counters: c.counters.map((k) => refresh(c, k)) } : {}),
    conditions: takesTurns(c) ? c.conditions.map((k) => (k.save ? { ...k, saveDue: true } : k)) : c.conditions,
  }))

/** Runde, in der ein jetzt gesetzter Effekt endet. null = Kampf läuft nicht. */
export function expiryRound(combat: Combat, ownerId: string, at: Moment, rounds: number): number | null {
  const owner = combat.combatants.findIndex((c) => c.id === ownerId)
  const active = combat.combatants.findIndex((c) => c.id === combat.activeId)
  if (combat.round === 0 || owner === -1) return null
  const stillThisRound = at === 'end' ? owner >= active : owner > active
  return combat.round + rounds - (stillThisRound ? 1 : 0)
}

/** Wer noch keine Initiative hat. Vor dem Start muss die Liste leer sein, Verstärkung darf später nachtragen. */
export const missingInitiative = (combat: Combat): Combatant[] =>
  combat.combatants.filter((c) => c.initiative === null)

export function nextTurn(combat: Combat): Combat {
  const list = combat.combatants
  if (!list.some(takesTurns)) return combat
  if (combat.round === 0 && missingInitiative(combat).length) return combat
  if (combat.round === 0) return { ...combat, round: 1, activeId: list.find(takesTurns)!.id }

  let i = list.findIndex((c) => c.id === combat.activeId)
  let round = combat.round
  let next = i === -1 ? combat : tick(combat, list[i].id, 'end')
  for (;;) {
    i += 1
    if (i >= list.length) {
      i = 0
      round += 1
    }
    next = startTurn(next, list[i].id)
    if (takesTurns(list[i])) return { ...next, round, activeId: list[i].id }
    // Auch beim Überspringen zählen, sonst liefen Effekte eines besiegten Wirkers nie ab
    next = tick(next, list[i].id, 'end')
  }
}

/** ID dessen, der nach dem laufenden Zug dran ist; null = Kampf läuft nicht oder niemand sonst ist übrig */
export function upNext(combat: Combat): string | null {
  const { activeId } = nextTurn(combat)
  return combat.round > 0 && activeId !== combat.activeId ? activeId : null
}

/** Alle einer Seite, die noch im Kampf stehen; Sterbende zählen mit, Besiegte und Tote nicht. */
export const standing = (combat: Combat, side: Side): Combatant[] =>
  combat.combatants.filter((c) => sideOf(c) === side && takesTurns(c))

/** Der Kampf läuft und kein Gegner steht mehr. Gab es keinen, ist auch nichts besiegt; entfernte Besiegte zählen. */
export const enemiesDown = (combat: Combat): boolean =>
  combat.round > 0 && (!!combat.defeated || combat.combatants.some((c) => sideOf(c) === 'enemy')) &&
  !standing(combat, 'enemy').length

/** Nur zum Zurückblättern; abgelaufene Conditions stellt Undo wieder her. */
export function previousTurn(combat: Combat): Combat {
  const list = combat.combatants
  if (combat.round === 0 || !list.some(takesTurns)) return combat
  let i = list.findIndex((c) => c.id === combat.activeId)
  let round = combat.round
  do {
    i -= 1
    if (i < 0) {
      i = list.length - 1
      round -= 1
    }
  } while (!takesTurns(list[i]))
  return round < 1 ? combat : { ...combat, round, activeId: list[i].id }
}

export function removeCombatant(combat: Combat, id: string): Combat {
  // Ist der Entfernte gerade dran, geht der Zug vorher weiter
  let next = combat
  if (combat.activeId === id) {
    next = nextTurn(combat)
    if (next.activeId === id) next = { ...next, round: combat.round, activeId: null }
  }
  // Effekte des Entfernten zählen ab jetzt am Zug des Ziels, sonst blieben sie für immer
  const own = ({ by: _, at: __, ...k }: Condition): Condition => k
  const combatants = next.combatants
    .filter((c) => c.id !== id)
    .map((c) => ({ ...c, conditions: c.conditions.map((k) => (k.by === id ? own(k) : k)) }))
  if (!combatants.length) return emptyCombat
  const gone = combat.combatants.find((c) => c.id === id)
  if (gone && combat.round > 0 && sideOf(gone) === 'enemy' && gone.hp <= 0) {
    const { name, cr, xp } = gone
    const entry = { name, ...(cr ? { cr } : {}), ...(xp !== undefined ? { xp } : {}) }
    next = { ...next, defeated: [...(combat.defeated ?? []), entry] }
  }
  if (next.round > 0 && next.activeId === null) {
    next = { ...next, activeId: (combatants.find(takesTurns) ?? combatants[0]).id }
  }
  return dropUnheld({ ...next, combatants })
}

/** Regel 2024: halber Schaden, mindestens 10, höchstens 30 */
export const concentrationDc = (amount: number) => Math.min(30, Math.max(10, Math.floor(amount / 2)))

/** Jeder Treffer verlangt einen eigenen Save, auch wenn Temp HP ihn schlucken. Bei 0 HP endet Concentration. */
function strainConcentration(c: Combatant, amount: number): Combatant {
  if (!isConcentrating(c)) return c
  if (c.hp === 0) return { ...c, conditions: c.conditions.filter((k) => k.name !== CONCENTRATION) }
  return withSaves(c, [...(c.concentrationDcs ?? []), concentrationDc(amount)])
}

/** Der älteste offene Save ist geschafft. Verloren heißt removeCondition. */
export const keepConcentration = (combat: Combat, id: string): Combat =>
  update(combat, id, (c) => withSaves(c, (c.concentrationDcs ?? []).slice(1)))

/** hpLost = Schaden nach Abzug der Temp HP */
function deathSavesAfter(c: Combatant, hpLost: number, crit: boolean): Combatant['deathSaves'] {
  if (c.kind !== 'pc' || hpLost <= 0) return c.deathSaves
  // Wer stabil war, fängt beim nächsten Treffer wieder bei null an
  const before = deathState(c) === 'stable' ? { successes: 0, failures: 0 } : c.deathSaves
  // Bleibt nach dem Fall auf 0 noch mindestens das HP-Maximum übrig, ist der Charakter sofort tot
  if (hpLost - c.hp >= c.maxHp) return { ...before, failures: 3 }
  if (c.hp > 0) return before
  return { ...before, failures: Math.min(3, before.failures + (crit ? 2 : 1)) }
}

/** crit zählt nur bei Spielercharakteren mit 0 HP: zwei misslungene Death Saves statt einem. */
export function damage(combat: Combat, id: string, amount: number, crit = false): Combat {
  if (amount <= 0) return combat
  return update(combat, id, (c) => {
    const absorbed = Math.min(c.tempHp, amount)
    const rest = amount - absorbed
    const hit = {
      ...c,
      tempHp: c.tempHp - absorbed,
      hp: Math.max(0, c.hp - rest),
      deathSaves: deathSavesAfter(c, rest, crit),
    }
    return strainConcentration(hit, amount)
  })
}

/** Anteil am Schaden: halb bei geschafftem Save oder Resistance, doppelt bei Vulnerability */
export const SHARES = ['full', 'half', 'double'] as const
export type Share = (typeof SHARES)[number]

/** Halber Schaden wird abgerundet. */
export const shareOf = (amount: number, share: Share): number =>
  share === 'half' ? Math.floor(amount / 2) : share === 'double' ? amount * 2 : amount

export interface Target {
  id: string
  share: Share
}

export const damageMany = (combat: Combat, targets: Target[], amount: number): Combat =>
  targets.reduce((acc, t) => damage(acc, t.id, shareOf(amount, t.share)), combat)

export function heal(combat: Combat, id: string, amount: number): Combat {
  if (amount <= 0) return combat
  return update(combat, id, (c) => ({
    ...(deathState(c) === 'dead' || exhaustionOf(c) >= MAX_EXHAUSTION ? lessExhausted(c) : c),
    hp: Math.min(c.maxHp, c.hp + amount),
    deathSaves: { successes: 0, failures: 0 },
  }))
}

/** Wer wiederbelebt wird, kommt nach den Regeln mit einer Stufe Exhaustion weniger zurück. */
const lessExhausted = (c: Combatant): Combatant => ({
  ...c,
  conditions: c.conditions.flatMap((k) =>
    k.name !== EXHAUSTION ? k : exhaustionOf(c) > 1 ? { ...k, level: exhaustionOf(c) - 1 } : []),
})

export const setTempHp = (combat: Combat, id: string, tempHp: number): Combat =>
  update(combat, id, (c) => ({ ...c, tempHp: Math.max(0, tempHp) }))

interface Status extends Pick<PartyMember, 'deathSaves'> {
  hp: number
  tempHp: number
  exhaustion: number
}

/** Übernimmt den Stand eines Charakters, der sich außerhalb dieses Kampfes geändert hat. */
export const setStatus = (combat: Combat, id: string, status: Status): Combat =>
  update(combat, id, (c) => {
    const hp = Math.min(c.maxHp, status.hp)
    return exhaust({
      ...c,
      hp,
      tempHp: status.tempHp,
      deathSaves: hp > 0 ? { successes: 0, failures: 0 } : (status.deathSaves ?? c.deathSaves),
      conditions: [
        ...c.conditions.filter((k) => k.name !== EXHAUSTION && (hp > 0 || k.name !== CONCENTRATION)),
        ...(status.exhaustion > 0 ? [{ name: EXHAUSTION, level: status.exhaustion }] : []),
      ],
    })
  })

export const setDeathSaves = (combat: Combat, id: string, key: 'successes' | 'failures', value: number): Combat =>
  update(combat, id, (c) => ({ ...c, deathSaves: { ...c.deathSaves, [key]: Math.max(0, Math.min(3, value)) } }))

/** Ein umbenanntes Monster merkt sich, woher es kommt. */
export function editCombatant(combat: Combat, id: string, changes: Omit<Template, 'kind'>): Combat {
  const target = combat.combatants.find((c) => c.id === id)
  if (!target) return combat
  const origin = baseName(target.name)
  const renamed = target.kind === 'monster' && !target.basedOn && baseName(changes.name) !== origin
  const next = { ...target, ...(renamed ? { basedOn: origin } : {}), ...changes, hp: Math.min(target.hp, changes.maxHp) }
  if (next.roll !== undefined) next.initiative = next.roll + next.initiativeBonus
  return place(combat, next)
}

/** Dauer eines Effekts */
export type Duration = Pick<Condition, 'rounds' | 'by' | 'at' | 'heldBy' | 'save'>

/**
 * Setzt eine Condition oder ersetzt die vorhandene gleichen Namens. Exhaustion steigt dabei um eine Stufe. Neue
 * Concentration = neuer Zauber: Die offenen Saves und die Effekte des alten enden.
 */
export const setCondition = (combat: Combat, id: string, name: string, options: Duration = {}): Combat =>
  update(name === CONCENTRATION ? dropEffects(combat, (k) => k.heldBy === id) : combat, id, (c) => {
    const current = c.conditions.find((k) => k.name === name)
    const condition = {
      name,
      ...(options.rounds && options.rounds > 0
        ? {
            rounds: options.rounds,
            ...(options.by && options.by !== id ? { by: options.by } : {}),
            ...(options.at ? { at: options.at } : {}),
          }
        : {}),
      ...(options.heldBy && name !== CONCENTRATION ? { heldBy: options.heldBy } : {}),
      ...(options.save ? { save: options.save } : {}),
      // Trifft es jemanden in seinem eigenen Zug, würfelt er an dessen Ende schon
      ...(options.save && !options.save.at && combat.activeId === id ? { saveDue: true as const } : {}),
      ...(name === EXHAUSTION ? { level: Math.min(MAX_EXHAUSTION, exhaustionOf(c) + 1) } : {}),
    }
    const conditions = current ? c.conditions.map((k) => (k.name === name ? condition : k)) : [...c.conditions, condition]
    return exhaust({
      ...(name === CONCENTRATION ? withSaves(c, []) : c),
      conditions: INCAPACITATING.includes(name) ? conditions.filter((k) => k.name !== CONCENTRATION) : conditions,
    })
  })

export const removeCondition = (combat: Combat, id: string, name: string): Combat =>
  update(combat, id, (c) => ({ ...c, conditions: c.conditions.filter((k) => k.name !== name) }))

/** Hakt die Reaction ab oder gibt sie zurück. */
export const toggleReaction = (combat: Combat, id: string): Combat =>
  update(combat, id, ({ reacted, ...c }) => (reacted ? c : { ...c, reacted: true }))

/** Der Save dieses Zuges ist misslungen, der Effekt bleibt. Geschafft heißt removeCondition. */
export const failSave = (combat: Combat, id: string, name: string): Combat =>
  update(combat, id, (c) => ({
    ...c,
    conditions: c.conditions.map((k) => {
      if (k.name !== name) return k
      const { saveDue: _, ...rest } = k
      return rest
    }),
  }))

/** Ein leerer Text löscht die Notiz. */
export const setNote = (combat: Combat, id: string, text: string): Combat =>
  update(combat, id, ({ note: _, ...c }) => (text.trim() ? { ...c, note: text.trim() } : c))

function withCounters(c: Combatant, counters: Counter[]): Combatant {
  const { counters: _, ...rest } = c
  return counters.length ? { ...rest, counters } : rest
}

/** So viele Kästchen passen noch auf eine Karte. */
export const MAX_USES = 10

/** Gleicher Name ersetzt den alten Zähler. */
export const addCounter = (combat: Combat, id: string, counter: Counter): Combat =>
  update(combat, id, (c) =>
    withCounters(c, [
      ...(c.counters ?? []).filter((k) => k.name !== counter.name),
      { ...counter, max: Math.max(1, Math.min(MAX_USES, counter.max)) },
    ]),
  )

export const removeCounter = (combat: Combat, id: string, name: string): Combat =>
  update(combat, id, (c) => withCounters(c, (c.counters ?? []).filter((k) => k.name !== name)))

/** Beantwortet auch einen offenen Recharge-Wurf: 0 = aufgefüllt, unverändert = nicht geschafft. */
export const setCounterUsed = (combat: Combat, id: string, name: string, used: number): Combat =>
  update(combat, id, (c) =>
    withCounters(c, (c.counters ?? []).map((k) =>
      k.name === name ? { ...unused(k), used: Math.max(0, Math.min(k.max, used)) } : k,
    )),
  )
