interface Props {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
}

export function NumberField({ label, value, onChange, placeholder }: Props) {
  return (
    <label className="field">
      <span>{label}</span>
      <input type="number" inputMode="numeric" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}
