import type { AdminSource } from "./shared"
import { SourceSwitch, SourceTagsBadges } from "./SourceBadges"
import { getSourceIconUrl } from "~/utils/source-icon"

export function SourceRow({ source, onToggle, onDelete, onEdit, isUpdating }: {
  source: AdminSource
  onToggle: () => void
  onDelete: () => void
  onEdit: (trigger: HTMLButtonElement) => void
  isUpdating: boolean
}) {
  const avatarUrl = getSourceIconUrl(source.id, undefined, {
    provider: source.provider,
    subdomain: source.subdomain,
    home: source.home_url || source.feed_url,
  })

  return (
    <div
      className={$(
        "grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-2 px-4 py-3 md:flex md:gap-4",
        "bg-white/[0.02] hover:bg-white/[0.05]",
      )}
    >
      <div
        className="w-8 h-8 rounded-full bg-cover bg-center flex-shrink-0 border border-white/8 flex items-center justify-center bg-white/[0.03]"
        style={avatarUrl ? { backgroundImage: `url(${avatarUrl})` } : undefined}
      >
        {!avatarUrl && <span className="i-ph:rss-simple-duotone text-xs op-40" />}
      </div>

      <div className="col-span-2 flex-1 min-w-0">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-sm font-medium op-85 truncate">{source.name}</span>
          <span className="min-w-0 break-all text-xs text-neutral-400 font-mono">
            {source.provider === "buzzing" ? `${source.subdomain}.buzzing.cc` : (source.provider || "rss")}
          </span>
          {!source.is_active && (
            <span className="text-xs px-1.5 py-0.5 rounded bg-white/5 text-neutral-400">停用</span>
          )}
          {source.is_mainstream_media === 1 && (
            <span className="text-xs px-1.5 py-0.5 rounded bg-white/5 text-neutral-400">新闻</span>
          )}
          {source.priority_weight !== undefined && source.priority_weight !== 0 && (
            <span className="text-xs px-1.5 py-0.5 rounded bg-white/5 text-neutral-400 font-mono">{source.priority_weight}</span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 mt-0.5">
          <span className="text-xs text-neutral-400 font-mono truncate block max-w-[280px] md:max-w-xs">{source.feed_url || source.id}</span>
          <SourceTagsBadges tags={source.tags} name={source.name} subdomain={source.subdomain} />
        </div>
      </div>

      <div className="col-span-2 flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={event => onEdit(event.currentTarget)}
          disabled={isUpdating}
          className="grid h-11 w-11 place-items-center rounded-md text-neutral-300 hover:bg-white/8"
          title="编辑"
          aria-label={`编辑${source.name}`}
        >
          <span className="i-ph:pencil-simple-duotone text-sm inline-block" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onDelete}
          disabled={isUpdating}
          className="grid h-11 w-11 place-items-center rounded-md text-neutral-400 hover:text-red-400 hover:bg-red-500/10"
          title="删除"
          aria-label={`删除${source.name}`}
        >
          <span className="i-ph:trash-duotone text-sm inline-block" aria-hidden="true" />
        </button>
      </div>

      <SourceSwitch name={source.name} active={!!source.is_active} disabled={isUpdating} onToggle={onToggle} />
    </div>
  )
}
