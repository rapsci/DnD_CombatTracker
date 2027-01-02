interface Props {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  disabled?: boolean
  /** auch Kommazahlen, z. B. 0.5 GP */
  decimal?: boolean
}

export function NumberField({ label, value, onChange, placeholder, disabled, decimal }: Props) {
  return (
    <label className="field">
      <span>{label}</span>
      <input
        type="number" inputMode={decimal ? 'decimal' : 'numeric'} step={decimal ? 'any' : undefined} value={value}
        placeholder={placeholder} disabled={disabled} onChange={(e) => onChange(e.target.value)}
      />
    </label>
  )
}
