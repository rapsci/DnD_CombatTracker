import type { Area } from '../domain/places'
import type { IconName } from './Icon'

/** Name und Icon der Bereiche eines Adventures */
export const AREA_INFO: Record<Area, { title: string; icon: IconName }> = {
  combats: { title: 'Combats', icon: 'fighter' },
  party: { title: 'Party', icon: 'hero' },
  loot: { title: 'Loot', icon: 'loot' },
  quests: { title: 'Quests', icon: 'quest' },
  npcs: { title: 'NPCs', icon: 'npcs' },
  notes: { title: 'Notes', icon: 'notes' },
}

/** Am Handy passen nur diese neben die Übersicht, die anderen öffnet man dort */
export const PHONE_TABS: readonly (Area | undefined)[] = [undefined, 'combats', 'party', 'loot', 'quests']
