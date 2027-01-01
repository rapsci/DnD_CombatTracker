import { DM_SCREEN, partText } from '../domain/screen'
import { titleOf } from '../domain/srd'
import { Missing } from './EntryView'
import { RichText } from './RichText'
import { useSrd } from './useSrd'
import { useWide } from './useWide'

/** Das Wichtigste auf einer Seite. Am Handy sind die Kästen zu, damit man den richtigen schnell findet. */
export function DmScreen() {
  const wide = useWide()
  const rules = useSrd('rules')
  if (!rules) return <Missing data={rules} />
  const text = (name: string) => rules.find((r) => r.name === name)?.text ?? ''
  return (
    <div className="screen">
      {DM_SCREEN.map(({ title, parts }) => (
        <details key={title} className="panel" open={wide}>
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
  )
}
