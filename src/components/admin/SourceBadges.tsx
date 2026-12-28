export function SourceSwitch({ name, active, disabled, onToggle }: {
  name: string
  active: boolean
  disabled: boolean
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      disabled={disabled}
      role="switch"
      aria-checked={active}
      aria-label={`${active ? "停用" : "启用"}${name}`}
      className="grid h-control w-control shrink-0 place-items-center justify-self-end rounded-control"
    >
      <span aria-hidden="true" className={$("relative w-space-400 h-icon-md rounded-full", active ? "bg-accent" : "bg-line-strong")}>
        <span
          className={$(
            "absolute top-space-025 size-icon rounded-full transition-colors",
            active ? "right-space-025 bg-inverse" : "left-space-025 bg-muted",
          )}
        />
      </span>
    </button>
  )
}
