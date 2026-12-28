import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { sources } from "@shared/sources"
import { typeSafeObjectEntries } from "@shared/type.util"
import {
  EMPTY_OVERRIDE,
  STATIC_COLLAPSED_COUNT,
  type StaticOverride,
  type StaticSourceEntry,
  getAuthHeaders,
  normalizeCommaTags,
  parseTagsArray,
  sourceCategoryLabels,
} from "./shared"
import { SourceSwitch } from "./SourceBadges"
import { SourceListRow, SourceSkeletonRow } from "./SourceList"
import { getSourceIconUrl } from "~/utils/source-icon"

export function StaticSourceManager({ isAdmin }: { isAdmin: boolean }) {
  const queryClient = useQueryClient()
  const [expanded, setExpanded] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [showDeletedList, setShowDeletedList] = useState(false)

  const { data: overrides = [], isLoading: loadingOverrides, isError, refetch } = useQuery({
    queryKey: ["source-overrides-admin"],
    queryFn: async () => {
      const res: StaticOverride[] = await myFetch("/admin/source-overrides", {
        headers: getAuthHeaders(),
      })
      return res
    },
    enabled: isAdmin,
    retry: false,
  })

  const isLoading = !isAdmin || loadingOverrides

  const staticSourcesList = useMemo<StaticSourceEntry[]>(() => {
    return typeSafeObjectEntries(sources).map(([id, s]) => {
      const override = overrides.find(o => o.source_id === id)
      return {
        id: id as string,
        name: s.name,
        color: s.color,
        column_id: s.column,
        type: s.type,
        redirect: s.redirect,
        is_active: override?.is_hidden === 1 ? 0 : 1,
        is_deleted: override?.is_deleted === 1 ? 1 : 0,
        override,
      }
    })
  }, [overrides])

  const activeStaticSources = useMemo(() => {
    return staticSourcesList.filter(s => s.is_deleted === 0)
  }, [staticSourcesList])

  const deletedStaticSources = useMemo(() => {
    return staticSourcesList.filter(s => s.is_deleted === 1)
  }, [staticSourcesList])

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const handleSelectAll = (ids: string[]) => {
    setSelectedIds(new Set(ids))
  }

  const handleClearSelect = () => {
    setSelectedIds(new Set())
  }

  const [savingId, setSavingId] = useState<string | null>(null)

  const toggleMutation = useMutation({
    mutationFn: async ({ id, is_hidden, is_mainstream_media, priority_weight, tags, badge_label }: any) => {
      setSavingId(id)
      return await myFetch("/admin/source-overrides", {
        method: "PUT",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ id, is_hidden, is_mainstream_media, priority_weight, tags, badge_label }),
      })
    },
    onSuccess: (_, variables) => {
      queryClient.setQueryData(["source-overrides-admin"], (old: any[] | undefined) => {
        const payload = {
          source_id: variables.id,
          is_hidden: variables.is_hidden,
          is_mainstream_media: variables.is_mainstream_media,
          priority_weight: variables.priority_weight,
          tags: variables.tags,
          badge_label: variables.badge_label,
        }
        if (!old) return [payload]
        const existing = old.findIndex(o => o.source_id === variables.id)
        if (existing > -1) {
          const newArr = [...old]
          newArr[existing] = { ...old[existing], ...payload }
          return newArr
        }
        return [...old, payload]
      })
      queryClient.setQueryData(["source-overrides"], (old: string[] | undefined) => {
        const hiddenSet = new Set(old || [])
        if (variables.is_hidden === 1) hiddenSet.add(variables.id)
        else hiddenSet.delete(variables.id)
        return Array.from(hiddenSet)
      })
      queryClient.invalidateQueries({ queryKey: ["source-categories"] })
    },
    onSettled: () => {
      setSavingId(null)
    },
  })

  const deleteStaticMutation = useMutation({
    mutationFn: async ({ id, is_deleted }: { id: string, is_deleted: number }) => {
      return await myFetch("/admin/source-overrides", {
        method: "PUT",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ id, is_deleted }),
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["source-overrides-admin"] })
      queryClient.invalidateQueries({ queryKey: ["source-overrides"] })
      queryClient.invalidateQueries({ queryKey: ["source-categories"] })
    },
  })

  const bulkMutation = useMutation({
    mutationFn: async (payload: { ids: string[], is_hidden?: number, is_deleted?: number }) => {
      return await myFetch("/admin/source-overrides", {
        method: "PUT",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "bulk",
          ...payload,
        }),
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["source-overrides-admin"] })
      queryClient.invalidateQueries({ queryKey: ["source-overrides"] })
      queryClient.invalidateQueries({ queryKey: ["source-categories"] })
      setSelectedIds(new Set())
    },
  })

  const visibleSources = expanded ? activeStaticSources : activeStaticSources.slice(0, STATIC_COLLAPSED_COUNT)
  const hiddenCount = activeStaticSources.length - STATIC_COLLAPSED_COUNT

  return (
    <section className="mb-space-400" aria-labelledby="static-sources-heading">
      <div className="flex items-baseline justify-between mb-space-100">
        <h2 id="static-sources-heading" className="text-reading font-semibold text-strong">静态来源</h2>
        <span className="text-caption text-muted">{isLoading ? "—" : `${activeStaticSources.length} 个来源`}</span>
      </div>

      {/* Bulk Toolbar */}
      <fieldset disabled={isLoading || isError || bulkMutation.isPending} className="flex flex-wrap items-center justify-between gap-space-050 mb-space-100 disabled:opacity-50">
        <div className="flex items-center gap-space-100 text-caption">
          <span className="font-medium text-muted">批量操作</span>
          {selectedIds.size > 0 && <span className="text-caption text-muted">已选 {selectedIds.size} 项</span>}
        </div>

        <div className="flex flex-wrap items-center gap-space-100">
          {selectedIds.size === 0 ? (
            <>
              <button
                type="button"
                onClick={() => handleSelectAll(activeStaticSources.map(s => s.id))}
                className="text-caption min-h-control px-space-100 py-space-050 rounded-small hover:bg-hover border border-line transition-colors text-muted"
              >
                全选
              </button>
              <button
                type="button"
                onClick={() => {
                  if (confirm("确定要将所有启用中的静态来源设为「隐藏」吗？")) {
                    bulkMutation.mutate({ ids: activeStaticSources.map(s => s.id), is_hidden: 1 })
                  }
                }}
                className="text-caption min-h-control px-space-100 py-space-050 rounded-small hover:bg-hover border border-line text-default transition-colors"
              >
                全部关闭
              </button>
              <button
                type="button"
                onClick={() => {
                  bulkMutation.mutate({ ids: activeStaticSources.map(s => s.id), is_hidden: 0 })
                }}
                className="text-caption min-h-control px-space-100 py-space-050 rounded-small hover:bg-hover border border-line text-default transition-colors"
              >
                全部开启
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={handleClearSelect}
                className="text-caption min-h-control px-space-100 py-space-050 rounded-small hover:bg-hover border border-line transition-colors text-muted"
              >
                取消全选
              </button>
              <button
                type="button"
                onClick={() => {
                  bulkMutation.mutate({ ids: Array.from(selectedIds), is_hidden: 0 })
                }}
                className="text-caption min-h-control px-space-100 py-space-050 rounded-small hover:bg-hover border border-line text-default transition-colors"
              >
                开启选中
              </button>
              <button
                type="button"
                onClick={() => {
                  bulkMutation.mutate({ ids: Array.from(selectedIds), is_hidden: 1 })
                }}
                className="text-caption min-h-control px-space-100 py-space-050 rounded-small hover:bg-hover border border-line text-default transition-colors"
              >
                关闭选中
              </button>
              <button
                type="button"
                onClick={() => {
                  if (confirm(`确定要将选中的 ${selectedIds.size} 个静态来源移出您的来源库吗？\n(可在「已移除的来源」中还原。)`)) {
                    bulkMutation.mutate({ ids: Array.from(selectedIds), is_deleted: 1 })
                  }
                }}
                className="text-caption min-h-control px-space-100 py-space-050 rounded-small bg-accent-surface hover:bg-accent-active border border-accent-line text-accent transition-colors"
              >
                移除选中
              </button>
              <button
                type="button"
                onClick={() => {
                  const unselected = activeStaticSources.filter(s => !selectedIds.has(s.id)).map(s => s.id)
                  if (unselected.length === 0) return
                  if (confirm(`确定只保留这 ${selectedIds.size} 个来源，将其余的 ${unselected.length} 个来源全部移出您的来源库吗？`)) {
                    bulkMutation.mutate({ ids: unselected, is_deleted: 1 })
                  }
                }}
                className="text-caption min-h-control px-space-100 py-space-050 rounded-small hover:bg-hover border border-line text-default transition-colors"
              >
                只保留选中
              </button>
            </>
          )}
        </div>
      </fieldset>

      <div className="admin-source-grid">
        {isError ? (
          <div className="p-space-200 text-muted" role="status">
            无法加载静态来源的设置。
            <button type="button" onClick={() => refetch()} className="min-h-control px-space-100 text-accent underline">重试</button>
          </div>
        ) : (
          <ul className="admin-static-items" aria-busy={isLoading}>
            {isLoading ? (
              Array.from({ length: STATIC_COLLAPSED_COUNT }, (_, index) => (
                <li key={index} className="admin-static-entry" aria-hidden="true">
                  <span className="w-control" />
                  <SourceSkeletonRow />
                </li>
              ))
            ) : visibleSources.map(source => (
              <StaticSourceRow
                key={source.id}
                source={source}
                selected={selectedIds.has(source.id)}
                onSelect={() => toggleSelect(source.id)}
                onToggle={() => toggleMutation.mutate({
                  id: source.id,
                  is_hidden: source.is_active ? 1 : 0,
                  is_mainstream_media: source.override?.is_mainstream_media ?? -1,
                  priority_weight: source.override?.priority_weight ?? 0,
                  tags: source.override?.tags ?? "[]",
                  badge_label: source.override?.badge_label ?? "",
                })}
                onUpdateTraits={(traits: any) => toggleMutation.mutateAsync({
                  id: source.id,
                  is_hidden: source.is_active ? 0 : 1,
                  ...traits,
                })}
                onDelete={() => {
                  if (confirm(`确定要将「${source.name}」移出您的来源库吗？\n(可在「已移除的来源」中还原。)`)) {
                    deleteStaticMutation.mutate({ id: source.id, is_deleted: 1 })
                  }
                }}
                isSaving={savingId === source.id || deleteStaticMutation.isPending || bulkMutation.isPending}
              />
            ))}
          </ul>
        )}
        <div className="admin-source-foot text-caption">
          {isLoading && <span role="status">正在加载静态来源…</span>}
          {!isLoading && !isError && hiddenCount > 0 && (
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
              className="min-h-control text-body text-muted hover:text-strong"
            >
              {expanded ? "收起" : `展开其余 ${hiddenCount} 项`}
            </button>
          )}
        </div>
      </div>

      {/* Deleted / Excluded Drawer Section */}
      {!isLoading && deletedStaticSources.length > 0 && (
        <div className="mt-space-400 border-t border-line pt-space-200">
          <button
            type="button"
            aria-expanded={showDeletedList}
            onClick={() => setShowDeletedList(!showDeletedList)}
            className="flex items-center gap-space-100 min-h-control text-caption text-muted hover:text-default transition-colors"
          >
            <span className={showDeletedList ? "i-ph:caret-down-duotone" : "i-ph:caret-right-duotone"} aria-hidden="true" />
            显示已移除的来源 ({deletedStaticSources.length})
          </button>

          {showDeletedList && (
            <div className="overflow-hidden mt-space-150">
              <div className="grid grid-cols-1 s:grid-cols-2 m:grid-cols-3 gap-space-100 bg-surface border border-line rounded-card p-space-150 max-h-space-1000 overflow-y-auto font-sans">
                {deletedStaticSources.map((source) => {
                  const iconUrl = getSourceIconUrl(source.id, undefined, { isStatic: true })
                  return (
                    <div key={source.id} className="flex items-center justify-between p-space-100 rounded-small bg-surface border border-line">
                      <div className="flex items-center gap-space-100 min-w-0">
                        <img
                          src={iconUrl}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          className="w-icon-md h-icon-md rounded-full object-cover flex-shrink-0 border border-line"
                        />
                        <span className="text-caption font-medium text-muted truncate">{source.name}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteStaticMutation.mutate({ id: source.id, is_deleted: 0 })}
                        className="text-caption min-h-control px-space-100 py-space-050 rounded-small bg-hover hover:bg-hover text-default border border-line hover:border-line-strong transition-colors whitespace-nowrap"
                      >
                        还原
                      </button>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  )
}

function StaticSourceRow({ source, onToggle, onUpdateTraits, isSaving, selected, onSelect, onDelete }: {
  source: StaticSourceEntry
  onToggle: () => void
  onUpdateTraits: (traits: any) => Promise<any>
  isSaving: boolean
  selected: boolean
  onSelect: () => void
  onDelete: () => void
}) {
  const override = source.override || EMPTY_OVERRIDE

  const [isMainstream, setIsMainstream] = useState(String(override.is_mainstream_media ?? -1))
  const [weight, setWeight] = useState(String(override.priority_weight ?? 0))
  const [badgeLabel, setBadgeLabel] = useState(override.badge_label ?? "")
  const [tags, setTags] = useState(() => parseTagsArray(override.tags).join(", "))
  const [isOpen, setIsOpen] = useState(false)
  const detailId = `static-source-${source.id}`

  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle")
  const [errorMsg, setErrorMsg] = useState("")

  const inFlightRef = useRef(false)
  const pendingPayloadRef = useRef<any>(null)
  const debounceRef = useRef<any>(null)
  const lastSyncedRef = useRef<string>("")

  useEffect(() => {
    const fingerprint = JSON.stringify({
      m: override.is_mainstream_media,
      w: override.priority_weight,
      b: override.badge_label,
      t: override.tags,
    })
    if (fingerprint === lastSyncedRef.current) return
    lastSyncedRef.current = fingerprint
    if (saveStatus === "saving") return

    setIsMainstream(String(override.is_mainstream_media ?? -1))
    setWeight(String(override.priority_weight ?? 0))
    setBadgeLabel(override.badge_label ?? "")
    setTags(parseTagsArray(override.tags).join(", "))
  }, [override, saveStatus])

  const processQueue = useCallback(async () => {
    if (inFlightRef.current || !pendingPayloadRef.current) return
    inFlightRef.current = true
    const payload = pendingPayloadRef.current
    pendingPayloadRef.current = null
    setSaveStatus("saving")
    setErrorMsg("")
    try {
      await onUpdateTraits(payload)
      setSaveStatus("saved")
      setTimeout(() => setSaveStatus(prev => prev === "saved" ? "idle" : prev), 2000)
    } catch (err: any) {
      setSaveStatus("error")
      setErrorMsg(err.message || "保存失败")
    } finally {
      inFlightRef.current = false
      if (pendingPayloadRef.current) processQueue()
    }
  }, [onUpdateTraits])

  const handleBlur = () => {
    const parsedWeight = Number.parseInt(weight, 10)
    pendingPayloadRef.current = {
      is_mainstream_media: Number(isMainstream),
      priority_weight: Number.isFinite(parsedWeight) ? parsedWeight : 0,
      tags: JSON.stringify(normalizeCommaTags(tags)),
      badge_label: badgeLabel.trim(),
    }
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => processQueue(), 400)
  }

  const disabled = isSaving || saveStatus === "saving"
  const iconUrl = getSourceIconUrl(source.id, undefined, { isStatic: true })
  const category = source.type === "hottest" ? "热榜" : source.type === "realtime" ? "快讯" : sourceCategoryLabels[source.column_id ?? ""]
  const exception = saveStatus === "error" ? "保存失败" : !source.is_active ? "已隐藏" : undefined

  return (
    <li>
      <div className="admin-static-entry">
        <label className="grid size-control place-items-center cursor-pointer">
          <input
            type="checkbox"
            aria-label={`选择${source.name}${source.redirect ? "旧别名" : ""}`}
            checked={selected}
            onChange={onSelect}
            className="size-icon accent-accent"
          />
        </label>
        <SourceListRow
          name={source.name}
          icon={iconUrl}
          metadata={source.redirect ? "旧别名" : category ?? "静态来源"}
          aria-label={`编辑${source.name}${source.redirect ? "旧别名" : ""}`}
          exception={exception}
          aria-expanded={isOpen}
          aria-controls={isOpen ? detailId : undefined}
          onClick={() => setIsOpen(!isOpen)}
        />
      </div>

      {isOpen && (
        <div id={detailId}>
          <div className="p-space-150 flex flex-wrap items-center gap-x-space-150 gap-y-space-100 text-caption border-t border-line">
            <label className="flex items-center gap-space-075 text-default">
              <span className="text-muted shrink-0">新闻归属</span>
              <select
                value={isMainstream}
                onChange={e => setIsMainstream(e.target.value)}
                onBlur={handleBlur}
                disabled={disabled}
                className="min-h-control bg-transparent border-b border-line text-center focus:border-line transition-colors"
              >
                <option value="-1">依系统</option>
                <option value="1">加入新闻</option>
                <option value="0">排除新闻</option>
              </select>
            </label>
            <label className="flex items-center gap-space-075 text-default" title="站方默认排序；访客可在首页自行拖拽">
              <span className="text-muted">权重</span>
              <input
                type="number"
                value={weight}
                onChange={e => setWeight(e.target.value)}
                onBlur={handleBlur}
                disabled={disabled}
                className="min-h-control bg-transparent border-b border-line w-control text-center focus:border-line transition-colors font-mono"
              />
            </label>
            <label className="flex items-center gap-space-075 text-default">
              <span className="text-muted">标识</span>
              <input
                value={badgeLabel}
                onChange={e => setBadgeLabel(e.target.value)}
                onBlur={handleBlur}
                disabled={disabled}
                placeholder="—"
                className="min-h-control bg-transparent border-b border-line w-space-600 text-center focus:border-line transition-colors"
              />
            </label>
            <label className="flex flex-1 items-center gap-space-075 text-default min-w-0">
              <span className="text-muted shrink-0">标签</span>
              <input
                value={tags}
                onChange={e => setTags(e.target.value)}
                onBlur={handleBlur}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); handleBlur() } }}
                disabled={disabled}
                placeholder="news, ai"
                className="min-h-control bg-transparent border-b border-line flex-1 min-w-0 focus:border-line transition-colors"
              />
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-space-100 px-space-150 pb-space-100">
            <span className="text-caption text-muted">在阅读页显示</span>
            <SourceSwitch name={source.name} active={!!source.is_active} disabled={disabled} onToggle={onToggle} />
            <span role={saveStatus === "error" ? "alert" : "status"} className="text-caption text-muted">
              {saveStatus === "saving" ? "保存中…" : saveStatus === "saved" ? "已保存" : saveStatus === "error" ? errorMsg : ""}
            </span>
            <button type="button" onClick={onDelete} disabled={disabled}
              className="ml-auto min-h-control px-space-100 rounded-control text-caption text-danger hover:bg-hover">
              移除来源
            </button>
          </div>
        </div>
      )}
    </li>
  )
}
