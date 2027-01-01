import { serialize } from '../storage/storage'
import type { AppData } from '../domain/types'

/** Speichert die Daten als Datei, z. B. "combat-tracker-Sunken-Crypt-2027-01-01.json". */
export function download(data: AppData, label = ''): void {
  downloadText(serialize(data), label)
}

export function downloadText(text: string, label = ''): void {
  const slug = label.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '')
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = ['combat-tracker', slug, new Date().toISOString().slice(0, 10)].filter(Boolean).join('-') + '.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
