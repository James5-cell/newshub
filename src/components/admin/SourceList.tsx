import type { ButtonHTMLAttributes } from "react"
import { useRelativeTime } from "~/hooks/useRelativeTime"

export function SourceListRow({ name, icon, metadata, exception, updatedAt = 0, ...button }: ButtonHTMLAttributes<HTMLButtonElement> & {
  name: string
  icon: string
  metadata: string
  exception?: string
  updatedAt?: number
}) {
  const updated = useRelativeTime(updatedAt)

  return (
    <button type="button" aria-label={`编辑${name}`} className="admin-source-row" {...button}>
      <span className="admin-source-avatar" aria-hidden="true">
        <span className="i-ph:rss-simple-duotone" />
        {icon && (
          <img src={icon} alt="" loading="lazy" decoding="async" onError={event => { event.currentTarget.hidden = true }} />
        )}
      </span>
      <span className="min-w-0 text-left">
        <span className="flex min-w-0 items-center gap-space-075">
          <span className="text-body text-strong font-semibold truncate" title={name}>{name}</span>
          {exception && (
            <span className="shrink-0 bg-warning-surface text-warning text-caption rounded-small px-space-050">
              {exception}
            </span>
          )}
        </span>
        <span className="block text-caption text-muted truncate">{metadata}</span>
      </span>
      <span className="flex shrink-0 items-center gap-space-100">
        <span className="admin-source-time text-caption text-muted tabular-nums text-right">
          {updated || "—"}
        </span>
        <span className="i-ph:caret-right-bold text-muted text-caption" aria-hidden="true" />
      </span>
    </button>
  )
}

export function SourceSkeletonRow() {
  return (
    <div className="admin-source-row admin-source-skeleton" aria-hidden="true">
      <span className="admin-source-avatar" />
      <span className="grid gap-space-075">
        <span className="admin-skeleton-line w-space-1000" />
        <span className="admin-skeleton-line w-space-600" />
      </span>
      <span className="admin-skeleton-line w-space-400" />
    </div>
  )
}
