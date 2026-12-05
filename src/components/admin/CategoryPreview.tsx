import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { PREVIEW_COLLAPSED_COUNT, getAuthHeaders } from "./shared"

export function CategoryPreview() {
  const { data, isLoading, error } = useQuery({
    queryKey: ["source-categories-preview"],
    queryFn: async () => {
      return await myFetch("/source-categories", {
        headers: getAuthHeaders(),
      })
    },
    retry: false,
  })

  if (isLoading) {
    return (
      <section className="mb-14">
        <h2 className="text-sm font-medium op-60 tracking-wide mb-6">分類預覽</h2>
        <div className="flex justify-center py-12">
          <span className="i-ph:circle-dashed-duotone text-xl animate-spin op-20" />
        </div>
      </section>
    )
  }

  if (error || !data?.categories) {
    return (
      <section className="mb-14">
        <h2 className="text-sm font-medium op-60 tracking-wide mb-6">分類預覽</h2>
        <p className="text-sm text-neutral-400">載入失敗</p>
      </section>
    )
  }

  const { categories, metadata } = data

  return (
    <section className="mb-14">
      <div className="flex items-baseline justify-between mb-1">
        <h2 className="text-sm font-medium op-60 tracking-wide">分類預覽</h2>
      </div>
      <p className="text-xs text-neutral-400 mb-6">反映資料庫排序推導後的最終分頁歸屬</p>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 pb-8">
        <PreviewBucket title="新聞" ids={categories.news || []} metadata={metadata} />
        <PreviewBucket title="全部" ids={categories.more || []} metadata={metadata} />
        <PreviewBucket title="熱榜" ids={categories.hottest || []} metadata={metadata} />
        <PreviewBucket title="快訊" ids={categories.realtime || []} metadata={metadata} />
      </div>
    </section>
  )
}

function PreviewBucket({ title, ids, metadata }: { title: string, ids: string[], metadata: Record<string, any> }) {
  const [expanded, setExpanded] = useState(false)
  const visible = expanded ? ids : ids.slice(0, PREVIEW_COLLAPSED_COUNT)
  const hiddenCount = ids.length - PREVIEW_COLLAPSED_COUNT

  return (
    <div className="rounded-lg border border-white/5 bg-white/[0.015] overflow-hidden">
      <div className="flex items-center justify-between px-3 py-2.5 border-b border-white/5">
        <span className="text-xs font-medium op-60">{title}</span>
        <span className="text-xs text-neutral-400 font-mono">{ids.length}</span>
      </div>

      {ids.length === 0 ? (
        <div className="text-xs text-neutral-400 text-center py-6">空</div>
      ) : (
        <div className="relative">
          <div className="flex flex-col">
            {visible.map((id: string) => {
              const m = metadata?.[id]
              return (
                <div key={id} className="flex items-center gap-2 px-3 py-1.5 text-[11px] hover:bg-white/[0.03] transition-colors duration-200">
                  <div
                    className="w-4 h-4 rounded-full bg-cover bg-center flex-shrink-0"
                    style={{ backgroundImage: `url(${m?.isDynamic ? `${m.home.replace(/\/$/, "")}/icon.png` : `/icons/${id.split("-")[0]}.png`})` }}
                  />
                  <span className="truncate flex-1 op-60">{m?.name || id}</span>
                  {m?.isDynamic && <span className="text-xs text-neutral-400">dyn</span>}
                </div>
              )
            })}
          </div>

          {!expanded && hiddenCount > 0 && (
            <>
              <div className="absolute bottom-6 left-0 right-0 h-8 bg-gradient-to-t from-base to-transparent pointer-events-none" />
              <button
                type="button"
                onClick={() => setExpanded(true)}
                className="w-full min-h-11 py-2 text-center text-xs text-neutral-400 hover:text-neutral-200 transition-colors duration-300"
              >
                +{hiddenCount}
              </button>
            </>
          )}
          {expanded && hiddenCount > 0 && (
            <button
              type="button"
              onClick={() => setExpanded(false)}
              className="w-full min-h-11 py-2 text-center text-xs text-neutral-400 hover:text-neutral-200 transition-colors duration-300"
            >
              收合
            </button>
          )}
        </div>
      )}
    </div>
  )
}
