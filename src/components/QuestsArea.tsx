import { useContext, useState } from 'react'
import { allMembers, updateAdventure, usualRecipients } from '../domain/adventures'
import { newId } from '../domain/id'
import { npcsOf } from '../domain/journal'
import { levelUpOf } from '../domain/levels'
import { clampAmount, hiddenAt, lootOf, pocketText } from '../domain/loot'
import { completeQuest, deleteQuest, failQuest, questsOf, questStatus, reopenQuest, saveQuest } from '../domain/quests'
import type { Adventure, Quest } from '../domain/types'
import { Icon } from './Icon'
import { NumberField } from './NumberField'
import type { ChangeLoot } from './PocketView'
import { RecipientChips } from './RecipientChips'
import { Remove } from './Remove'
import { membersOf, nameList, number } from './text'
import { TextField } from './TextField'
import { TreasureList } from './TreasureList'
import { useReveal } from './useReveal'

const SECTIONS = [['open', 'Open'], ['done', 'Done'], ['failed', 'Failed']] as const

interface Props {
  adventure: Adventure
  /** ID der Quest, die offen sein soll */
  focus?: string
  setAdventure: (fn: (a: Adventure) => Adventure) => void
  changeLoot: ChangeLoot
  onLoot: () => void
}

export function QuestsArea({ adventure, focus, setAdventure, changeLoot, onLoot }: Props) {
  const remove = useContext(Remove)
  const [adding, setAdding] = useState(false)
  /** was die zuletzt abgeschlossene Quest gebracht hat */
  const [result, setResult] = useState<{ text: string; loot: boolean } | null>(null)
  const quests = questsOf(adventure)
  const save = (quest: Quest) => setAdventure((a) => saveQuest(a, quest))

  const complete = (quest: Quest, ids: string[]) => {
    const rising = membersOf(completeQuest(adventure, quest.id, ids), ids).filter((m) => levelUpOf(m) !== null)
    const loot = hiddenAt(lootOf(adventure), 'quest', quest.id).length > 0
    setAdventure((a) => completeQuest(a, quest.id, ids))
    setResult({
      loot,
      text: [
        `${quest.name} is done.`, quest.xp && ids.length > 0 && `${number(quest.xp)} XP each given.`,
        quest.xp && rising.length > 0 && `Level up: ${nameList(rising)}.`, loot && 'The reward is ready to hand out.',
      ].filter(Boolean).join(' '),
    })
  }

  return (
    <>
      <div className="actions">
        <button className="primary" onClick={() => setAdding(true)}>+ New quest</button>
      </div>
      {result && (
        <div className="panel given" role="status">
          <span>{result.text}</span>
          {result.loot && <button onClick={onLoot}>Hand out</button>}
          <button onClick={() => setResult(null)}>Close</button>
        </div>
      )}
      {adding && (
        <div className="panel">
          <QuestForm
            adventure={adventure}
            onSave={(quest) => {
              save(quest)
              setAdding(false)
            }}
            onCancel={() => setAdding(false)}
          />
        </div>
      )}
      {quests.length === 0 && !adding && (
        <div className="empty">
          <Icon name="quest" />
          <p>No quests yet. Add what the group wants to do, and what they get for it.</p>
        </div>
      )}
      {SECTIONS.map(([status, title]) => {
        const shown = quests.filter((q) => questStatus(q) === status).reverse()
        return shown.length > 0 && (
          <section key={status}>
            <h2>{title}</h2>
            <ul className="adventures">
              {shown.map((q) => (
                <QuestCard
                  key={q.id} adventure={adventure} quest={q} focused={q.id === focus} changeLoot={changeLoot} onSave={save}
                  onComplete={(ids) => complete(q, ids)}
                  onFail={() => setAdventure((a) => failQuest(a, q.id))}
                  onReopen={() => {
                    setAdventure((a) => reopenQuest(a, q.id))
                    setResult(null)
                  }}
                  onDelete={() =>
                    remove(
                      q.name, (d) => updateAdventure(d, adventure.id, (a) => deleteQuest(a, q.id)),
                      hiddenAt(lootOf(adventure), 'quest', q.id).length ? 'Its treasure stays under Loot.' : undefined,
                    )
                  }
                />
              ))}
            </ul>
          </section>
        )
      })}
    </>
  )
}

interface CardProps {
  adventure: Adventure
  quest: Quest
  focused: boolean
  changeLoot: ChangeLoot
  onSave: (quest: Quest) => void
  onComplete: (ids: string[]) => void
  onFail: () => void
  onReopen: () => void
  onDelete: () => void
}

