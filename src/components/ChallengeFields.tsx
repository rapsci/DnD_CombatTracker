import { xpForCr } from '../domain/challenge'
import { CHALLENGE_RATINGS, type ChallengeRating } from '../domain/types'
import { NumberField } from './NumberField'
import { SelectField } from './SelectField'

interface Props {
  cr: ChallengeRating | ''
  onCr: (cr: ChallengeRating | '') => void
  xp: string
  onXp: (xp: string) => void
}

/** Ein leeres Feld heißt: Es gilt der Wert zur CR. */
export const readXp = (xp: string): number | undefined =>
  xp.trim() === '' ? undefined : Math.max(0, Math.trunc(Number(xp)) || 0)

export function ChallengeFields({ cr, onCr, xp, onXp }: Props) {
  return (
    <div className="row">
      <SelectField label="CR" value={cr} onChange={onCr} options={CHALLENGE_RATINGS} none="Not set" />
      <NumberField label="XP" value={xp} onChange={onXp} placeholder={cr ? String(xpForCr(cr)) : 'From CR'} />
    </div>
  )
}
