import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'

/** So lange wartet ein Text nach dem letzten Tastendruck, in Millisekunden */
const PAUSE = 600

/**
 * Text, der sich von selbst speichert: nach einer kurzen Pause, beim Schließen und wenn die App in den Hintergrund geht.
 * Nicht bei jedem Buchstaben, denn jedes Speichern schreibt alle Adventures.
 */
export function useDraft(saved: string, onSave: (text: string) => void) {
  const [text, setText] = useState(saved)
  /** zuletzt gespeicherter Stand, den dieses Feld kennt */
  const [known, setKnown] = useState(saved)
  if (saved !== known) {
    setKnown(saved)
    // Ein anderes Fenster hat ihn geändert. Was hier gerade getippt wird, geht vor.
    if (text === known) setText(saved)
  }

  const latest = useRef({ text, saved, onSave })
  useEffect(() => {
    latest.current = { text, saved, onSave }
  })
  const flush = () => {
    const now = latest.current
    if (now.text !== now.saved) now.onSave(now.text)
  }

  useEffect(() => {
    const timer = setTimeout(flush, PAUSE)
    return () => clearTimeout(timer)
  }, [text])

  useEffect(() => {
    // flushSync: Wird die App gleich beendet, käme das Schreiben in den Speicher sonst zu spät
    const onHide = () => document.visibilityState === 'hidden' && flushSync(flush)
    document.addEventListener('visibilitychange', onHide)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      flush()
    }
  }, [])

  return [text, setText, flush] as const
}
