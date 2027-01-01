import { refOf, type Ref } from './srd'

/**
 * Die Texte des SRD in einfachem Markdown: **fett**, _kursiv_, "### Überschrift", Listen mit "- " oder "1. ", Tabellen
 * mit "|". Dazu [[Name]] als fester Verweis auf eine Regel, den setzt nur die App selbst. Ein Umbruch bleibt eine neue Zeile, eine Leerzeile trennt Absätze.
 */
export type Inline =
  | { kind: 'text' | 'strong' | 'em'; text: string }
  /** kursiver Satzanfang, der wie eine kleine Überschrift wirkt */
  | { kind: 'lead'; text: string }
  | { kind: 'link'; text: string; ref: Ref }

export type Block =
  | { kind: 'paragraph'; lines: Inline[][] }
  | { kind: 'heading'; content: Inline[] }
  | { kind: 'list'; ordered: boolean; items: { content: Inline[]; nested: boolean }[] }
  /** Eine Zeile mit nur einer Zelle ist eine Zwischenüberschrift über die ganze Breite. */
  | { kind: 'table'; head: Inline[][]; rows: Inline[][][] }

const CONDITIONS =
  /\b(Blinded|Charmed|Deafened|Exhaustion|Frightened|Grappled|Incapacitated|Invisible|Paralyzed|Petrified|Poisoned|Prone|Restrained|Stunned|Unconscious)\b/
/** Nach "See also" stehen Regeln in Anführungszeichen, Punkt oder Komma manchmal mit darin */
const QUOTED = /"([^"]+?)[.,]?"/
const PLAIN = new RegExp(`${CONDITIONS.source}|${QUOTED.source}`, 'g')
const MARKED = /\*\*(.+?)\*\*|(?<![A-Za-z0-9])_(.+?)_(?![A-Za-z0-9])|\[\[(.+?)\]\]/g

/** self = Name des Eintrags, auf sich selbst verweist er nicht */
export function parseInline(text: string, self = ''): Inline[] {
  const parts: Inline[] = []
  const add = (kind: 'text' | 'strong' | 'em' | 'lead', value: string) => value && parts.push({ kind, text: value })
  const link = (value: string, ref: Ref) =>
    ref.name.toLowerCase() === self.toLowerCase() ? add('em', value) : parts.push({ kind: 'link', text: value, ref })

  const plain = (value: string) => {
    let at = 0
    for (const m of value.matchAll(PLAIN)) {
      const name = m[1] ?? m[2]
      const ref = refOf(name, 'rule')
      if (!ref || ref.name.toLowerCase() === self.toLowerCase()) continue
      const start = m.index + (m[1] ? 0 : 1)
      add('text', value.slice(at, start))
      link(name, ref)
      at = start + name.length
    }
    add('text', value.slice(at))
  }

  /** In einem kursiven Stück können mehrere Zauber stehen: _Detect Magic, Light_ */
  const italic = (value: string, first: boolean) => {
    const names = value.split(/(,\s*)/)
    if (names.some((name) => refOf(name, 'spell', 'item'))) {
      for (const name of names) {
        const ref = refOf(name, 'spell', 'item')
        if (ref) link(name, ref)
        else add(/^,/.test(name) ? 'text' : 'em', name)
      }
    } else add(first && /[.]$/.test(value) ? 'lead' : 'em', value)
  }

  let at = 0
  for (const m of text.matchAll(MARKED)) {
    plain(text.slice(at, m.index))
    at = m.index + m[0].length
    if (m[3]) {
      const ref = refOf(m[3], 'rule')
      if (ref) link(m[3], ref)
      else add('text', m[3])
      continue
    }
    const monster = m[1] && refOf(m[1], 'monster')
    // **_Name._** leitet in Karten und Items einen Absatz ein
    const lead = m[1] && /^_(.+)_$/.exec(m[1])
    if (monster) link(m[1], monster)
    else if (lead) add('lead', lead[1])
    else if (m[1]) add('strong', m[1])
    else italic(m[2], m.index === 0)
  }
  plain(text.slice(at))
  return parts
}

const cells = (row: string) => row.slice(2, -2).split(' | ')
const LIST_ITEM = /^(\s*)(-|\d+\.) (.+)$/

export function parseText(text: string, self = ''): Block[] {
  const blocks: Block[] = []
  const inline = (value: string) => parseInline(value.trim(), self)
  const lines = text.split('\n')
  /** Leerzeile beendet den Block */
  let open: Block | undefined

  lines.forEach((line, i) => {
    const start = (block: Block) => {
      blocks.push(block)
      open = block
    }
    const item = LIST_ITEM.exec(line)
    if (!line.trim()) open = undefined
    else if (line.startsWith('### ')) {
      start({ kind: 'heading', content: inline(line.slice(4)) })
      open = undefined
    } else if (item) {
      const ordered = item[2] !== '-'
      if (open?.kind !== 'list') start({ kind: 'list', ordered, items: [] })
      if (open?.kind === 'list') open.items.push({ content: inline(item[3]), nested: item[1] !== '' })
    } else if (line.startsWith('|')) {
      if (line.startsWith('| ---')) return
      const row = cells(line).map(inline)
      if (open?.kind === 'table') open.rows.push(row)
      else if (lines[i + 1]?.startsWith('| ---')) start({ kind: 'table', head: row, rows: [] })
      else start({ kind: 'table', head: [], rows: [row] })
    } else if (open?.kind === 'paragraph') open.lines.push(inline(line))
    else start({ kind: 'paragraph', lines: [inline(line)] })
  })
  return blocks
}
