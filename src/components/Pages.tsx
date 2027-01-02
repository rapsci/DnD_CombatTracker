import { BackupPanel } from './BackupPanel'
import { DiceRoller, type DiceRollerProps } from './DiceRoller'
import type { SharedProps } from './LibraryPanels'

interface Props extends SharedProps {
  /** Warnungen der App, stehen unter der Kopfzeile */
  children: React.ReactNode
}

export function BackupPage({ children, onBackup, ...shared }: Props & { onBackup: () => void }) {
  return (
    <div className="home">
      <div className="notices">{children}</div>
      <main className="page">
        <h1>Backup</h1>
        <BackupPanel {...shared} title="Export and import" onBackup={onBackup} />
      </main>
    </div>
  )
}

export function DicePage({ children, ...roller }: DiceRollerProps & { children: React.ReactNode }) {
  return (
    <div className="home">
      <div className="notices">{children}</div>
      <main className="page">
        <h1>Dice</h1>
        <DiceRoller {...roller} />
      </main>
    </div>
  )
}
