import {
  cycleSkill, proficiencyOf, saveOf, savesOf, SKILLS, skillOf, stepAbility, toggleSave, withAbilities,
} from '../domain/sheet'
import { ABILITIES, modifierOf } from '../domain/srd'
import type { PartyMember } from '../domain/types'
import type { ChangeMember } from './CharacterSheet'
import { signed } from './text'

const NAMES = ['Strength', 'Dexterity', 'Constitution', 'Intelligence', 'Wisdom', 'Charisma']

type Training = 'none' | 'proficient' | 'expertise'

/** Je Ability ein Kreis, darunter ihr Save und ihre Skills. Alles lässt sich dort ändern, wo es steht. */
export function Abilities({ member, change }: { member: PartyMember; change: ChangeMember }) {
  const shown = withAbilities(member)
  const sheet = shown.sheet!
  const saves = savesOf(shown)

  return (
    <>
      <p className="hint">Set the circles with − and +. Tap a line until its number matches your sheet.</p>
      <p className="hint legend">
        <span><Dot training="proficient" /> Proficient, adds {signed(proficiencyOf(member))}</span>
        <span><Dot training="expertise" /> Expertise, adds it twice</span>
      </p>
      <ul className={member.sheet?.abilities ? 'ability-blocks' : 'ability-blocks unset'}>
        {ABILITIES.map((ability, i) => {
          const name = NAMES[i]
          const score = sheet.abilities![i]
          const skills = SKILLS.filter(([, of]) => of === ability)
          return (
            <li key={ability}>
              <h4>{name}</h4>
              <div className="orb">
                <button aria-label={`Lower ${name}`} onClick={() => change((m) => stepAbility(m, ability, -1))}>−</button>
                <output aria-label={name}>
                  <strong>{signed(modifierOf(score))}</strong>
                  {!sheet.byModifier && <small>{score}</small>}
                </output>
                <button aria-label={`Raise ${name}`} onClick={() => change((m) => stepAbility(m, ability, 1))}>+</button>
              </div>
              <Line
                name="Save" label={`${name} save`} value={saveOf(shown, ability)!} training={saves.includes(ability) ? 'proficient' : 'none'}
                onTap={() => change((m) => toggleSave(m, ability))}
              />
              {skills.length > 0 && (
                <div className="ability-skills">
                  {skills.map(([skill]) => {
                    const known = sheet.skills?.find((s) => s.name === skill)
                    return (
                      <Line
                        key={skill} name={skill} value={skillOf(shown, skill)!}
                        training={known ? (known.expertise ? 'expertise' : 'proficient') : 'none'}
                        onTap={() => change((m) => cycleSkill(m, skill))}
                      />
                    )
                  })}
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </>
  )
}

const Dot = ({ training }: { training: Training }) => <i className={`training ${training}`} aria-hidden="true" />

interface LineProps {
  name: string
  /** für Screenreader, falls der Name allein nicht reicht */
  label?: string
  value: number
  training: Training
  onTap: () => void
}

/** Sieht aus wie Text, die ganze Zeile lässt sich antippen */
function Line({ name, label = name, value, training, onTap }: LineProps) {
  return (
    <button
      className={training === 'none' ? 'score-line' : 'score-line trained'} aria-pressed={training !== 'none'}
      aria-label={`${label} ${signed(value)}${training === 'expertise' ? ', expertise' : ''}`} onClick={onTap}
    >
      <Dot training={training} />
      <span>{name}</span>
      <b>{signed(value)}</b>
    </button>
  )
}
