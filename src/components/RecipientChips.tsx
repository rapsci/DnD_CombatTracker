import { allMembers, isDead } from '../domain/adventures'
import type { Adventure } from '../domain/types'

interface Props {
  adventure: Adventure
  label: string
  /** IDs der gewählten Charaktere */
  value: string[]
  onChange: (ids: string[]) => void
}

/** Wählt, welche Charaktere etwas bekommen */
export function RecipientChips({ adventure, label, value, onChange }: Props) {
  return (
    <div className="chips" role="group" aria-label={label}>
      {allMembers(adventure).map((m) => {
        const chosen = value.includes(m.id)
        return (
          <button
            key={m.id} type="button" className="chip" aria-pressed={chosen}
            onClick={() => onChange(chosen ? value.filter((id) => id !== m.id) : [...value, m.id])}
          >
            {m.name}{isDead(m) && ' (dead)'}
          </button>
        )
      })}
    </div>
  )
}
