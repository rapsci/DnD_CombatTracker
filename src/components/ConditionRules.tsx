import { useContext } from 'react'
import { effectRef } from '../domain/conditions'
import { partText } from '../domain/screen'
import { Lookup } from './Lookup'
import { RichText } from './RichText'
import { useSrd } from './useSrd'

/** Was die Conditions auf der Karte bewirken. Zauber sind lang, sie öffnen sich auf Antippen. */
export function ConditionRules({ names }: { names: string[] }) {
  const rules = useSrd('rules')
  const open = useContext(Lookup)
  return (
    <div className="panel-inline condition-rules">
      {names.map((name) => {
        const ref = effectRef(name)
        if (!ref) return null
        const text = ref.kind === 'rule' && rules?.find((r) => r.name === ref.name)?.text
        return text
          ? (
            <section key={name}>
              <h4>{name}</h4>
              <RichText text={partText(text, { rule: ref.name })} self={ref.name} />
            </section>
          )
          : <button key={name} onClick={() => open(ref)}>{name}: read {ref.kind === 'spell' ? `the spell ${ref.name}` : 'the rule'}</button>
      })}
    </div>
  )
}
