import { useEffect, useState } from 'react'

/**
 * Macht die App offline nutzbar. Liefert eine Funktion, sobald eine neue Version bereitliegt; erst ihr Aufruf wechselt
 * die Version und lädt neu. Nur im Build, im Dev-Server stünde sonst alter Code im Cache.
 */
export function useAppUpdate(): (() => void) | null {
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null)

  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
    let registration: ServiceWorkerRegistration | undefined
    // Ohne controller ist es die erste Installation und kein Update
    const check = () => setWaiting(navigator.serviceWorker.controller ? (registration?.waiting ?? null) : null)
    const onVisible = () => {
      // Am Handy bleibt die App oft tagelang offen und würde sonst nie nachsehen
      if (document.visibilityState === 'visible') registration?.update().catch(() => {})
    }
    navigator.serviceWorker.register('./sw.js').then(
      (r) => {
        registration = r
        check()
        r.addEventListener('updatefound', () => r.installing?.addEventListener('statechange', check))
      },
      () => { /* ohne Service Worker läuft die App wie bisher, nur nicht offline */ },
    )
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [])

  if (!waiting) return null
  return () => {
    navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), { once: true })
    waiting.postMessage('activate')
  }
}
