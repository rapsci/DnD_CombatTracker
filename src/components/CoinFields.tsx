import { clampAmount, COINS, type Coin } from '../domain/loot'
import type { Coins } from '../domain/types'
import { NumberField } from './NumberField'

/** Was in den Feldern steht, leer = nichts */
export type CoinTexts = Partial<Record<Coin, string>>

export const coinTexts = (coins: Coins): CoinTexts =>
  Object.fromEntries(COINS.flatMap((c) => (coins[c] ? [[c, String(coins[c])]] : [])))

export const readCoins = (texts: CoinTexts): Coins =>
  Object.fromEntries(COINS.flatMap((c) => (clampAmount(Number(texts[c])) ? [[c, clampAmount(Number(texts[c]))]] : [])))

export function CoinFields({ value, onChange }: { value: CoinTexts; onChange: (value: CoinTexts) => void }) {
  return (
    <div className="row coin-fields">
      {COINS.map((c) => (
        <NumberField
          key={c} label={c.toUpperCase()} value={value[c] ?? ''} placeholder="0"
          onChange={(text) => onChange({ ...value, [c]: text })}
        />
      ))}
    </div>
  )
}
