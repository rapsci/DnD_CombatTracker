import { useEffect, useState } from 'react'
import { loadSrd, type SrdFiles } from '../storage/srd'

const loaded: Partial<SrdFiles> = {}

/** Lädt die Texte beim ersten Gebrauch. undefined = noch unterwegs, null = nicht zu laden */
export function useSrd<K extends keyof SrdFiles>(file: K): SrdFiles[K] | undefined | null {
  const [, redraw] = useState(0)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (loaded[file]) return
    let gone = false
    loadSrd(file).then(
      (data) => {
        loaded[file] = data
        if (!gone) redraw((n) => n + 1)
      },
      () => !gone && setFailed(true),
    )
    return () => {
      gone = true
    }
  }, [file])
  return loaded[file] ?? (failed ? null : undefined)
}
