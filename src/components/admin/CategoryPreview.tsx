import { useState } from "react"
import { PREVIEW_COLLAPSED_COUNT } from "./shared"
import { SourceSkeletonRow } from "./SourceList"
import { useSourceCategories } from "~/hooks/useSourceCategories"
import { getSourceIconUrl } from "~/utils/source-icon"

export function CategoryPreview({ checkingAccess }: { checkingAccess: boolean }) {
  const { data, isLoading, isError, refetch } = useSourceCategories()
  const pending = checkingAccess || isLoading

  return (
    <section aria-labelledby="category-preview-heading">
      <h2 id="category-preview-heading" className="text-reading font-semibold text-strong mb-space-100">分类预览</h2>
      {!pending && isError && !data?.categories ? (
        <div className="flex flex-wrap items-center gap-space-100 text-body text-muted" role="status">
          <span>无法加载分类预览。</span>
          <button type="button" className="min-h-control text-accent underline" onClick={() => refetch()}>重试</button>
        </div>
      ) : (
        <>
          {pending && <p className="sr-only" role="status">正在加载分类预览…</p>}
          <div className="grid grid-cols-1 xs:grid-cols-2 m:grid-cols-4 gap-space-100">
            <PreviewBucket title="新闻" ids={data?.categories.news ?? []} metadata={data?.metadata ?? {}} pending={pending} />
            <PreviewBucket title="来源" ids={data?.categories.more ?? []} metadata={data?.metadata ?? {}} pending={pending} />
            <PreviewBucket title="最热" ids={data?.categories.hottest ?? []} metadata={data?.metadata ?? {}} pending={pending} />
            <PreviewBucket title="实时" ids={data?.categories.realtime ?? []} metadata={data?.metadata ?? {}} pending={pending} />
          </div>
        </>
      )}
    </section>
  )
}

function PreviewBucket({ title, ids, metadata, pending }: {
  title: string
  ids: string[]
  metadata: Record<string, any>
  pending: boolean
}) {
  const [expanded, setExpanded] = useState(false)
  const visible = expanded ? ids : ids.slice(0, PREVIEW_COLLAPSED_COUNT)
  const hiddenCount = ids.length - PREVIEW_COLLAPSED_COUNT

  return (
    <div className="admin-source-grid admin-preview">
      <div className="admin-source-head text-caption">
        <span className="font-semibold">{title}</span>
        <span>{pending ? "—" : ids.length}</span>
      </div>
      <ul className="admin-preview-items" aria-busy={pending}>
        {pending ? Array.from({ length: PREVIEW_COLLAPSED_COUNT }, (_, index) => (
          <li key={index} aria-hidden="true"><SourceSkeletonRow /></li>
        )) : visible.map((id) => {
          const source = metadata[id]
          const icon = getSourceIconUrl(id, source, source?.isDynamic ? undefined : { isStatic: true })
          return (
            <li key={id} className="flex items-center gap-space-075 min-h-space-500 px-space-150 text-caption">
              {icon && <img src={icon} alt="" loading="lazy" decoding="async" className="size-icon shrink-0 rounded-small object-cover" />}
              <span className="truncate">{source?.name || id}</span>
            </li>
          )
        })}
        {!pending && !visible.length && <li className="px-space-150 py-space-100 text-caption text-muted">暂无来源</li>}
      </ul>
      <div className="admin-source-foot text-caption">
        {!pending && hiddenCount > 0 && (
          <button type="button" className="min-h-control text-caption hover:text-strong"
            aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            {expanded ? "收起" : `查看其余 ${hiddenCount} 项`}
          </button>
        )}
      </div>
    </div>
  )
}
