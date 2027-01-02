import { describe, expect, it } from 'vitest'
import { loadSrd } from '../storage/srd'
import { DM_SCREEN, partText } from './screen'

const rules = await loadSrd('rules')
const text = (rule: string) => rules.find((r) => r.name === rule)?.text ?? ''

describe('DM screen', () => {
  it('finds a text for every part', () => {
    const missing = DM_SCREEN.flatMap((panel) => panel.parts).filter((part) => !partText(text(part.rule), part))
    expect(missing).toEqual([])
  })

  it('takes only the table or section it asks for', () => {
    const dcs = partText(text('Ability Checks'), { rule: 'Ability Checks', table: 'Typical Difficulty Classes' })
    expect(dcs.split('\n').every((line) => line.startsWith('|'))).toBe(true)
    expect(dcs).toContain('| Very easy | 5 |')
    const saves = partText(text('Dropping to 0 Hit Points'), { rule: '', section: 'Death Saving Throws' })
    expect(saves).toContain('Three Successes/Failures')
    expect(saves).not.toContain('###')
  })

  it('sorts the skills by ability', () => {
    const part = DM_SCREEN.find((panel) => panel.title === 'Skills')!.parts[0]
    const rows = partText(text(part.rule), part).split('\n').slice(2).map((row) => row.split('|').map((cell) => cell.trim()))
    expect(rows).toHaveLength(18)
    expect([...new Set(rows.map((row) => row[2]))]).toEqual(['Strength', 'Dexterity', 'Intelligence', 'Wisdom', 'Charisma'])
    expect(rows.slice(0, 4).map((row) => row[1])).toEqual(['Athletics', 'Acrobatics', 'Sleight of Hand', 'Stealth'])
  })

  it('drops references to the book and links the actions', () => {
    expect(partText(text('Dim Light'), { rule: 'Dim Light', first: true })).toBe('An area with Dim Light is Lightly Obscured.')
    expect(partText(text('Actions'), { rule: 'Actions', table: 'Actions', links: true })).toContain('| [[Dash]] |')
  })
})
