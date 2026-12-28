import type { AdminSource, AdminSourceStatus } from "./shared"
import { getSourceStatusLabel, sourceCategoryLabels } from "./shared"
import { SourceListRow } from "./SourceList"
import { getSourceIconUrl } from "~/utils/source-icon"

export function SourceRow({ source, status, onEdit }: {
  source: AdminSource
  status?: AdminSourceStatus
  onEdit: (trigger: HTMLButtonElement) => void
}) {
  const icon = getSourceIconUrl(source.id, undefined, {
    provider: source.provider,
    subdomain: source.subdomain,
    home: source.home_url || source.feed_url,
  })
  const provider = source.provider === "buzzing" ? "Buzzing" : source.provider === "rsshub" ? "RSSHub" : "RSS"
  const category = source.type === "hottest" ? "热榜" : source.type === "realtime" ? "快讯" : sourceCategoryLabels[source.column_id]
  const details = [provider, category].filter(Boolean).join(" · ")

  return (
    <SourceListRow
      name={source.name}
      icon={icon}
      metadata={details}
      exception={source.is_active ? getSourceStatusLabel(status) : "已停用"}
      updatedAt={status?.last_success_at}
      aria-haspopup="dialog"
      onClick={event => onEdit(event.currentTarget)}
    />
  )
}
