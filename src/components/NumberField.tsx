interface Props {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  disabled?: boolean
}

export function NumberField({ label, value, onChange, placeholder, disabled }: Props) {
  return (
    <label className="field">
      <span>{label}</span>
      <input type="number" inputMode="numeric" value={value} placeholder={placeholder} disabled={disabled} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}
