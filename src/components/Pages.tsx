import { BackupPanel } from './BackupPanel'
import { MonsterPanel, type SharedProps } from './LibraryPanels'
import { PLANNED } from './MainBar'
import { useWide } from './useWide'

interface Props extends SharedProps {
  /** Warnungen der App, stehen unter der Kopfzeile */
  children: React.ReactNode
}

export function MonstersPage({ children, ...shared }: Props) {
  return (
    <div className="home">
      <div className="notices">{children}</div>
      <main className="page">
        <h1>Monsters</h1>
        <MonsterPanel {...shared} />
      </main>
    </div>
  )
}

/** Am Handy heißt der Reiter "More" und zeigt auch, was noch geplant ist. Am PC steht das in der Leiste. */
export function BackupPage({ children, onBackup, ...shared }: Props & { onBackup: () => void }) {
  const wide = useWide()
  return (
    <div className="home">
      <div className="notices">{children}</div>
      <main className="page">
        <h1>{wide ? 'Backup' : 'More'}</h1>
        <BackupPanel {...shared} title={wide ? 'Export and import' : 'Backup'} onBackup={onBackup} />
        {!wide && (
          <section className="panel">
            <h2>Coming soon</h2>
            <p className="hint">{PLANNED.join(' · ')}</p>
          </section>
        )}
      </main>
    </div>
  )
}
