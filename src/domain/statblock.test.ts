import { describe, expect, it } from 'vitest'
import { loadSrd } from '../storage/srd'
import { SRD_MONSTERS } from './monsters'
import { ABILITIES, modifierOf, type StatBlock } from './srd'
import { parseStatBlock } from './statblock'

const blocks = await loadSrd('statblocks')
const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`)
const plain = (text: string) => text.replace(/\*\*|_/g, '')

/** So kommt eine Karte beim Kopieren an: ohne Auszeichnung, die Attribute zeilenweise */
const asText = (name: string, b: StatBlock) => [
  name, b.line, `AC ${b.ac} Initiative ${b.initiative}`, `HP ${b.hp}`, `Speed ${b.speed}`, 'Mod Save',
  ...b.abilities.map(([score, save], i) => `${ABILITIES[i]}\t${score}\t${signed(modifierOf(score))}\t${signed(save)}`),
  ...b.details.map(([label, text]) => `${label} ${text}`),
  ...b.sections.flatMap((s) => [s.name, ...(s.intro ? [s.intro] : []), ...s.entries.map(([title, text]) => `${title}. ${plain(text)}`)]),
].join('\n')

const withoutMarks = (b: StatBlock): StatBlock => ({
  ...b, sections: b.sections.map((s) => ({ ...s, entries: s.entries.map(([title, text]) => [title, plain(text)]) })),
})

describe('parseStatBlock', () => {
  it('reads every stat block of the SRD from plain text', () => {
    for (const source of SRD_MONSTERS) {
      const { monster, problems } = parseStatBlock(asText(source.name, blocks[source.name]))
      const { stats, ...values } = monster
      // Druckfehler im SRD: 8,000 statt 8,400 XP. Die App leitet die XP aus der CR ab.
      if (source.name === 'Archmage') delete values.xp
      // Die Giant Fly ist ein Reittier, sie hat auch im SRD keine Actions
      expect([source.name, problems]).toEqual([source.name, source.name === 'Giant Fly' ? ['No actions found.'] : []])
      expect(values).toEqual(source)
      expect(withoutMarks(stats!)).toEqual(withoutMarks(blocks[source.name]))
    }
  })

  it('sets the spells and rolls in italics again', () => {
    const wrong = SRD_MONSTERS.flatMap(({ name }) => {
      const { stats } = parseStatBlock(asText(name, blocks[name])).monster
      const names = (b: StatBlock) => b.sections.flatMap((s) => s.entries.flatMap(([, text]) =>
        [...text.matchAll(/_([^_]+)_/g)].flatMap((m) => m[1].split(/,\s*/)).filter(Boolean)))
      const [got, want] = [names(stats!), names(blocks[name])]
      return got.join('|') === want.join('|') ? [] : [`${name}: -${want.filter((x) => !got.includes(x))} +${got.filter((x) => !want.includes(x))}`]
    })
    expect(wrong).toEqual([])
  })

  // Erfundene Monster im Aufbau anderer Quellen, echte sind nicht frei lizenziert
  const OLD = `
Monster Manual
Cave Watcher
Large aberration, lawful evil
Armor Class
18 (natural armor)
Hit Points
180 (19d10 + 76)
Speed
0 ft., fly 20 ft. (hover)
STR
10 (+0)
DEX
14 (+2)
CON
18 (+4)
INT
17 (+3)
WIS
15 (+2)
CHA
7 (−2)
Saving Throws INT +8, WIS +7
Skills Perception +12
Damage Resistances cold
Damage Immunities poison
Condition Immunities prone
Senses darkvision 120 ft., passive Perception 22
Languages Deep Speech, Undercommon
Challenge 13 (10,000 XP)
Proficiency Bonus +5
Numbing Cone. The watcher’s central eye creates a 150-foot cone.
Hover Sense (Recharge 5-6). It knows where
every creature within 30 feet is. Invisible creatures
Included.
Actions
Bite. Melee Weapon Attack: +5 to hit, reach 5 ft., one target. Hit: 14 (4d6) piercing damage.
Rays. The watcher shoots three of the following rays:
1. Sleep Ray. The target must succeed on a DC 16 Wisdom saving throw.
2. Push Ray. The target moves 10 feet.
Legendary Actions
The watcher can take 3 legendary actions, using the Ray option below.
Ray. The watcher uses one random ray.
Habitat: Underdark`

  it('reads the older layout with values on their own line', () => {
    const { monster, problems } = parseStatBlock(OLD)
    const { stats, ...values } = monster
    expect(problems).toEqual([])
    expect(values).toEqual({ name: 'Cave Watcher', hp: 180, ac: 18, init: 2, type: 'aberration', cr: '13', legendary: { actions: 3 } })
    expect(stats!.abilities).toEqual([[10, 0], [14, 2], [18, 4], [17, 8], [15, 7], [7, -2]])
    expect(stats!.details).toEqual([
      ['Skills', 'Perception +12'], ['Resistances', 'cold'], ['Immunities', 'poison; prone'],
      ['Senses', 'darkvision 120 ft., passive Perception 22'], ['Languages', 'Deep Speech, Undercommon'],
      ['CR', '13 (10,000 XP); PB +5'],
    ])
    expect(stats!.sections.map((s) => [s.name, s.entries.map(([name]) => name)])).toEqual([
      ['Traits', ['Numbing Cone', 'Hover Sense (Recharge 5-6)']], ['Actions', ['Bite', 'Rays']], ['Legendary Actions', ['Ray']],
    ])
    expect(stats!.sections[0].entries[1][1]).toBe('It knows where every creature within 30 feet is. Invisible creatures Included.')
    expect(stats!.sections[1].entries[1][1].split('\n')).toHaveLength(3)
  })

  it('puts lines together that were cut in the middle, as in a PDF', () => {
    const cut = (text: string) => text.replace(/(.{45,60}) /g, '$1\n')
    const shape = (b: StatBlock) => b.sections.map((s) => [s.name, s.entries.map(([name, text]) => [name, plain(text).replace(/\s+/g, ' ')])])
    const wrong = SRD_MONSTERS.filter(({ name }) => {
      const { stats } = parseStatBlock(cut(asText(name, blocks[name]))).monster
      return JSON.stringify(shape(stats!)) !== JSON.stringify(shape(blocks[name]))
    })
    expect(wrong.map((m) => m.name)).toEqual([])
  })

  it('reads ability scores in one row and takes the initiative from Dexterity', () => {
    const { monster, problems } = parseStatBlock(`Mud Beast
Medium beast, unaligned
Armor Class 11
Hit Points 1,022 (30d8)
Speed 30 ft.
STR DEX CON INT WIS CHA
10 (+0) 7 (-2) 18 (+4) 3 (-4) 15 (+2) 7 (-2)
Senses passive Perception 12
Languages —
Challenge 1/2 (100 XP)
Actions
Slam. It hits.`)
    expect([problems, monster.hp, monster.init, monster.cr, monster.stats!.initiative]).toEqual([[], 1022, -2, '1/2', '−2 (8)'])
  })

  it('takes XP only when they differ from the CR', () => {
    const block = asText('Ogre', blocks.Ogre)
    expect(parseStatBlock(block.replace('XP 450', 'XP 700')).monster.xp).toBe(700)
    expect(parseStatBlock(block).monster.xp).toBeUndefined()
  })

  it('says what is missing instead of guessing', () => {
    const { monster, problems } = parseStatBlock('Grumpy Cat\nIt scratches.')
    expect(monster.name).toBe('Grumpy Cat')
    expect(problems).toHaveLength(6)
    expect(parseStatBlock('').problems[0]).toBe('No name found.')
  })
})
