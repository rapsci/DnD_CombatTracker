import { describe, expect, it } from 'vitest'
import { defensesIn, limitedUses } from '../domain/limits'
import { SRD_MONSTERS } from '../domain/monsters'
import { parseInline, parseText, type Block, type Inline } from '../domain/richtext'
import { ruleOf, usesOf } from '../domain/sheet'
import { CLASS_FEATURES, modifierOf, refOf, SRD_INDEX, titleOf } from '../domain/srd'
import { CLASS_NAMES } from '../domain/types'
import { loadSrd } from './srd'

const [statblocks, spells, items, gear, rules] = await Promise.all([
  loadSrd('statblocks'), loadSrd('spells'), loadSrd('items'), loadSrd('gear'), loadSrd('rules'),
])

const inlines = (block: Block): Inline[] =>
  block.kind === 'paragraph' ? block.lines.flat()
  : block.kind === 'heading' ? block.content
  : block.kind === 'list' ? block.items.flatMap((i) => i.content)
  : [...block.head, ...block.rows.flat()].flat()

describe('SRD data', () => {
  it('has a stat block with the same values for every monster', () => {
    expect(Object.keys(statblocks).sort()).toEqual(SRD_MONSTERS.map((m) => m.name).sort())
    for (const m of SRD_MONSTERS) {
      const b = statblocks[m.name]
      expect([m.name, parseInt(b.ac), parseInt(b.hp), Number(b.initiative.split(' ')[0].replace('−', '-'))])
        .toEqual([m.name, m.ac, m.hp, m.init])
      expect(b.details.find(([label]) => label === 'CR')?.[1].split(' ')[0]).toBe(m.cr)
      expect(b.line.toLowerCase()).toContain(m.type)
      expect(b.abilities).toHaveLength(6)
      // Ein Save liegt nie unter dem Wert allein, sonst ist beim Einlesen eine Spalte verrutscht
      for (const [score, save] of b.abilities) expect(save).toBeGreaterThanOrEqual(modifierOf(score))
    }
  })

  it('knows the limited uses and the defenses of every stat block', () => {
    for (const m of SRD_MONSTERS) {
      const block = statblocks[m.name]
      expect([m.name, m.limits ?? [], m.defenses ?? []]).toEqual([m.name, limitedUses(block), defensesIn(block)])
    }
  })

  it('lists every text in the index', () => {
    const names = (list: { name: string }[]) => list.map((x) => x.name)
    const index = (key: keyof typeof SRD_INDEX) => SRD_INDEX[key].map(([name]) => name)
    expect(index('spells')).toEqual(names(spells))
    expect(index('items')).toEqual(names(items))
    expect(index('gear')).toEqual(names(gear))
    expect(index('rules')).toEqual(names(rules))
  })

  it('explains every token a class has, and only classes link to their features', () => {
    for (const role of CLASS_NAMES) {
      const m = { id: 'm', name: 'X', kind: 'pc' as const, maxHp: 1, ac: 10, initiativeBonus: 0, class: role, level: 20 }
      for (const use of usesOf(m)) expect(ruleOf(m, use.name), `${role}: ${use.name}`).toBeDefined()
    }
    const features = new Set(CLASS_FEATURES.map((f) => f.rule))
    expect(rules.filter((r) => features.has(r.name)).map((r) => r.name)).toEqual(CLASS_FEATURES.map((f) => f.rule))
    const others = [...spells, ...items, ...gear, ...rules].filter((x) => !features.has(x.name))
    const wrong = others.flatMap((x) => parseText(x.text, x.name).flatMap(inlines)
      .flatMap((part) => (part.kind === 'link' && part.ref.kind === 'rule' && features.has(part.ref.name) ? [`${x.name}: ${part.text}`] : [])))
    expect(wrong).toEqual([])
  })

  it('links every spell a monster casts', () => {
    const missing = Object.entries(statblocks).flatMap(([name, { sections }]) =>
      sections.flatMap((s) => s.entries).filter(([title]) => title.includes('Spellcasting')).flatMap(([, text]) =>
        parseText(text).flatMap(inlines).filter((part) => part.kind === 'em').map((part) => `${name}: ${part.text}`)))
    expect(missing).toEqual([])
  })

  it('leaves no markdown in the shown text', () => {
    const texts = [
      ...[...spells, ...items, ...gear, ...rules].map((x) => [x.name, x.text]),
      ...Object.entries(statblocks).flatMap(([name, b]) => b.sections.flatMap((s) => s.entries.map(([, text]) => [name, text]))),
    ]
    const left = texts.flatMap(([name, text]) =>
      parseText(text).flatMap(inlines).filter((part) => /\*\*|_|^#|\|/.test(part.text)).map((part) => `${name}: ${part.text}`))
    expect(left).toEqual([])
  })

  it('links every condition to its rule and drops the group from titles', () => {
    expect(parseInline('Stunned and Exhaustion').filter((part) => part.kind === 'link')).toHaveLength(2)
    expect(refOf('prone', 'rule')).toEqual({ kind: 'rule', name: 'Prone' })
    expect([titleOf('Cover (Combat)'), titleOf("Assassin's Blood (150 GP)"), titleOf('Fireball')])
      .toEqual(['Cover', "Assassin's Blood (150 GP)", 'Fireball'])
  })
})
