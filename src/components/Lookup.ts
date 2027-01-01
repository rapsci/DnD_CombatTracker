import { createContext } from 'react'
import type { Ref } from '../domain/srd'

/** Öffnet einen Verweis im Text, z. B. einen Zauber im Stat Block */
export const Lookup = createContext<(ref: Ref) => void>(() => {})
