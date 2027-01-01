import { useEffect } from 'react'

/** Hält das Display an, solange on gilt. Kann der Browser das nicht, passiert nichts. */
export function useWakeLock(on: boolean): void {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | undefined
    let ended = false
    const request = async () => {
      if (document.visibilityState !== 'visible') return
      try {
        const next = await navigator.wakeLock.request('screen')
        if (ended) void next.release()
        else lock = next
      } catch { /* z. B. im Energiesparmodus */ }
    }
    void request()
    // Beim Wechsel in eine andere App gibt der Browser die Sperre frei
    document.addEventListener('visibilitychange', request)
    return () => {
      ended = true
      document.removeEventListener('visibilitychange', request)
      void lock?.release()
    }
  }, [on])
}
