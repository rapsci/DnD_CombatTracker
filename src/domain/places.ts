export type Page = 'monsters' | 'backup'

/**
 * Was offen ist. null = Main Menu, ohne encounter die Übersicht des Adventures, mit member deren Party-Reiter mit der
 * Gruppe dieses Charakters.
 */
export type Place =
  | { page: Page; adventure?: undefined; encounter?: undefined; member?: undefined }
  | { page?: undefined; adventure: string; encounter?: string; member?: string }
  | null

/** Die Ebenen unter dem Main Menu bis zum Ziel, oberste zuerst. Jede ist ein Eintrag im Browserverlauf. */
export function pathTo(place: Place): NonNullable<Place>[] {
  if (!place) return []
  return place.encounter ? [{ adventure: place.adventure }, place] : [place]
}

/** So viele Schritte führt "Zurück" bis ins Main Menu */
export const depthOf = (place: Place): number => pathTo(place).length
