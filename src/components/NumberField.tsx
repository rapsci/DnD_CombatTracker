interface Props {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  disabled?: boolean
  /** auch Kommazahlen, z. B. 0.5 GP */
  decimal?: boolean
  /** auch negative: Die Zifferntastatur am iPhone hat kein Minus */
  signed?: boolean
}

export function NumberField({ label, value, onChange, placeholder, disabled, decimal, signed }: Props) {
  return (
    <label className="field">
      <span>{label}</span>
      <input
        type="number" inputMode={signed ? undefined : decimal ? 'decimal' : 'numeric'} step={decimal ? 'any' : undefined} value={value}
        placeholder={placeholder} disabled={disabled} onChange={(e) => onChange(e.target.value)}
        // "+3" vom Bogen abgeschrieben: Mit dem Plus wäre das Feld für den Browser keine Zahl und damit leer
        onBeforeInput={(e) => (e.nativeEvent as InputEvent).data === '+' && e.preventDefault()}
      />
    </label>
  )
}
