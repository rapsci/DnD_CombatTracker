import { useEffect, useRef, type Ref } from 'react'

interface Props {
  label: string
  /** links oben, z. B. zurück zum vorigen Eintrag oder ein Titel */
  back?: React.ReactNode
  bodyRef?: Ref<HTMLDivElement>
  onClose: () => void
  children: React.ReactNode
}

/** Dialog über der Seite, am Handy der ganze Schirm */
export function DialogFrame({ label, back, bodyRef, onClose, children }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current?.showModal(), [])
  return (
    <dialog
      ref={dialog}
      className="sheet"
      aria-label={label}
      onClose={onClose}
      // Der Inhalt füllt den Dialog, ein Klick auf ihn selbst trifft also nur die Fläche daneben
      onClick={(e) => e.target === dialog.current && dialog.current.close()}
    >
      <div>
        <div className="sheet-head">
          {back}
          <button className="close" onClick={() => dialog.current?.close()}>Close</button>
        </div>
        <div ref={bodyRef} className="sheet-body">{children}</div>
      </div>
    </dialog>
  )
}
