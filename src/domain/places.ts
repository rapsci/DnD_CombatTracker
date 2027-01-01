export type Page = 'monsters' | 'backup'

/**
 * Was offen ist. null = Main Menu, ohne encounter die Übersicht des Adventures, mit member deren Party-Reiter mit der
 * Gruppe dieses Charakters. entry = Name des offenen Eintrags auf einer Seite zum Nachschlagen.
 */
export type Place =
  | { page: Page; entry?: string; adventure?: undefined; encounter?: undefined; member?: undefined }
  | { page?: undefined; entry?: undefined; adventure: string; encounter?: string; member?: string }
  | null

/** Die Ebenen unter dem Main Menu bis zum Ziel, oberste zuerst. Jede ist ein Eintrag im Browserverlauf. */
export function pathTo(place: Place): NonNullable<Place>[] {
  if (!place) return []
  if (place.encounter) return [{ adventure: place.adventure }, place]
  if (place.entry) return [{ ...place, entry: undefined }, place]
  return [place]
}

/** So viele Schritte führt "Zurück" bis ins Main Menu */
export const depthOf = (place: Place): number => pathTo(place).length
