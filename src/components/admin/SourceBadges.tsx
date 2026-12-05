import { parseTagsArray } from "./shared"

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
      aria-label={`${active ? "停用" : "啟用"}${name}`}
      className="grid h-11 w-11 shrink-0 place-items-center justify-self-end rounded-md"
    >
      <span aria-hidden="true" className={$("relative w-8 h-[18px] rounded-full", active ? "bg-white/25" : "bg-white/10")}>
        <span
          className={$(
            "absolute top-[2px] h-[14px] w-[14px] rounded-full transition-all",
            active ? "left-[15px] bg-white/90" : "left-[2px] bg-neutral-400",
          )}
        />
      </span>
    </button>
  )
}

export function SourceTagsBadges({ tags, name, subdomain }: { tags?: string, name: string, subdomain?: string }) {
  const parsed = parseTagsArray(tags)
  const nameLower = name.toLowerCase()
  const subLower = subdomain ? subdomain.toLowerCase() : ""
  const dedupTags = parsed.filter((t) => {
    const tl = t.toLowerCase()
    return tl !== nameLower && (subLower ? tl !== subLower : true)
  })

  if (dedupTags.length === 0) return null

  return (
    <div className="flex items-center gap-1 flex-wrap">
      {dedupTags.map(t => (
        <span key={t} className="text-xs px-1.5 py-0.5 rounded bg-white/5 text-neutral-400">{t}</span>
      ))}
    </div>
  )
}
