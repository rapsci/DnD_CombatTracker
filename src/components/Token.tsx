import { creatureTypeOf, roleOf, tokenNumber } from '../domain/identity'
import type { Template } from '../domain/types'
import { Icon } from './Icon'

interface Props {
  c: Pick<Template, 'name' | 'kind' | 'side' | 'type' | 'class'>
  down?: boolean
  /** zeigt den Totenschädel; wer nur am Boden liegt, behält sein Icon */
  dead?: boolean
}

/** Rund wie auf der Battlemap: Icon = Typ oder Klasse, Ring = Seite. Alles steht daneben auch als Text. */
export function Token({ c, down = false, dead = false }: Props) {
  const look = c.kind === 'pc' ? (c.class ?? 'hero') : (creatureTypeOf(c) ?? 'monster')
  const number = tokenNumber(c)
  return (
    <span className={`token ${roleOf(c)} ${down ? 'fallen' : ''}`} data-look={c.kind === 'pc' ? 'hero' : look} aria-hidden="true">
      <Icon name={dead ? 'dead' : look} />
      {number && <b>{number}</b>}
    </span>
  )
}
