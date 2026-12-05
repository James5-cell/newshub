import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { AnimatePresence, motion } from "framer-motion"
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
} from "./shared"
import { SourceSwitch } from "./SourceBadges"

export function StaticSourceManager({ isAdmin }: { isAdmin: boolean }) {
  const queryClient = useQueryClient()
  const { loggedIn } = useLogin()
  const [expanded, setExpanded] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [showDeletedList, setShowDeletedList] = useState(false)

  const { data: overrides = [], isLoading } = useQuery({
    queryKey: ["source-overrides-admin"],
    queryFn: async () => {
      const res: StaticOverride[] = await myFetch("/admin/source-overrides", {
        headers: getAuthHeaders(),
      })
      return res
    },
    enabled: !!isAdmin && loggedIn,
    retry: false,
  })

  const staticSourcesList = useMemo<StaticSourceEntry[]>(() => {
    return typeSafeObjectEntries(sources).map(([id, s]) => {
      const override = overrides.find(o => o.source_id === id)
      return {
        id: id as string,
        name: s.name,
        color: s.color,
        column_id: s.column,
        type: s.type,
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
      queryClient.invalidateQueries({ queryKey: ["source-categories-preview"] })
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
      queryClient.invalidateQueries({ queryKey: ["source-categories-preview"] })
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
      queryClient.invalidateQueries({ queryKey: ["source-categories-preview"] })
      queryClient.invalidateQueries({ queryKey: ["source-overrides"] })
      queryClient.invalidateQueries({ queryKey: ["source-categories"] })
      setSelectedIds(new Set())
    },
  })

  const visibleSources = expanded ? activeStaticSources : activeStaticSources.slice(0, STATIC_COLLAPSED_COUNT)
  const hiddenCount = activeStaticSources.length - STATIC_COLLAPSED_COUNT

  return (
    <section className="mb-14">
      <div className="flex items-baseline justify-between mb-1">
        <h2 className="text-sm font-medium op-60 tracking-wide">靜態來源</h2>
        <span className="text-xs text-neutral-400">{activeStaticSources.length} 項啟用</span>
      </div>
      <p className="text-xs text-neutral-400 mb-4">權重越大排越前。讀者可在首頁調整來源順序，登入後可跨裝置同步。</p>

      {/* Bulk Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5 bg-white/[0.015] border border-white/5 rounded-xl p-3.5">
        <div className="flex items-center gap-2 text-xs">
          <span className="font-medium text-white/70">批次操作</span>
          {selectedIds.size > 0 && (
            <span className="text-[10px] bg-white/10 px-1.5 py-0.5 rounded text-white/90">已選 {selectedIds.size} 項</span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedIds.size === 0 ? (
            <>
              <button
                type="button"
                onClick={() => handleSelectAll(activeStaticSources.map(s => s.id))}
                className="text-xs min-h-11 px-2 py-1 rounded bg-white/5 hover:bg-white/10 border border-white/5 transition-all text-white/70"
              >
                全選
              </button>
              <button
                type="button"
                onClick={() => {
                  if (confirm("確定要將所有啟用中的靜態來源設為「隱藏」嗎？")) {
                    bulkMutation.mutate({ ids: activeStaticSources.map(s => s.id), is_hidden: 1 })
                  }
                }}
                className="text-xs min-h-11 px-2 py-1 rounded bg-amber-500/10 hover:bg-amber-500/15 border border-amber-500/20 text-amber-300 transition-all"
              >
                全部關閉
              </button>
              <button
                type="button"
                onClick={() => {
                  bulkMutation.mutate({ ids: activeStaticSources.map(s => s.id), is_hidden: 0 })
                }}
                className="text-xs min-h-11 px-2 py-1 rounded bg-emerald-500/10 hover:bg-emerald-500/15 border border-emerald-500/20 text-emerald-300 transition-all"
              >
                全部開啟
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={handleClearSelect}
                className="text-xs min-h-11 px-2 py-1 rounded bg-white/5 hover:bg-white/10 border border-white/5 transition-all text-white/70"
              >
                取消全選
              </button>
              <button
                type="button"
                onClick={() => {
                  bulkMutation.mutate({ ids: Array.from(selectedIds), is_hidden: 0 })
                }}
                className="text-xs min-h-11 px-2 py-1 rounded bg-emerald-500/15 hover:bg-emerald-500/20 border border-emerald-500/25 text-emerald-300 transition-all"
              >
                開啟選中
              </button>
              <button
                type="button"
                onClick={() => {
                  bulkMutation.mutate({ ids: Array.from(selectedIds), is_hidden: 1 })
                }}
                className="text-xs min-h-11 px-2 py-1 rounded bg-amber-500/15 hover:bg-amber-500/20 border border-amber-500/25 text-amber-300 transition-all"
              >
                關閉選中
              </button>
              <button
                type="button"
                onClick={() => {
                  if (confirm(`確定要將選中的 ${selectedIds.size} 個靜態來源移出您的來源庫嗎？\n(此操作為排除設定，可在下方已移除清單中還原)`)) {
                    bulkMutation.mutate({ ids: Array.from(selectedIds), is_deleted: 1 })
                  }
                }}
                className="text-xs min-h-11 px-2 py-1 rounded bg-red-500/15 hover:bg-red-500/20 border border-red-500/25 text-red-300 transition-all"
              >
                移除選中
              </button>
              <button
                type="button"
                onClick={() => {
                  const unselected = activeStaticSources.filter(s => !selectedIds.has(s.id)).map(s => s.id)
                  if (unselected.length === 0) return
                  if (confirm(`確定只保留這 ${selectedIds.size} 個來源，將其餘的 ${unselected.length} 個來源全部移出您的來源庫嗎？`)) {
                    bulkMutation.mutate({ ids: unselected, is_deleted: 1 })
                  }
                }}
                className="text-xs min-h-11 px-2 py-1 rounded bg-blue-500/15 hover:bg-blue-500/20 border border-blue-500/25 text-blue-300 transition-all"
              >
                只保留選中
              </button>
            </>
          )}
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-12">
          <span className="i-ph:circle-dashed-duotone text-xl animate-spin op-20" />
        </div>
      ) : (
        <div className="relative">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-px rounded-xl overflow-hidden border border-white/5">
            <AnimatePresence initial={false}>
              {visibleSources.map(source => (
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
                    if (confirm(`確定要將「${source.name}」移出您的來源庫嗎？\n(移除後您仍可在下方已移除清單中還原)`)) {
                      deleteStaticMutation.mutate({ id: source.id, is_deleted: 1 })
                    }
                  }}
                  isSaving={savingId === source.id || deleteStaticMutation.isPending || bulkMutation.isPending}
                />
              ))}
            </AnimatePresence>
          </div>

          {!expanded && hiddenCount > 0 && (
            <div className="relative mt-0">
              <div className="absolute -top-16 left-0 right-0 h-16 bg-gradient-to-t from-base to-transparent pointer-events-none" />
              <button
                type="button"
                onClick={() => setExpanded(true)}
                className="w-full py-3 text-center min-h-11 text-sm text-neutral-300 hover:text-white transition-opacity duration-300"
              >
                展開其餘 {hiddenCount} 項
              </button>
            </div>
          )}
          {expanded && hiddenCount > 0 && (
            <button
              type="button"
              onClick={() => setExpanded(false)}
              className="w-full py-3 text-center min-h-11 text-sm text-neutral-300 hover:text-white transition-opacity duration-300"
            >
              收合
            </button>
          )}
        </div>
      )}

      {/* Deleted / Excluded Drawer Section */}
      {!isLoading && deletedStaticSources.length > 0 && (
        <div className="mt-8 border-t border-white/5 pt-4">
          <button
            type="button"
            onClick={() => setShowDeletedList(!showDeletedList)}
            className="flex items-center gap-2 text-xs text-white/40 hover:text-white/70 transition-colors"
          >
            <span className={showDeletedList ? "i-ph:caret-down-duotone" : "i-ph:caret-right-duotone"} />
            顯示已移除的來源 ({deletedStaticSources.length})
          </button>

          <AnimatePresence>
            {showDeletedList && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="overflow-hidden mt-3"
              >
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2 bg-white/[0.01] border border-white/5 rounded-xl p-3 max-h-60 overflow-y-auto font-sans">
                  {deletedStaticSources.map(source => (
                    <div key={source.id} className="flex items-center justify-between p-2 rounded bg-white/[0.02] border border-white/5">
                      <div className="flex items-center gap-2 min-w-0">
                        <div
                          className="w-5 h-5 rounded-full bg-cover bg-center flex-shrink-0 border border-white/8"
                          style={{ backgroundImage: `url(/icons/${source.id.split("-")[0]}.png)` }}
                        />
                        <span className="text-xs font-medium text-white/60 truncate">{source.name}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteStaticMutation.mutate({ id: source.id, is_deleted: 0 })}
                        className="text-xs min-h-11 px-2 py-1 rounded bg-white/5 hover:bg-white/10 text-white/80 border border-white/5 hover:border-white/20 transition-all whitespace-nowrap"
                      >
                        還原
                      </button>
                    </div>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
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
      setErrorMsg(err.message || "儲存失敗")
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
  const weightNum = Number(weight) || 0
  const mainstreamNum = Number(isMainstream)

  return (
    <motion.div
      layout
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className={$(
        "group relative flex flex-col transition-all duration-300 border-b border-white/5",
        "bg-white/[0.02] hover:bg-white/[0.05]",
      )}
    >
      <div className="grid grid-cols-[auto_auto_minmax(0,1fr)] items-center gap-x-2 px-4 py-3 md:flex md:gap-3">
        <label className="grid w-11 h-11 place-items-center cursor-pointer">
          <input
            type="checkbox"
            aria-label={`選取${source.name}`}
            checked={selected}
            onChange={onSelect}
            className="accent-white/50 cursor-pointer w-3.5 h-3.5"
          />
        </label>

        <div
          className="w-7 h-7 rounded-full bg-cover bg-center flex-shrink-0 border border-white/8"
          style={{ backgroundImage: `url(/icons/${source.id.split("-")[0]}.png)` }}
        />
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="text-sm font-medium op-85 truncate">{source.name}</span>
            {!source.is_active && (
              <span className="text-xs px-1.5 py-0.5 rounded bg-white/5 text-neutral-400">隱藏</span>
            )}
            {mainstreamNum === 1 && (
              <span className="text-xs px-1.5 py-0.5 rounded bg-white/5 text-neutral-400">新聞</span>
            )}
            {weightNum !== 0 && (
              <span className="text-xs px-1.5 py-0.5 rounded bg-white/5 text-neutral-400 font-mono">{weightNum}</span>
            )}
            {saveStatus === "saving" && <span className="text-[9px] op-40 animate-pulse">...</span>}
            {saveStatus === "saved" && <span className="text-xs text-green-300">已儲存</span>}
            {saveStatus === "error" && <span className="text-xs text-red-300" title={errorMsg}>error</span>}
          </div>
        </div>

        <div className="col-span-3 flex items-center justify-end gap-2 flex-shrink-0">
          <button
            type="button"
            onClick={() => setIsOpen(!isOpen)}
            className="grid h-11 w-11 place-items-center rounded-md text-neutral-300 hover:bg-white/8"
            title="編輯屬性"
          >
            <span className="i-ph:sliders-horizontal-duotone text-sm inline-block" />
          </button>

          <button
            type="button"
            onClick={onDelete}
            className="grid h-11 w-11 place-items-center rounded-md text-neutral-400 hover:bg-red-500/10 hover:text-red-400"
            title="從我的來源庫移除"
          >
            <span className="i-ph:trash-duotone text-sm inline-block" />
          </button>

          <SourceSwitch name={source.name} active={!!source.is_active} disabled={disabled} onToggle={onToggle} />
        </div>
      </div>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: "easeInOut" }}
            className="overflow-hidden"
          >
            <div className="px-4 pb-3 pt-1 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] border-t border-white/5">
              <label className="flex items-center gap-1.5 text-neutral-300">
                <span className="text-neutral-400 shrink-0">歸屬</span>
                <select
                  value={isMainstream}
                  onChange={e => setIsMainstream(e.target.value)}
                  onBlur={handleBlur}
                  disabled={disabled}
                  className="bg-transparent border-b border-white/10 text-center py-0.5 focus:border-white/30 transition-colors"
                >
                  <option value="-1">依系統</option>
                  <option value="1">加入新聞</option>
                  <option value="0">排除新聞</option>
                </select>
              </label>
              <label className="flex items-center gap-1.5 text-neutral-300" title="站方預設排序；訪客可在首頁自行拖曳">
                <span className="text-neutral-400">權重</span>
                <input
                  type="number"
                  value={weight}
                  onChange={e => setWeight(e.target.value)}
                  onBlur={handleBlur}
                  disabled={disabled}
                  className="bg-transparent border-b border-white/10 w-10 text-center py-0.5 focus:border-white/30 transition-colors font-mono"
                />
              </label>
              <label className="flex items-center gap-1.5 text-neutral-300">
                <span className="text-neutral-400">Badge</span>
                <input
                  value={badgeLabel}
                  onChange={e => setBadgeLabel(e.target.value)}
                  onBlur={handleBlur}
                  disabled={disabled}
                  placeholder="—"
                  className="bg-transparent border-b border-white/10 w-14 text-center py-0.5 focus:border-white/30 transition-colors"
                />
              </label>
              <label className="flex flex-1 items-center gap-1.5 text-neutral-300 min-w-0">
                <span className="text-neutral-400 shrink-0">標籤</span>
                <input
                  value={tags}
                  onChange={e => setTags(e.target.value)}
                  onBlur={handleBlur}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); handleBlur() } }}
                  disabled={disabled}
                  placeholder="news, ai"
                  className="bg-transparent border-b border-white/10 flex-1 min-w-0 py-0.5 focus:border-white/30 transition-colors"
                />
              </label>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}
