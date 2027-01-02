import { DM_SCREEN, partText } from '../domain/screen'
import { titleOf } from '../domain/srd'
import { Missing } from './EntryView'
import { RichText } from './RichText'
import { useSrd } from './useSrd'

const HALF = Math.ceil(DM_SCREEN.length / 2)
/** Getrennte Spalten: Ein offener Kasten schiebt nur die unter ihm weiter, am Handy bleibt die Reihenfolge */
const COLUMNS = [DM_SCREEN.slice(0, HALF), DM_SCREEN.slice(HALF)]

/** Das Wichtigste auf einer Seite. Die Kästen sind erst zu, damit man alle auf einen Blick sieht. */
export function DmScreen() {
  const rules = useSrd('rules')
  if (!rules) return <Missing data={rules} />
  const text = (name: string) => rules.find((r) => r.name === name)?.text ?? ''
  return (
    <div className="screen">
      {COLUMNS.map((boxes, column) => (
        <div key={column}>
          {boxes.map(({ title, parts }) => (
            <details key={title} className="panel">
              <summary><h2>{title}</h2></summary>
              <div className="parts">
                {parts.map((part, i) => {
                  const content = partText(text(part.rule), part)
                  const name = titleOf(part.rule)
                  if (part.fold) {
                    return (
                      <details key={i}>
                        <summary>{name}</summary>
                        <RichText text={content} self={part.rule} />
                      </details>
                    )
                  }
                  const whole = !part.table && !part.section && name !== title
                  return <RichText key={i} text={content} self={part.rule} lead={whole ? name : undefined} />
                })}
              </div>
            </details>
          ))}
        </div>
      ))}
    </div>
  )
}
