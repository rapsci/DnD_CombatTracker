import { describe, expect, it } from 'vitest'
import { parseInline, parseText } from './richtext'

const links = (text: string, self?: string) =>
  parseInline(text, self).flatMap((part) => (part.kind === 'link' ? [`${part.ref.kind}:${part.ref.name}`] : []))

describe('parseInline', () => {
  it('reads bold, italic and the lead-in at the start', () => {
    expect(parseInline('_Speed 0._ You are **slow** and _very_ sad.')).toEqual([
      { kind: 'lead', text: 'Speed 0.' }, { kind: 'text', text: ' You are ' }, { kind: 'strong', text: 'slow' },
      { kind: 'text', text: ' and ' }, { kind: 'em', text: 'very' }, { kind: 'text', text: ' sad.' },
    ])
  })

  it('reads a bold lead-in', () => {
    expect(parseInline('**_Slam._** It hits.')[0]).toEqual({ kind: 'lead', text: 'Slam.' })
  })

  it('links every spell in a list', () => {
    expect(links('**At Will:** _Detect Magic, Light_, _Hold Monster_')).toEqual([
      'spell:Detect Magic', 'spell:Light', 'spell:Hold Monster',
    ])
    expect(parseInline('_Bless, Sanctuary_').map((part) => part.text)).toEqual(['Bless', ', ', 'Sanctuary'])
  })

  it('links conditions, items, monsters and quoted rules', () => {
    expect(links('The target has the Prone condition.')).toEqual(['rule:Prone'])
    expect(links('See _Bag of Holding_ and **Giant Fly**.')).toEqual(['item:Bag of Holding', 'monster:Giant Fly'])
    expect(links('_See also_ "Hit Points" and "Breaking Objects."')).toEqual(['rule:Hit Points', 'rule:Breaking Objects'])
  })

  it('follows fixed links to rules', () => {
    expect(links('[[Attack]] and [[Nothing]]')).toEqual(['rule:Attack'])
    expect(parseInline('[[Nothing]]')).toEqual([{ kind: 'text', text: 'Nothing' }])
  })

  it('keeps the text complete and never links to itself', () => {
    const text = 'While you have the Prone condition, see "Breaking Objects."'
    expect(parseInline(text).map((part) => part.text).join('')).toBe(text)
    expect(links(text, 'Prone')).toEqual(['rule:Breaking Objects'])
  })
})

describe('parseText', () => {
  it('splits paragraphs, lines, headings and lists', () => {
    expect(parseText('One\nTwo\n\n### Head\n\n- a\n- b\n  - c\n\n1. x').map((b) =>
      b.kind === 'paragraph' ? b.lines.length : b.kind === 'list' ? [b.ordered, b.items.map((i) => i.nested)] : b.kind,
    )).toEqual([2, 'heading', [false, [false, false, true]], [true, [false]]])
  })

  it('reads tables with empty cells and subheadings', () => {
    const [table] = parseText('|  | Score |\n| --- |\n| Group |\n| STR | 10 |\n| DEX |  |')
    expect(table.kind === 'table' && [table.head.length, table.rows.map((row) => row.length)]).toEqual([2, [1, 2, 2]])
  })
})
