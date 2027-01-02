import { useId } from 'react'

/** So lang darf ein Text werden: Der Speicher im Browser fasst für alle Adventures zusammen nur rund 5 MB. */
const MAX_LINE = 80
const MAX_TEXT = 5000

interface Props {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  /** Vorschläge, freier Text bleibt möglich */
  options?: string[]
  multiline?: boolean
}

export function TextField({ label, value, onChange, placeholder, options = [], multiline }: Props) {
  const listId = useId()
  return (
    <label className="field">
      <span>{label}</span>
      {multiline ? (
        <textarea value={value} maxLength={MAX_TEXT} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <input
          value={value} maxLength={MAX_LINE} placeholder={placeholder} autoComplete="off"
          list={options.length ? listId : undefined} onChange={(e) => onChange(e.target.value)}
        />
      )}
      {options.length > 0 && <datalist id={listId}>{options.map((o) => <option key={o} value={o} />)}</datalist>}
    </label>
  )
}
