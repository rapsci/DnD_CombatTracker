// Holt die Token- und Navigations-Icons von game-icons.net (CC BY 3.0) und behält nur die SVG-Pfade.
// Aufruf: npm run fetch-icons
import { writeFile } from 'node:fs/promises'

// Schlüssel = Kreaturentyp, Klasse oder Name in der Oberfläche; Wert = Urheber/Icon
const ICONS = {
  aberration: 'delapouite/floating-tentacles',
  beast: 'lorc/wolf-head',
  celestial: 'lorc/angel-wings',
  construct: 'delapouite/golem-head',
  dragon: 'lorc/dragon-head',
  elemental: 'lorc/whirlwind',
  fey: 'lorc/fairy',
  fiend: 'delapouite/devil-mask',
  giant: 'delapouite/giant',
  humanoid: 'lorc/cowled',
  monstrosity: 'lorc/hydra',
  ooze: 'delapouite/slime',
  plant: 'lorc/oak',
  undead: 'lorc/broken-skull',

  barbarian: 'lorc/battle-axe',
  bard: 'lorc/lyre',
  cleric: 'delapouite/flanged-mace',
  druid: 'delapouite/oak-leaf',
  fighter: 'lorc/crossed-swords',
  monk: 'lorc/fist',
  paladin: 'delapouite/templar-shield',
  ranger: 'lorc/pocket-bow',
  rogue: 'lorc/cloak-dagger',
  sorcerer: 'lorc/magic-swirl',
  warlock: 'delapouite/warlock-eye',
  wizard: 'lorc/pointy-hat',

  hero: 'lorc/visored-helm',
  monster: 'lorc/evil-minion',
  dead: 'lorc/skull-crossed-bones',
  book: 'delapouite/spell-book',

  // Kulisse am unteren Bildschirmrand (Backdrop.tsx)
  serpent: 'lorc/sea-serpent',
  deadTree: 'lorc/dead-wood',
  spears: 'lorc/spears',
  tombstone: 'lorc/tombstone',
  greatsword: 'delapouite/two-handed-sword',
  skeletalHand: 'delapouite/skeletal-hand',
  banner: 'lorc/tattered-banner',
  tower: 'lorc/stone-tower',
  ruins: 'delapouite/castle-ruins',
  archer: 'delapouite/archer',
  pikeman: 'delapouite/pikeman',
  cultist: 'lorc/cultist',
}

const icons = {}
for (const [key, source] of Object.entries(ICONS)) {
  const res = await fetch(`https://raw.githubusercontent.com/game-icons/icons/master/${source}.svg`)
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${source}`)
  const svg = await res.text()
  // Das erste Element ist immer der schwarze Hintergrund
  const paths = [...svg.matchAll(/<path\b[^>]*?\sd="([^"]+)"/g)].map((m) => m[1]).filter((d) => d !== 'M0 0h512v512H0z')
  if (!svg.includes('viewBox="0 0 512 512"') || paths.length !== 1 || /<(?!\/?(svg|path)\b)/.test(svg)) {
    throw new Error(`Unexpected SVG: ${source} (${paths.length} paths)`)
  }
  icons[key] = paths[0]
}

await writeFile(new URL('../src/data/icons.json', import.meta.url), JSON.stringify(icons, null, 1) + '\n')
console.log(`Wrote ${Object.keys(icons).length} icons`)
