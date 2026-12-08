import { useRef, useState } from "react"
import { useBlocker } from "@tanstack/react-router"
import { AnimatePresence, motion } from "framer-motion"
import {
  type AdminSource,
  getAuthHeaders,
  normalizeCommaTags,
  parseTagsArray,
} from "./shared"

interface DiscoveredFeedItem {
  title: string
  url: string
  type: string
  note?: string
}

const SOURCE_COLORS = ["blue", "red", "green", "orange", "gray", "teal", "indigo", "emerald", "slate"]

export function AddSourceForm({ onSubmit, onCancelEdit, editingSource, isLoading, error }: {
  onSubmit: (data: Record<string, any>) => void
  onCancelEdit: () => void
  editingSource: AdminSource | null
  isLoading: boolean
  error: Error | null
}) {
  const [name, setName] = useState(editingSource?.name ?? "")
  const [provider, setProvider] = useState(editingSource?.provider || "rss")
  const [feedUrl, setFeedUrl] = useState(editingSource?.feed_url ?? "")
  const [subdomain, setSubdomain] = useState(editingSource?.subdomain ?? "")
  const [homeUrl, setHomeUrl] = useState(editingSource?.home_url ?? "")
  const [type, setType] = useState(editingSource?.type ?? "")
  const [columnId, setColumnId] = useState(editingSource?.column_id ?? "world")
  const [color, setColor] = useState(editingSource?.color ?? "blue")
  const [isMainstream, setIsMainstream] = useState(editingSource?.is_mainstream_media ?? 0)
  const [priorityWeight, setPriorityWeight] = useState(editingSource?.priority_weight ?? 0)
  const [tags, setTags] = useState<string>(() => parseTagsArray(editingSource?.tags).join(", "))
  const [badgeLabel, setBadgeLabel] = useState(editingSource?.badge_label ?? "")
  const [showAdvanced, setShowAdvanced] = useState(Boolean(editingSource))
  const [inputUrl, setInputUrl] = useState(editingSource?.feed_url || editingSource?.home_url || "")
  const [discoveredFeeds, setDiscoveredFeeds] = useState<DiscoveredFeedItem[]>([])
  const [isDiscovering, setIsDiscovering] = useState(false)
  const [discoverError, setDiscoverError] = useState("")

  const fields = JSON.stringify([name, provider, feedUrl, subdomain, homeUrl, type, columnId, color,
    isMainstream, priorityWeight, tags, badgeLabel, inputUrl])
  const initialFields = useRef(fields)
  const dirty = fields !== initialFields.current
  useBlocker({
    disabled: !dirty,
    enableBeforeUnload: dirty,
    shouldBlockFn: ({ current, next }) =>
      current.pathname !== next.pathname && !window.confirm("尚有未儲存的變更。要捨棄草稿並離開嗎？"),
  })

  const handleDiscover = async () => {
    if (!inputUrl.trim()) return
    setIsDiscovering(true)
    setDiscoverError("")
    setDiscoveredFeeds([])
    try {
      const res = await myFetch<{ title: string, feeds: DiscoveredFeedItem[] }>("/admin/discover", {
        method: "POST",
        headers: {
          ...getAuthHeaders(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ url: inputUrl.trim() }),
      })
      if (res?.feeds?.length) {
        setDiscoveredFeeds(res.feeds)
        if (res.title && !name) setName(res.title)
        if (res.feeds.length === 1) setFeedUrl(res.feeds[0].url)
      } else {
        setDiscoverError("未找到任何訂閱源，請點擊下方進階設定手動輸入訂閱網址。")
      }
    } catch (err: any) {
      setDiscoverError(err.message || "解析連結失敗，請點擊下方進階設定手動輸入網址。")
    } finally {
      setIsDiscovering(false)
    }
  }

  const submitDisabled = isLoading
    || !name.trim()
    || (provider === "buzzing" && !subdomain.trim())
    || (provider !== "buzzing" && !feedUrl.trim())

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (submitDisabled) return

    const parsedTags = normalizeCommaTags(tags)
    const rawInput = inputUrl.trim()
    const normalizedInput = rawInput
      ? (/^https?:\/\//i.test(rawInput) ? rawInput : `https://${rawInput}`)
      : ""
    onSubmit({
      name: name.trim(),
      provider,
      feed_url: feedUrl.trim(),
      subdomain: subdomain.trim(),
      home_url: homeUrl.trim() || (provider === "buzzing" ? `https://${subdomain.trim()}.buzzing.cc/` : normalizedInput),
      type,
      column_id: columnId,
      color,
      is_mainstream_media: isMainstream,
      priority_weight: priorityWeight,
      tags: JSON.stringify(parsedTags),
      badge_label: badgeLabel.trim(),
    })
  }

  const inputClass = "w-full min-w-0 px-3 py-2 rounded-md bg-white/[0.03] border border-white/8 focus-visible:outline-red-400 focus:border-red-400/60 transition-all duration-300 text-base md:text-sm placeholder:text-neutral-400"
  const labelClass = "text-xs text-neutral-300 mb-1.5 block"

  return (
    <form
      data-dirty={dirty}
      aria-busy={isLoading}
      onSubmit={handleSubmit}
      className="p-6 rounded-xl border border-white/8 bg-white/[0.02]"
    >
      <fieldset disabled={isLoading} className="min-w-0">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-sm font-medium op-70">
            {editingSource ? `編輯：${editingSource.name}` : "新增來源"}
          </h2>
          <button
            type="button"
            onClick={onCancelEdit}
            className="min-h-11 text-sm text-neutral-300 hover:text-white transition-opacity duration-300"
          >
            取消
          </button>
        </div>

        <div className="flex flex-col gap-5">
          {!editingSource && (
            <div className="border-b border-white/5 pb-5">
              <label htmlFor="source-discover" className={labelClass}>URL (網站或 RSS/Atom 訂閱連結)</label>
              <div className="flex flex-wrap gap-2">
                <input
                  id="source-discover"
                  className={`${inputClass} flex-[1_1_12rem]`}
                  placeholder="例如 https://example.com 或 https://example.com/feed.xml"
                  value={inputUrl}
                  onChange={e => setInputUrl(e.target.value)}
                />
                <button
                  type="button"
                  onClick={handleDiscover}
                  disabled={isDiscovering || !inputUrl.trim()}
                  className={$(
                    "min-h-11 px-3 py-2 rounded-md text-xs font-medium border border-white/10 hover:border-white/25 hover:bg-white/5 transition-all",
                    (isDiscovering || !inputUrl.trim()) && "op-20 cursor-not-allowed",
                  )}
                >
                  {isDiscovering ? "解析中..." : "解析與發現"}
                </button>
              </div>
              {discoverError && (
                <p className="text-xs text-red-300 mt-1">{discoverError}</p>
              )}

              {discoveredFeeds.length > 0 && (
                <div className="mt-3 bg-white/[0.015] border border-white/5 rounded-md p-3">
                  <p className="text-xs text-neutral-300 mb-2 font-sans">請選擇訂閱源網址：</p>
                  <div className="flex flex-col gap-1.5 font-sans">
                    {discoveredFeeds.map(f => (
                      <button
                        key={f.url}
                        type="button"
                        onClick={() => {
                          setFeedUrl(f.url)
                          setProvider(f.type === "rsshub" ? "rsshub" : "rss")
                        }}
                        className={$(
                          "text-left text-xs px-2.5 py-2 rounded transition-all duration-200 border flex flex-col gap-0.5",
                          feedUrl === f.url ? "bg-white/5 border-white/20 text-white" : "bg-transparent border-white/5 text-white/50 hover:bg-white/[0.03]",
                        )}
                      >
                        <span className="font-medium text-[11px] flex items-center gap-1.5">
                          {f.title}
                          {f.type === "rsshub" && <span className="text-[8px] bg-amber-500/10 text-amber-400 border border-amber-500/25 px-1 rounded">RSSHub</span>}
                        </span>
                        <span className="text-[9px] font-mono op-45 truncate block w-full">{f.url}</span>
                        {f.note && (
                          <span className="text-[9px] text-amber-400/80 leading-normal mt-1 border-t border-white/5 pt-1 block">
                            {f.note}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex flex-col gap-6">
            <div>
              <h3 className="text-xs font-semibold text-neutral-300 tracking-wider mb-3">基礎來源</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <label htmlFor="source-name" className={labelClass}>名稱</label>
                  <input id="source-name" className={inputClass} placeholder="例如 BBC" value={name} onChange={e => setName(e.target.value)} required />
                </div>
                <div>
                  <label htmlFor="source-provider" className={labelClass}>提供商 (Provider)</label>
                  <select id="source-provider" className={inputClass} value={provider} onChange={e => setProvider(e.target.value)}>
                    <option value="rss">RSS (預設)</option>
                    <option value="buzzing">Buzzing</option>
                    <option value="rsshub">RSSHub</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="source-feed" className={labelClass}>訂閱連結 (Feed URL)</label>
                  <input
                    id="source-feed"
                    className={inputClass}
                    placeholder="例如 https://example.com/feed.xml"
                    value={feedUrl}
                    onChange={e => setFeedUrl(e.target.value)}
                    disabled={provider === "buzzing"}
                    required={provider !== "buzzing"}
                  />
                </div>
                {provider === "buzzing" ? (
                  <div>
                    <label htmlFor="source-subdomain" className={labelClass}>Subdomain</label>
                    <div className="flex items-center gap-2">
                      <input
                        id="source-subdomain"
                        className={inputClass}
                        placeholder="bbc"
                        value={subdomain}
                        onChange={e => setSubdomain(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))}
                        required
                      />
                      <span className="text-xs text-neutral-400 whitespace-nowrap">.buzzing.cc</span>
                    </div>
                  </div>
                ) : (
                  <div>
                    <label htmlFor="source-home" className={labelClass}>官方網站 (Home URL)</label>
                    <input id="source-home" className={inputClass} placeholder="例如 https://example.com/" value={homeUrl} onChange={e => setHomeUrl(e.target.value)} />
                  </div>
                )}
              </div>
            </div>

            <div className="border-t border-white/5 pt-5">
              <h3 className="text-xs font-semibold text-neutral-300 tracking-wider mb-3">內容定義</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <label htmlFor="source-type" className={labelClass}>內容類型</label>
                  <select
                    id="source-type"
                    className={inputClass}
                    value={type}
                    onChange={(e) => {
                      const val = e.target.value
                      setType(val)
                      setIsMainstream(val === "" ? 1 : 0)
                    }}
                  >
                    <option value="">新聞 (時間流)</option>
                    <option value="hottest">最熱 (熱榜)</option>
                    <option value="realtime">實時 (快訊)</option>
                  </select>
                </div>
                {type === "" && (
                  <div>
                    <label htmlFor="source-column" className={labelClass}>分類歸屬</label>
                    <select id="source-column" className={inputClass} value={columnId} onChange={e => setColumnId(e.target.value)}>
                      <option value="world">國際</option>
                      <option value="china">國內</option>
                      <option value="tech">科技</option>
                      <option value="finance">財經</option>
                    </select>
                  </div>
                )}
              </div>
            </div>

            <div className="border-t border-white/5 pt-5">
              <h3 className="text-xs font-semibold text-neutral-300 tracking-wider mb-3">顯示位置 / 分發頁面</h3>
              <div className="flex gap-3 items-center mt-2 flex-wrap">
                <span className="text-xs text-white/50 flex items-center gap-1.5 bg-white/5 px-2.5 py-1 rounded">
                  <span className="i-ph:check text-green-400" /> 全部
                </span>

                {type === "" ? (
                  <label
                    className={$(
                      "text-xs flex items-center gap-1.5 border px-2.5 py-1 rounded cursor-pointer transition-all",
                      isMainstream === 1 ? "bg-white/10 border-white/20 text-white" : "bg-white/[0.01] border-white/5 text-neutral-300 hover:border-white/15",
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={isMainstream === 1}
                      onChange={e => setIsMainstream(e.target.checked ? 1 : 0)}
                      className="accent-white/50 cursor-pointer"
                    />
                    新聞
                  </label>
                ) : (
                  <span className="text-xs text-neutral-400 flex items-center gap-1.5 bg-white/[0.01] border border-white/5 px-2.5 py-1 rounded cursor-not-allowed">
                    <span className="i-ph:minus text-neutral-500" /> 新聞
                  </span>
                )}

                {(["hottest", "realtime"] as const).map((targetType) => {
                  const label = targetType === "hottest" ? "熱榜" : "快訊"
                  return type === targetType ? (
                    <span key={targetType} className="text-xs text-white/80 flex items-center gap-1.5 bg-white/10 border border-white/20 px-2.5 py-1 rounded">
                      <span className="i-ph:check text-green-400" /> {label}
                    </span>
                  ) : (
                    <span key={targetType} className="text-xs text-neutral-400 flex items-center gap-1.5 bg-white/[0.01] border border-white/5 px-2.5 py-1 rounded cursor-not-allowed">
                      <span className="i-ph:minus text-neutral-500" /> {label}
                    </span>
                  )
                })}
              </div>
              <p className="text-xs text-neutral-400 mt-2">
                {type === ""
                  ? "勾選「新聞」後，該來源的內容會分發至首頁的「新聞」主分頁，否則僅會出現在「分類歸屬」和「全部」分頁。"
                  : `內容類型為「${type === "hottest" ? "熱榜" : "快訊"}」，系統將自動分發到對應頁面，無需手動配置。`}
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowAdvanced(!showAdvanced)}
          aria-expanded={showAdvanced}
          className="mt-5 min-h-11 text-sm text-neutral-300 hover:text-white"
        >
          {showAdvanced ? "收起進階設定" : "進階設定"}
        </button>

        <AnimatePresence>
          {showAdvanced && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.25, ease: "easeInOut" }}
              className="overflow-hidden"
            >
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 mt-4 pt-4 border-t border-white/5">
                {provider === "buzzing" && (
                  <div>
                    <label htmlFor="source-home" className={labelClass}>官方網站 (Home URL)</label>
                    <input id="source-home" className={inputClass} placeholder="例如 https://example.com/" value={homeUrl} onChange={e => setHomeUrl(e.target.value)} />
                  </div>
                )}
                <div>
                  <label htmlFor="source-color" className={labelClass}>顏色</label>
                  <select id="source-color" className={inputClass} value={color} onChange={e => setColor(e.target.value)}>
                    {SOURCE_COLORS.map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="source-weight" className={labelClass}>排序權重</label>
                  <input id="source-weight" type="number" className={inputClass} value={priorityWeight} onChange={e => setPriorityWeight(Number(e.target.value) || 0)} />
                </div>
                <div>
                  <label htmlFor="source-tags" className={labelClass}>標籤 (Tags)</label>
                  <input id="source-tags" className={inputClass} value={tags} placeholder="ai, web3" onChange={e => setTags(e.target.value)} />
                </div>
                <div>
                  <label htmlFor="source-badge" className={labelClass}>Badge 標籤</label>
                  <input id="source-badge" className={inputClass} value={badgeLabel} placeholder="—" onChange={e => setBadgeLabel(e.target.value)} />
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {error && (
          <p role="alert" className="mt-4 text-sm text-red-300">
            {(error as any)?.data?.message || error.message}
          </p>
        )}

        <div className="flex justify-end mt-6">
          <button
            type="submit"
            disabled={submitDisabled}
            className={$(
              "px-5 py-2 rounded-md text-xs font-medium transition-all duration-300",
              "border border-white/10 hover:border-white/25 hover:bg-white/5",
              submitDisabled && "op-20 cursor-not-allowed",
            )}
          >
            {isLoading ? "處理中..." : editingSource ? "儲存" : "新增"}
          </button>
        </div>
      </fieldset>
    </form>
  )
}
