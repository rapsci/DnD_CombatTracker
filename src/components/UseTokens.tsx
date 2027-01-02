import { useContext } from 'react'
import { ruleOf, type Use } from '../domain/sheet'
import type { PartyMember } from '../domain/types'
import { Lookup } from './Lookup'

/** Bis hier passt ein Stein je Einsatz in eine Zeile, darüber zählt ein Zähler, z. B. bei Lay On Hands */
const MAX_PIPS = 10

const refillText = ({ short, slot }: Use) =>
  (slot ? `1 token casts a level ${slot} spell, ` : '') +
  (short === 'all' ? 'back on a short rest' : short ? '1 back on a short rest' : 'back on a long rest')

interface Props {
  member: PartyMember
  uses: Use[]
  onUsed: (name: string, used: number) => void
  /** ohne Auffüllregel, im Kampf zählt nur, was da ist */
  compact?: boolean
}

/** Power Tokens: ein heller Stein je verfügbarem Einsatz. Antippen gibt einen aus, ein leerer kommt zurück. Der Name erklärt ihn. */
export function UseTokens({ member, uses, onUsed, compact }: Props) {
  const openLookup = useContext(Lookup)
  return (
    <ul className="uses">
      {uses.filter((u) => u.max > 0).map((u) => {
        const left = u.max - u.used
        const rule = ruleOf(member, u.name)
        const title = `${u.name}${u.name === 'Pact Magic slots' ? ` (level ${u.slot})` : ''}`
        return (
          <li key={u.name} role="group" aria-label={`${u.name}, ${left} of ${u.max} left`}>
            <span className="entry">
              {rule
                ? <button className="link named" title="What is this?" onClick={() => openLookup(rule)}>{title}</button>
                : <strong>{title}</strong>}
              {!compact && <small>{refillText(u)}</small>}
            </span>
            {u.max > MAX_PIPS ? (
              <span className="stepper">
                <button aria-label={`Use 1 ${u.name}`} disabled={!left} onClick={() => onUsed(u.name, u.used + 1)}>−</button>
                <span><b>{left}</b> <small>of {u.max}</small></span>
                <button aria-label={`Give back 1 ${u.name}`} disabled={!u.used} onClick={() => onUsed(u.name, u.used - 1)}>+</button>
              </span>
            ) : (
              <span className="pips">
                {Array.from({ length: u.max }, (_, i) => i < left).map((there, i) => (
                  <button
                    key={i} className={there ? 'pip' : 'pip spent'} title={there ? 'Use' : 'Give back'}
                    aria-label={`${there ? 'Use' : 'Give back'} ${u.name}`}
                    onClick={() => onUsed(u.name, u.used + (there ? 1 : -1))}
                  />
                ))}
              </span>
            )}
          </li>
        )
      })}
    </ul>
  )
}
