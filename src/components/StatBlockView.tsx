import { ABILITIES, modifierOf, type StatBlock } from '../domain/srd'
import { RichLine, RichText } from './RichText'
import { signed } from './text'

/** Ability Scores mit Modifikator und Save, in der Reihenfolge von ABILITIES. noScores = nur die Modifikatoren sind bekannt */
export function AbilityGrid({ abilities, noScores }: Pick<StatBlock, 'abilities'> & { noScores?: boolean }) {
  return (
    <ul className="abilities" aria-label="Ability scores">
      {abilities.map(([score, save], i) => (
        <li key={ABILITIES[i]}>
          <small>{ABILITIES[i]}{!noScores && ` ${score}`}</small>
          <strong>{signed(modifierOf(score))}</strong>
          {/* hervorgehoben, wenn der Save besser ist als der Wert allein */}
          <small className={save === modifierOf(score) ? undefined : 'trained'}>Save {signed(save)}</small>
        </li>
      ))}
    </ul>
  )
}

/** Die ganze Karte eines Monsters, in der Reihenfolge des SRD. Den Namen zeigt, wer sie einbaut. */
export function StatBlockView({ block }: { block: StatBlock }) {
  return (
    <div className="stats">
      <p className="line">{block.line}</p>
      <dl className="facts">
        <div><dt>AC</dt><dd>{block.ac}</dd></div>
        <div><dt>HP</dt><dd>{block.hp}</dd></div>
        <div><dt>Initiative</dt><dd>{block.initiative}</dd></div>
        <div><dt>Speed</dt><dd>{block.speed}</dd></div>
      </dl>
      <AbilityGrid abilities={block.abilities} />
      <dl className="facts">
        {block.details.map(([label, text]) => (
          <div key={label}><dt>{label}</dt><dd><RichLine text={text} /></dd></div>
        ))}
      </dl>
      {block.sections.map(({ name, intro, entries }) => (
        <section key={name}>
          <h3>{name}</h3>
          {intro && <p className="line">{intro}</p>}
          {entries.map(([title, text], i) => <RichText key={i} lead={title} text={text} />)}
        </section>
      ))}
    </div>
  )
}
