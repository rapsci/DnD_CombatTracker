import { Icon } from './Icon'

/** Von links nach rechts; am Handy sind nur die ersten drei zu sehen */
const MONSTERS = ['dragon', 'undead', 'beast', 'aberration', 'fiend'] as const

/** Blasse Monster in der unteren Bildschirmhälfte, liegen hinter allem und reagieren auf nichts. */
export function Backdrop() {
  return (
    <div className="backdrop" aria-hidden="true">
      {MONSTERS.map((name) => <Icon key={name} name={name} />)}
    </div>
  )
}
