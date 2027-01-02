import { useEffect, useRef } from 'react'

/** Scrollt das Element beim Öffnen ins Bild, z. B. den Treffer einer Suche. */
export function useReveal<T extends HTMLElement>(active: boolean) {
  const ref = useRef<T>(null)
  useEffect(() => {
    if (active) ref.current?.scrollIntoView({ block: 'start', behavior: 'instant' })
  }, [active])
  return ref
}
