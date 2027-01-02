import type { Area } from '../domain/places'
import type { IconName } from './Icon'

/** Name und Icon der Bereiche eines Adventures */
export const AREA_INFO: Record<Area, { title: string; icon: IconName }> = {
  combats: { title: 'Combats', icon: 'fighter' },
  party: { title: 'Party', icon: 'hero' },
  loot: { title: 'Loot', icon: 'loot' },
}
