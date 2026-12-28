import { useRef, useState } from "react"
import { useBlocker } from "@tanstack/react-router"
import { type AdminSource, getAuthHeaders, normalizeCommaTags, parseTagsArray, sourceCategoryLabels } from "./shared"

interface DiscoveredFeed {
  title: string
  url: string
  type: string
  note?: string
}

const SOURCE_COLORS = ["blue", "red", "green", "orange", "gray", "teal", "indigo", "emerald", "slate"]
const fieldClass = "w-full min-w-0 min-h-control px-space-150 py-space-100 rounded-control bg-surface border border-line text-reading s:text-body placeholder:text-muted"
const actionClass = "min-h-control px-space-150 rounded-control border border-line text-body hover:bg-hover disabled:opacity-40"

function discoverFeeds(url: string) {
  return myFetch<{ title: string, feeds: DiscoveredFeed[] }>("/admin/discover", {
    method: "POST",
    headers: getAuthHeaders(),
    body: { url },
  })
}

export function AddSourceForm({ onSubmit, onCancelEdit, onDelete, editingSource, issue, isLoading, error }: {
  onSubmit: (data: Record<string, any>) => void
  onCancelEdit: () => void
  onDelete?: () => void
  editingSource: AdminSource | null
  issue?: string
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
  const [isActive, setIsActive] = useState(editingSource?.is_active !== 0)
  const [isMainstream, setIsMainstream] = useState(editingSource?.is_mainstream_media ?? 0)
  const [priorityWeight, setPriorityWeight] = useState(editingSource?.priority_weight ?? 0)
  const [tags, setTags] = useState(() => parseTagsArray(editingSource?.tags).join(", "))
  const [badgeLabel, setBadgeLabel] = useState(editingSource?.badge_label ?? "")
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [inputUrl, setInputUrl] = useState(editingSource?.feed_url || editingSource?.home_url || "")
  const [discoveredFeeds, setDiscoveredFeeds] = useState<DiscoveredFeed[]>([])
  const [isDiscovering, setIsDiscovering] = useState(false)
  const [discoverError, setDiscoverError] = useState("")
  const [isChecking, setIsChecking] = useState(false)
  const [checkResult, setCheckResult] = useState<{ url: string, message: string, ok: boolean }>()

  const fields = JSON.stringify([name, provider, feedUrl, subdomain, homeUrl, type, columnId, color,
    isActive, isMainstream, priorityWeight, tags, badgeLabel, inputUrl])
  const initialFields = useRef(fields)
  const dirty = fields !== initialFields.current
  const navigation = useBlocker({
    disabled: !dirty,
    enableBeforeUnload: dirty,
    withResolver: true,
    shouldBlockFn: ({ current, next }) => current.pathname !== next.pathname,
  })

  const handleDiscover = async () => {
    if (!inputUrl.trim()) return
    setIsDiscovering(true)
    setDiscoverError("")
    setDiscoveredFeeds([])
    try {
      const { title, feeds } = await discoverFeeds(inputUrl.trim())
      if (!feeds.length) {
        setDiscoverError("未找到订阅地址。请手动填写。")
        return
      }
      setDiscoveredFeeds(feeds)
      if (title && !name) setName(title)
      if (feeds.length === 1) {
        setFeedUrl(feeds[0].url)
        if (feeds[0].type === "rsshub") setProvider("rsshub")
      }
    } catch {
      setDiscoverError("无法查找订阅。请检查网址，或手动填写订阅地址。")
    } finally {
      setIsDiscovering(false)
    }
  }

  const handleCheck = async () => {
    const url = feedUrl.trim()
    setIsChecking(true)
    setCheckResult(undefined)
    try {
      const { feeds } = await discoverFeeds(url)
      const direct = feeds.find(feed => feed.type === "direct" || feed.type === "rsshub")
      const ok = !!direct && !direct.note
      const message = ok ? "订阅地址可以访问。" : "无法读取订阅。请检查地址。"
      setCheckResult({ url, message, ok })
    } catch {
      setCheckResult({ url, message: "无法连接。请检查地址并重试。", ok: false })
    } finally {
      setIsChecking(false)
    }
  }

  const submitDisabled = isLoading
    || !name.trim()
    || (provider === "buzzing" ? !subdomain.trim() : !feedUrl.trim())

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (submitDisabled || confirmDelete) return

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
      is_active: Number(isActive),
      is_mainstream_media: isMainstream,
      priority_weight: priorityWeight,
      tags: JSON.stringify(normalizeCommaTags(tags)),
      badge_label: badgeLabel.trim(),
    })
  }

  const currentResult = checkResult?.url === feedUrl.trim() ? checkResult : undefined

  return (
    <form data-dirty={dirty} aria-busy={isLoading} onSubmit={handleSubmit} className="p-space-200">
      <fieldset disabled={isLoading} className="min-w-0 flex flex-col gap-space-200">
        {navigation.status === "blocked" && (
          <div className="flex flex-wrap items-center justify-between gap-space-100 border border-line rounded-card p-space-150" role="group" aria-label="离开来源编辑">
            <p role="alert" className="text-body">放弃未保存的修改并离开？</p>
            <div className="flex gap-space-100">
              <button type="button" className={actionClass} onClick={navigation.reset}>继续编辑</button>
              <button type="button" className={`${actionClass} text-danger`} onClick={navigation.proceed}>放弃并离开</button>
            </div>
          </div>
        )}
        {!editingSource && (
          <div className="space-y-space-100">
            <label htmlFor="source-discover" className="text-caption">从网址查找订阅</label>
            <div className="flex flex-wrap gap-space-100">
              <input id="source-discover" className={`${fieldClass} flex-[1_1_var(--ds-size-search-field)]`}
                placeholder="https://example.com" value={inputUrl} onChange={e => setInputUrl(e.target.value)} />
              <button type="button" onClick={handleDiscover} disabled={isDiscovering || !inputUrl.trim()} className={actionClass}>
                {isDiscovering ? "查找中…" : "查找"}
              </button>
            </div>
            {discoverError && <p role="alert" className="text-caption text-danger">{discoverError}</p>}
            {discoveredFeeds.length > 0 && (
              <ul className="border border-line rounded-card">
                {discoveredFeeds.map(feed => (
                  <li key={feed.url}>
                    <button type="button" onClick={() => {
                      setFeedUrl(feed.url)
                      setProvider(feed.type === "rsshub" ? "rsshub" : "rss")
                      if (!name) setName(feed.title)
                    }} className="block w-full text-left min-h-control px-space-150 py-space-100 hover:bg-hover">
                      <span className="block text-body truncate">{feed.title}</span>
                      <span className="block text-caption text-muted truncate">{feed.url}</span>
                      {feed.note && <span className="block text-caption text-warning">暂时无法读取，可检查后手动添加。</span>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {provider === "buzzing" ? (
          <label className="grid gap-space-050 text-caption">
            Buzzing 子域名
            <span className="flex items-center gap-space-100">
              <input id="source-subdomain" className={fieldClass} placeholder="bbc" value={subdomain}
                onChange={e => setSubdomain(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))} required />
              <span className="text-muted">.buzzing.cc</span>
            </span>
          </label>
        ) : (
          <div className="grid gap-space-050">
            <label htmlFor="source-feed" className="text-caption">RSS 地址</label>
            <div className="flex flex-col items-start gap-space-100 xs:flex-row xs:items-stretch">
              <input id="source-feed" className={`${fieldClass} xs:flex-[1_1_var(--ds-size-search-field)]`}
                inputMode="url" spellCheck={false} placeholder="https://example.com/feed.xml"
                value={feedUrl} onChange={e => setFeedUrl(e.target.value)} required />
              {editingSource && (
                <button type="button" onClick={handleCheck} disabled={isChecking || !feedUrl.trim()} className={`${actionClass} shrink-0`}>
                  {isChecking ? "测试中…" : "测试连接"}
                </button>
              )}
            </div>
            {editingSource && (
              <p role="status" className={$("min-h-space-300 text-caption", currentResult?.ok ? "text-success" : "text-warning")}>
                {currentResult?.message ?? (!isChecking && issue ? `${issue}。请检查 RSS 地址。` : "")}
              </p>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 s:grid-cols-2 gap-space-150">
          <label className="grid gap-space-050 text-caption">
            名称
            <input className={fieldClass} value={name} onChange={e => setName(e.target.value)} required />
          </label>
          <label className="grid gap-space-050 text-caption">
            提供商
            <select className={fieldClass} value={provider} onChange={e => setProvider(e.target.value)}>
              <option value="rss">RSS</option>
              <option value="buzzing">Buzzing</option>
              <option value="rsshub">RSSHub</option>
            </select>
          </label>
        </div>

        <label className="flex items-center gap-space-100 min-h-control text-body">
          <input type="checkbox" checked={isActive} onChange={e => setIsActive(e.target.checked)} className="size-icon accent-accent" />
          启用此来源
        </label>

        <div className="border-t border-line">
          <button type="button" onClick={() => setShowAdvanced(!showAdvanced)} aria-expanded={showAdvanced}
            aria-controls="source-advanced" className="flex items-center gap-space-100 min-h-control text-body text-muted hover:text-strong">
            <span className={showAdvanced ? "i-ph:caret-down-bold" : "i-ph:caret-right-bold"} aria-hidden="true" />
            更多设置
          </button>
          <div id="source-advanced" hidden={!showAdvanced} className={showAdvanced ? "grid grid-cols-1 s:grid-cols-2 gap-space-150 pt-space-100" : "hidden"}>
            <label className="grid gap-space-050 text-caption">
              官网地址
              <input className={fieldClass} placeholder="https://example.com" value={homeUrl} onChange={e => setHomeUrl(e.target.value)} />
            </label>
            <label className="grid gap-space-050 text-caption">
              内容类型
              <select className={fieldClass} value={type} onChange={e => {
                setType(e.target.value)
                setIsMainstream(e.target.value === "" ? 1 : 0)
              }}>
                <option value="">新闻</option>
                <option value="hottest">热榜</option>
                <option value="realtime">快讯</option>
              </select>
            </label>
            {type === "" && (
              <>
                <label className="grid gap-space-050 text-caption">
                  地区或主题
                  <select className={fieldClass} value={columnId} onChange={e => setColumnId(e.target.value)}>
                    {Object.entries(sourceCategoryLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                  </select>
                </label>
                <label className="flex items-center gap-space-100 min-h-control text-body self-end">
                  <input type="checkbox" checked={isMainstream === 1} onChange={e => setIsMainstream(Number(e.target.checked))} className="size-icon accent-accent" />
                  显示在「新闻」
                </label>
              </>
            )}
            <label className="grid gap-space-050 text-caption">
              来源颜色
              <select className={fieldClass} value={color} onChange={e => setColor(e.target.value)}>
                {!SOURCE_COLORS.includes(color) && <option value={color}>{color}</option>}
                {SOURCE_COLORS.map(value => <option key={value} value={value}>{value}</option>)}
              </select>
            </label>
            <label className="grid gap-space-050 text-caption">
              排序权重
              <input type="number" className={fieldClass} value={priorityWeight} onChange={e => setPriorityWeight(Number(e.target.value) || 0)} />
            </label>
            <label className="grid gap-space-050 text-caption">
              标签
              <input className={fieldClass} value={tags} placeholder="用逗号分隔" onChange={e => setTags(e.target.value)} />
            </label>
            <label className="grid gap-space-050 text-caption">
              来源标识
              <input className={fieldClass} value={badgeLabel} onChange={e => setBadgeLabel(e.target.value)} />
            </label>
          </div>
        </div>

        {error && <p role="alert" className="text-body text-danger">{error.message || "操作失败，请重试。"}</p>}

        {confirmDelete && (
          <div className="flex flex-wrap items-center justify-between gap-space-100 border border-danger-line rounded-card p-space-150" role="group" aria-label="删除来源">
            <p className="text-body text-danger">删除「{editingSource?.name}」？</p>
            <div className="flex gap-space-100">
              <button type="button" className={actionClass} onClick={() => setConfirmDelete(false)}>取消删除</button>
              <button type="button" className={`${actionClass} text-danger`} onClick={onDelete}>确认删除</button>
            </div>
          </div>
        )}

        <div className="flex flex-wrap justify-between gap-space-100 border-t border-line pt-space-150">
          {onDelete && !confirmDelete && (
            <button type="button" onClick={() => setConfirmDelete(true)} className="min-h-control px-space-100 rounded-control text-body text-danger hover:bg-hover">删除来源</button>
          )}
          <div className="flex gap-space-100 ml-auto">
            <button type="button" className={actionClass} onClick={onCancelEdit}>取消</button>
            <button type="submit" disabled={submitDisabled || confirmDelete}
              className="min-h-control px-space-150 rounded-control text-body border border-accent-line bg-accent-surface text-accent hover:bg-accent-active disabled:opacity-40">
              {isLoading ? "处理中…" : editingSource ? "保存" : "新增"}
            </button>
          </div>
        </div>
      </fieldset>
    </form>
  )
}
