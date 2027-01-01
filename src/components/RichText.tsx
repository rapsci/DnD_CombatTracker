import { Fragment, useContext, useMemo } from 'react'
import { parseInline, parseText, type Block, type Inline } from '../domain/richtext'
import { Lookup } from './Lookup'

interface Props {
  text: string
  /** Name, der fett am Anfang des ersten Absatzes steht */
  lead?: string
  /** Name des Eintrags, damit er nicht auf sich selbst verweist */
  self?: string
}

/** Text aus dem SRD. Zauber, Conditions und magische Items darin lassen sich antippen. */
export function RichText({ text, lead, self }: Props) {
  const blocks = useMemo(() => parseText(text, self), [text, self])
  const name = lead && <strong className="lead">{lead}. </strong>
  const inFirst = blocks[0]?.kind === 'paragraph'
  return (
    <div className="rich">
      {name && !inFirst && <p>{name}</p>}
      {blocks.map((block, i) => <BlockView key={i} block={block} lead={i === 0 && inFirst ? name : undefined} />)}
    </div>
  )
}

/** Nur eine Zeile, ohne Absätze */
export const RichLine = ({ text, self }: { text: string; self?: string }) => <Line content={parseInline(text, self)} />

function BlockView({ block, lead }: { block: Block; lead?: React.ReactNode }) {
  switch (block.kind) {
    case 'paragraph':
      return (
        <p>
          {lead}
          {block.lines.map((line, i) => <Fragment key={i}>{i > 0 && <br />}<Line content={line} /></Fragment>)}
        </p>
      )
    case 'heading':
      return <h4><Line content={block.content} /></h4>
    case 'list': {
      const List = block.ordered ? 'ol' : 'ul'
      return (
        <List>
          {block.items.map(({ content, nested }, i) => (
            <li key={i} className={nested ? 'nested' : undefined}><Line content={content} /></li>
          ))}
        </List>
      )
    }
    case 'table': {
      const width = Math.max(block.head.length, ...block.rows.map((row) => row.length))
      return (
        // eigener Scrollbereich, falls eine Tabelle für das Handy zu breit ist
        <div className="table">
          <table>
            {block.head.length > 0 && (
              <thead><tr>{block.head.map((cell, i) => <th key={i}><Line content={cell} /></th>)}</tr></thead>
            )}
            <tbody>
              {block.rows.map((row, i) => (
                <tr key={i}>
                  {row.length === 1 && width > 1
                    ? <th colSpan={width}><Line content={row[0]} /></th>
                    : row.map((cell, k) => <td key={k}><Line content={cell} /></td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )
    }
  }
}

function Line({ content }: { content: Inline[] }) {
  const open = useContext(Lookup)
  return content.map((part, i) => {
    switch (part.kind) {
      case 'link': return <button key={i} type="button" className="link" onClick={() => open(part.ref)}>{part.text}</button>
      case 'lead': return <strong key={i} className="lead">{part.text}</strong>
      case 'strong': return <strong key={i}>{part.text}</strong>
      case 'em': return <em key={i}>{part.text}</em>
      default: return <Fragment key={i}>{part.text}</Fragment>
    }
  })
}
