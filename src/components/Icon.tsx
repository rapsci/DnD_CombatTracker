import icons from '../data/icons.json'

export type IconName = keyof typeof icons

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 512 512" aria-hidden="true">
      <path d={icons[name]} />
    </svg>
  )
}
