import { titleCase } from '../domain/identity'

interface Props<T extends string> {
  label: string
  value: T | ''
  onChange: (value: T | '') => void
  options: readonly T[]
  /** Text für "nichts gewählt" */
  none: string
}

export function SelectField<T extends string>({ label, value, onChange, options, none }: Props<T>) {
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value as T | '')}>
        <option value="">{none}</option>
        {options.map((o) => (
          <option key={o} value={o}>{titleCase(o)}</option>
        ))}
      </select>
    </label>
  )
}
