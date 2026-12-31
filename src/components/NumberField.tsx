interface Props {
  label: string
  value: string
  onChange: (value: string) => void
}

export function NumberField({ label, value, onChange }: Props) {
  return (
    <label className="field">
      <span>{label}</span>
      <input type="number" inputMode="numeric" value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}
