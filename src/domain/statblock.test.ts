import { describe, expect, it } from 'vitest'
import { loadSrd } from '../storage/srd'
import { countersOf, defensesOf, SRD_MONSTERS } from './monsters'
import type { StatBlock } from './srd'
import { parseStatBlock, statBlockText } from './statblock'

const blocks = await loadSrd('statblocks')
const plain = (text: string) => text.replace(/\*\*|_/g, '')

const withoutMarks = (b: StatBlock): StatBlock => ({
  ...b, details: b.details.map(([label, text]) => [label, plain(text)]), sections: b.sections.map((s) => ({ ...s, entries: s.entries.map(([title, text]) => [title, plain(text)]) })),
})

describe('parseStatBlock', () => {
  it('reads every stat block of the SRD from plain text', () => {
    for (const source of SRD_MONSTERS) {
      const { monster, problems } = parseStatBlock(statBlockText(source.name, blocks[source.name]))
      const { stats, ...values } = monster
      // Druckfehler im SRD: 8,000 statt 8,400 XP. Die App leitet die XP aus der CR ab.
      if (source.name === 'Archmage') delete values.xp
      // Die Giant Fly ist ein Reittier, sie hat auch im SRD keine Actions
      expect([source.name, problems]).toEqual([source.name, source.name === 'Giant Fly' ? ['No actions found.'] : []])
      // Was sich aus der Karte ergibt, steht beim eingefügten Monster nicht extra
      const { limits: _, defenses = [], ...known } = source
      expect(values).toEqual(known)
      const named = { name: source.name, kind: 'monster' as const }
      expect(defensesOf(named, [monster])).toEqual(defenses.map(([label, text]) => [label, plain(text)]))
      expect(countersOf(monster)).toEqual(countersOf(source))
      expect(withoutMarks(stats!)).toEqual(withoutMarks(blocks[source.name]))
    }
  })

  it('sets the spells and rolls in italics again', () => {
    const wrong = SRD_MONSTERS.flatMap(({ name }) => {
      const { stats } = parseStatBlock(statBlockText(name, blocks[name])).monster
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
      const { stats } = parseStatBlock(cut(statBlockText(name, blocks[name]))).monster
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
    const block = statBlockText('Ogre', blocks.Ogre)
    expect(parseStatBlock(block.replace('XP 450', 'XP 700')).monster.xp).toBe(700)
    expect(parseStatBlock(block).monster.xp).toBeUndefined()
  })

  it('reads thousands with a comma or a space', () => {
    const read = (hp: string, cr: string) => {
      const { monster } = parseStatBlock(statBlockText('Ogre', blocks.Ogre).replace(/^HP .*$/m, `HP ${hp}`).replace(/^CR .*$/m, cr))
      return [monster.hp, monster.cr, monster.xp]
    }
    expect(read('190 (20d10 + 80)', 'CR 13 (XP 10 000, or 11 500 in Lair; PB +5)')).toEqual([190, '13', undefined])
    expect(read('1 022 (30d8)', 'Challenge 13 (10 000 XP)')).toEqual([1022, '13', undefined])
    expect(read('1,022 (30d8)', 'CR 13 (XP 12 500; PB +5)')).toEqual([1022, '13', 12500])
    expect(read('59 (7d10 + 21)', 'Challenge 3 700 XP')).toEqual([59, '3', undefined])
  })

  it('names entries without a description and keeps them when the text is edited', () => {
    const { monster, problems } = parseStatBlock(`Bog Lurker
Large Aberration, Neutral
AC 15 Initiative +1 (11)
HP 60 (8d10 + 16)
Speed 20 ft.
STR 16 +3 +3
DEX 12 +1 +1
CON 14 +2 +2
INT 6 −2 −2
WIS 10 +0 +0
CHA 8 −1 −1
Senses Passive Perception 10
Languages None
CR 3 (XP 700; PB +2)
Actions
Multiattack.
Slap.
Legendary Actions
Legendary Action Uses: 3 (4 in Lair).
Hop.`)
    expect(problems).toEqual(['No description for Multiattack, Slap, Hop. Your source may only list the names.'])
    const text = statBlockText('Bog Lurker', monster.stats!)
    expect(parseStatBlock(text).monster).toEqual(monster)
    const edited = parseStatBlock(text.replace('Slap.', 'Slap. Melee Attack Roll: +5, reach 10 ft. Hit: 7 (1d8 + 3) Bludgeoning damage.'))
    expect(edited.problems[0]).toContain('No description for Multiattack, Hop.')
    expect(edited.monster.stats!.sections[0].entries[1][1]).toContain('_Hit:_ 7 (1d8 + 3)')
  })

  it('reads the same card again from the text of an older layout', () => {
    const { monster } = parseStatBlock(OLD)
    expect(parseStatBlock(statBlockText(monster.name, monster.stats!)).monster).toEqual(monster)
  })

  it('says what is missing instead of guessing', () => {
    const { monster, problems } = parseStatBlock('Grumpy Cat\nIt scratches.')
    expect(monster.name).toBe('Grumpy Cat')
    expect(problems).toHaveLength(6)
    expect(parseStatBlock('').problems[0]).toBe('No name found.')
  })
})
