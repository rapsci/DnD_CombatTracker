/** Ohne crypto.randomUUID, weil das über http (Handy im WLAN) nicht verfügbar ist. */
export const newId = (): string => Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
