import { describe, expect, it } from 'vitest'
import { limitedUses } from './limits'

const uses = (...titles: string[]) =>
  limitedUses({ sections: [{ name: 'Actions', entries: titles.map((t) => [t, 'It happens. 1/Day Each: Light']) }] })

describe('limitedUses', () => {
  it('reads recharge and uses per day from the titles', () => {
    expect(uses(
      'Ember Spit (Recharge 5–6)', 'Stomp (Recharge 6)', 'Howl (Recharge 4-6)', 'Blink (3/Day)', 'Hex (1/Day; Requires a Doll)',
      'Glide (Bat Form Only; 2/Day)', 'Murk (Recharge after a Short or Long Rest)',
    )).toEqual([
      { name: 'Ember Spit', max: 1, recharge: 5 }, { name: 'Stomp', max: 1, recharge: 6 }, { name: 'Howl', max: 1, recharge: 4 },
      { name: 'Blink', max: 3 }, { name: 'Hex', max: 1 }, { name: 'Glide', max: 2 }, { name: 'Murk', max: 1 },
    ])
  })

  it('leaves out everything without a limit, spell lists and Legendary Resistance', () => {
    expect(uses('Claw', 'Fly (Bat Form Only)', 'Spellcasting', 'Legendary Resistance (3/Day, or 4/Day in Lair)')).toEqual([])
  })

  it('counts an ability with the same name once', () => {
    expect(uses('Blink (3/Day)', 'Blink (3/Day)')).toHaveLength(1)
  })
})
