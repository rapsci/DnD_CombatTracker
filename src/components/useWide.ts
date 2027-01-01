import { useSyncExternalStore } from 'react'

/** Gleiche Grenze wie in styles.css: ab hier stehen Kampf und Werkzeuge nebeneinander */
const query = window.matchMedia('(min-width: 900px)')

const subscribe = (onChange: () => void) => {
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

export const useWide = (): boolean => useSyncExternalStore(subscribe, () => query.matches)