function QuestCard({ adventure, quest, focused, changeLoot, onSave, onComplete, onFail, onReopen, onDelete }: CardProps) {
  const [open, setOpen] = useState(focused)
  const [step, setStep] = useState<'edit' | 'complete' | null>(null)
  const card = useReveal<HTMLLIElement>(focused)
  const { id, name, giver, note, xp, status, awarded } = quest
  const treasures = lootOf(adventure).treasures.filter((t) => t.quest === id)
  const reward = [xp ? `${number(xp)} XP each` : '', ...treasures.map((t) => pocketText(t) || t.name)].filter(Boolean).join(' · ')
  if (step === 'edit') {
    return (
      <li className="panel edit">
        <QuestForm
          adventure={adventure} start={quest}
          onSave={(next) => {
            onSave(next)
            setStep(null)
          }}
          onCancel={() => setStep(null)}
        />
      </li>
    )
  }
  return (
    <li ref={card} className="panel">
      <button className="open-adventure" aria-expanded={open} onClick={() => setOpen(!open)}>
        <strong>{name}</strong>
        {giver && <small>From {giver}</small>}
        {reward && <small><b className="xp">{reward}</b></small>}
        {!open && note && <span className="excerpt">{note}</span>}
      </button>
      {open && (
        <div className="details">
          {note && <p className="text">{note}</p>}
          {awarded && (
            <p><small>XP given to:</small> {nameList(membersOf(adventure, awarded.members)) || 'deleted characters'}</p>
          )}
          {!status && <TreasureList adventure={adventure} change={changeLoot} only={{ quest: id }} />}
          {step === 'complete' ? (
            <CompleteForm adventure={adventure} xp={xp} onComplete={onComplete} onCancel={() => setStep(null)} />
          ) : (
            <div className="actions">
              {status
                ? <button onClick={onReopen}>Reopen</button>
                : (
                  <>
                    <button
                      className="primary"
                      onClick={() => (xp && allMembers(adventure).length ? setStep('complete') : onComplete([]))}
                    >
                      Complete
                    </button>
                    <button onClick={onFail}>Failed</button>
                  </>
                )}
              {/* Abgeschlossen stehen XP fest, erst nach "Reopen" lassen sie sich wieder ändern */}
              {!status && <button onClick={() => setStep('edit')}>Edit</button>}
              <button className="remove" onClick={onDelete}>Delete</button>
            </div>
          )}
          {status === 'done' && (awarded || treasures.some((t) => t.found)) && (
            <small>
              Reopen {awarded && 'takes the XP back'}{awarded && treasures.some((t) => t.found) && ', but '}
              {treasures.some((t) => t.found) && 'the loot stays with the group'}.
            </small>
          )}
        </div>
      )}
    </li>
  )
}

interface CompleteProps {
  adventure: Adventure
  xp?: number
  onComplete: (ids: string[]) => void
  onCancel: () => void
}

function CompleteForm({ adventure, xp = 0, onComplete, onCancel }: CompleteProps) {
  const [ids, setIds] = useState(() => usualRecipients(adventure))
  return (
    <div className="form">
      <small>{number(xp)} XP each for:</small>
      <RecipientChips adventure={adventure} label="Who gets the XP" value={ids} onChange={setIds} />
      <div className="row">
        <button className="primary" onClick={() => onComplete(ids)}>{ids.length ? 'Complete quest' : 'Complete without XP'}</button>
        <button onClick={onCancel}>Cancel</button>
      </div>
    </div>
  )
}

interface FormProps {
  adventure: Adventure
  start?: Quest
  onSave: (quest: Quest) => void
  onCancel: () => void
}

function QuestForm({ adventure, start, onSave, onCancel }: FormProps) {
  const [name, setName] = useState(start?.name ?? '')
  const [giver, setGiver] = useState(start?.giver ?? '')
  const [xp, setXp] = useState(start?.xp?.toString() ?? '')
  const [note, setNote] = useState(start?.note ?? '')
  const points = clampAmount(Number(xp))

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    onSave({
      id: start?.id ?? newId(), name: name.trim(), ...(giver.trim() ? { giver: giver.trim() } : {}),
      ...(points ? { xp: points } : {}), ...(note.trim() ? { note: note.trim() } : {}),
    })
  }

  return (
    <form className="form" onSubmit={submit}>
      <TextField label="Quest" value={name} onChange={setName} placeholder="e.g. Clear the cellar" />
      <div className="row">
        <TextField
          label="Given by" value={giver} onChange={setGiver} placeholder="Optional"
          options={[...new Set(npcsOf(adventure).map((n) => n.name))]}
        />
        <NumberField label="XP for each character" value={xp} onChange={setXp} placeholder="0" />
      </div>
      <TextField label="Note" value={note} onChange={setNote} multiline />
      {!start && <small className="hint">Coins and items as a reward can be added to the saved quest.</small>}
      <div className="row">
        <button type="submit" className="primary" disabled={!name.trim()}>Save quest</button>
        <button type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}
