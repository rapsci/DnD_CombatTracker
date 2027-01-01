import { useEffect, useRef } from 'react'

/** Schlüssel: Taste in Kleinbuchstaben, mit Strg/Cmd davor "ctrl+", mit Umschalt danach "shift+", z. B. "ctrl+shift+z" */
type Shortcuts = Record<string, () => void>

/** In diesen Feldern gehören die Tasten dem Text, auch das Undo des Browsers. */
const TYPING = 'input:not([type="checkbox"]), select, textarea'
/** Führen auch aus einem Feld oder Dialog heraus */
const EVERYWHERE = ['ctrl+k']

export function useShortcuts(shortcuts: Shortcuts): void {
  const current = useRef(shortcuts)
  useEffect(() => {
    current.current = shortcuts
  })

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.altKey) return
      const key = `${e.ctrlKey || e.metaKey ? 'ctrl+' : ''}${e.shiftKey ? 'shift+' : ''}${e.key.toLowerCase()}`
      if (!Object.hasOwn(current.current, key)) return
      // Hinter einem offenen Dialog soll der Kampf nicht weiterlaufen
      const busy = (e.target instanceof Element && e.target.matches(TYPING)) || document.querySelector('dialog[open]')
      if (busy && !EVERYWHERE.includes(key)) return
      e.preventDefault()
      current.current[key]()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
}
