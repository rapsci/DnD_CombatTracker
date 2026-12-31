import type { Side } from '../domain/types'

export function SideToggle({ value, onChange }: { value: Side; onChange: (side: Side) => void }) {
  return (
    <div className="row" role="group" aria-label="Side">
      {(['enemy', 'ally'] as const).map((s) => (
        <button type="button" key={s} aria-pressed={value === s} onClick={() => onChange(s)}>
          {s === 'enemy' ? 'Enemy' : 'Ally'}
        </button>
      ))}
    </div>
  )
}
