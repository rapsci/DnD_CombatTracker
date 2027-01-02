import { createContext } from 'react'
import type { AppData } from '../domain/types'

/** Löscht etwas und bietet kurz an, es zurückzuholen. hint sagt, was dabei erhalten bleibt. */
export const Remove = createContext<(name: string, fn: (d: AppData) => AppData, hint?: string) => void>(() => {})
