import { safeSessionStorage } from "@shared/storage"
import * as Dialog from "@radix-ui/react-dialog"
import { Command } from "cmdk"
import type { SourceID } from "@shared/types"
import { type KeyboardEvent, useEffect, useMemo, useRef, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import pinyin from "@shared/pinyin.json"
import { sanitizeHttpUrl } from "@shared/url"
import { narrowViewportQuery } from "~/styles/breakpoints"
import { CardWrapper } from "~/components/column/card"
import { searchDraftKey } from "~/hooks/useSearch"
import { getSourceIconUrl } from "~/utils/source-icon"

import "./cmdk.css"

interface SourceItemProps {
  id: SourceID
  name: string
  title?: string
  column: any
  pinyin: string
}

function groupByColumn(items: SourceItemProps[]) {
  return items.reduce((acc, item) => {
    const k = acc.find(i => i.column === item.column)
    if (k) k.sources = [...k.sources, item]
    else acc.push({ column: item.column, sources: [item] })
    return acc
  }, [] as {
    column: string
    sources: SourceItemProps[]
  }[]).sort((m, n) => {
    if (m.column === "科技") return -1
    if (n.column === "科技") return 1

    if (m.column === "未分类") return 1
    if (n.column === "未分类") return -1

    return m.column < n.column ? -1 : 1
  })
}

const getIconStyle = (id: string, metadata: any) => {
  const url = getSourceIconUrl(id, metadata?.[id], { isStatic: true })
  return url ? { backgroundImage: `url(${url})` } : undefined
}

function keepNativeActivation(event: KeyboardEvent<HTMLElement>) {
  // cmdk reserves Enter for selecting a result, including when focus is on a sibling control.
  if (event.key === "Enter") event.stopPropagation()
}

export function SearchBar() {
  const { opened, toggle } = useSearchBar()
  const { data: catData, isError: directoryError, isLoading: directoryLoading, refetch: reloadDirectory } = useSourceCategories()

  const [query, setQuery] = useState(() => opened ? safeSessionStorage.getItem(searchDraftKey) ?? "" : "")
  const [debouncedQuery, setDebouncedQuery] = useState(query)
  const prevOpenedRef = useRef(opened)

  useEffect(() => {
    const wasOpened = prevOpenedRef.current
    prevOpenedRef.current = opened
    if (opened && !wasOpened) {
      const draft = safeSessionStorage.getItem(searchDraftKey) ?? ""
      if (draft) {
        setQuery(draft)
        setDebouncedQuery(draft)
      }
    } else if (!opened && wasOpened) {
      safeSessionStorage.removeItem(searchDraftKey)
      setQuery("")
      setDebouncedQuery("")
    }
  }, [opened])

  useEffect(() => {
    if (opened) safeSessionStorage.setItem(searchDraftKey, query)
  }, [opened, query])

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedQuery(query)
    }, 450)
    return () => clearTimeout(handler)
  }, [query])

  const trimmedDebounced = debouncedQuery.trim()
  const { data: searchResults, isFetching, isError, refetch } = useQuery({
    queryKey: ["search", trimmedDebounced],
    queryFn: async () => {
      if (trimmedDebounced.length < 2) return null
      return await myFetch<{
        intent: string
        sources: Array<{ id: SourceID, name: string, title?: string, column: string, color: string }>
        items: Array<{
          id: string | number
          title: string
          url: string
          mobileUrl?: string
          pubDate?: number | string
          sourceId: SourceID
          sourceName: string
          sourceColor: string
        }>
      }>(`/search?q=${encodeURIComponent(trimmedDebounced)}`)
    },
    enabled: opened && trimmedDebounced.length >= 2,
    retry: false,
    staleTime: 15000,
  })

  const sourceItems = useMemo(() => {
    const list: SourceItemProps[] = []
    const meta = catData?.metadata || {}

    typeSafeObjectEntries(sources)
      .filter(([k, s]) => !s.redirect && meta[k])
      .forEach(([k, s]) => {
        const m = meta[k]
        list.push({
          id: k,
          title: m?.title || s.title || "",
          column: s.column && s.column in columns ? columns[s.column as keyof typeof columns].zh : "未分类",
          name: m?.name || s.name,
          pinyin: pinyin?.[k as keyof typeof pinyin] ?? "",
        })
      })

    Object.entries(meta).forEach(([k, m]) => {
      if (m.isDynamic && !list.some(item => item.id === k)) {
        list.push({
          id: k as SourceID,
          title: m.title || "",
          column: m.column_id && m.column_id in columns ? columns[m.column_id as keyof typeof columns].zh : "未分类",
          name: m.name,
          pinyin: "",
        })
      }
    })

    return groupByColumn(list)
  }, [catData])

  const inputRef = useRef<HTMLInputElement | null>(null)
  const returnFocus = useRef<HTMLElement | null>(null)
  const [preferredValue, setPreferredValue] = useState("")

  const trimmedQuery = query.trim().toLowerCase()
  const hasSearchQuery = trimmedQuery.length > 0
  const localSourceMatches = useMemo(() => {
    if (!trimmedQuery) return []
    const matches: SourceItemProps[] = []
    for (const group of sourceItems) {
      for (const src of group.sources) {
        const hay = `${src.id} ${src.name} ${src.title ?? ""} ${src.pinyin}`.toLowerCase()
        if (hay.includes(trimmedQuery)) matches.push(src)
      }
    }
    return matches.slice(0, 10)
  }, [sourceItems, trimmedQuery])

  const mergedMatchedSources = useMemo(() => {
    if (!hasSearchQuery) return []
    const byId = new Map<string, SourceItemProps>()
    for (const src of localSourceMatches) byId.set(src.id, src)
    if (searchResults?.sources) {
      for (const src of searchResults.sources) {
        if (!byId.has(src.id)) {
          byId.set(src.id, {
            id: src.id,
            name: src.name,
            title: src.title,
            column: src.column,
            pinyin: "",
          })
        }
      }
    }
    return Array.from(byId.values()).slice(0, 10)
  }, [hasSearchQuery, localSourceMatches, searchResults])

  const matchedArticles = useMemo(
    () => (trimmedQuery.length >= 2 && searchResults?.items ? searchResults.items : []),
    [trimmedQuery.length, searchResults],
  )
  const searching = trimmedQuery.length >= 2 && (query !== debouncedQuery || isFetching)
  const options = useMemo(() => {
    const entries = new Map<string, SourceID>()
    if (!hasSearchQuery) {
      for (const group of sourceItems) {
        for (const source of group.sources) entries.set(source.id, source.id)
      }
    } else {
      for (const source of mergedMatchedSources) entries.set(source.id, source.id)
      if (!searching && !isError) {
        for (const item of matchedArticles) entries.set(articleValue(item), item.sourceId)
      }
    }
    return entries
  }, [hasSearchQuery, searching, isError, mergedMatchedSources, matchedArticles, sourceItems])
  const value = options.has(preferredValue) ? preferredValue : options.keys().next().value ?? ""
  const previewId = options.get(value)
  const searchFailed = trimmedQuery.length >= 2 && !searching && isError
  const directoryUnavailable = !hasSearchQuery && !sourceItems.length
  let status = ""
  if (searching) status = "正在搜索…"
  else if (searchFailed) status = "搜索暂时不可用。"
  else if (hasSearchQuery && trimmedQuery.length === 1 && !mergedMatchedSources.length) status = "输入至少 2 个字符以搜索新闻标题。"
  else if (hasSearchQuery && !options.size && (trimmedQuery.length < 2 || searchResults)) status = "没有找到结果，试试其他关键词。"
  else if (directoryUnavailable) {
    status = directoryLoading ? "正在加载来源清单…" : directoryError ? "来源清单暂时无法加载，仍可输入关键词搜索新闻。" : "暂无可浏览的来源，可输入关键词搜索新闻。"
  }

  return (
    <Dialog.Root open={opened} onOpenChange={toggle}>
      <Dialog.Portal>
        <Dialog.Overlay cmdk-overlay="" />
        <Dialog.Content
          cmdk-dialog=""
          aria-describedby={undefined}
          onOpenAutoFocus={event => {
            event.preventDefault()
            returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
            inputRef.current?.focus()
          }}
          onCloseAutoFocus={event => {
            event.preventDefault()
            const target = returnFocus.current
            const trigger = target?.isConnected && target !== document.body ? target : document.getElementById("open-news-search")
            trigger?.focus({ preventScroll: true })
          }}
        >
          <Dialog.Title className="sr-only">搜索新闻和来源</Dialog.Title>
          <Command label="搜索新闻和来源" value={value} onValueChange={setPreferredValue} shouldFilter={false}>
            <div className="flex items-center gap-space-050 border-b border-line p-space-050">
              <Command.Input
                ref={inputRef}
                aria-label="搜索新闻和来源"
                placeholder="搜索新闻或来源…"
                value={query}
                onValueChange={setQuery}
              />
              <button type="button" onClick={() => toggle(false)} onKeyDown={keepNativeActivation} aria-label="关闭搜索" className="w-control h-control shrink-0 flex items-center justify-center rounded-control text-muted hover:text-strong hover:bg-hover">
                <span className="i-ph:x text-reading" aria-hidden="true" />
              </button>
            </div>
            <p className="px-space-200 pt-space-150 text-caption text-muted">选择来源可关注或取消关注；选择新闻可打开原文。</p>
            <div className="search-panes">
              <div className="search-results">
                <p className="search-status text-body text-muted" role="status">{status}</p>
                {(searchFailed || (directoryUnavailable && directoryError)) && (
                  <button type="button" className="self-start min-h-control mx-space-200 text-body text-accent underline" onKeyDown={keepNativeActivation} onClick={() => {
                    inputRef.current?.focus()
                    if (searchFailed) void refetch()
                    else void reloadDirectory()
                  }}>
                    {searchFailed ? "重新搜索" : "重试来源清单"}
                  </button>
                )}
                <Command.List label="搜索结果" hidden={!options.size}>
                  {hasSearchQuery && options.size > 0 ? (
                    <>
                      {mergedMatchedSources.length > 0 && (
                        <Command.Group heading="来源">
                          {mergedMatchedSources.map(src => (
                            <SourceItem
                              key={src.id}
                              item={src}
                              metadata={catData?.metadata}
                            />
                          ))}
                        </Command.Group>
                      )}
                      {matchedArticles.length > 0 && (
                        <Command.Group heading="相关新闻">
                          {matchedArticles.map(item => (
                            <NewsItemRow
                              key={articleValue(item)}
                              item={item}
                              metadata={catData?.metadata}
                            />
                          ))}
                        </Command.Group>
                      )}
                    </>
                  ) : !hasSearchQuery && sourceItems.map(({ column, sources }) => (
                    <Command.Group heading={column} key={column}>
                      {sources.map(item => (
                        <SourceItem item={item} key={item.id} metadata={catData?.metadata} />
                      ))}
                    </Command.Group>
                  ))}
                </Command.List>
              </div>
              <div className="search-preview" onKeyDown={keepNativeActivation}>
                {previewId && <CardWrapper key={previewId} id={previewId} />}
              </div>
            </div>
          </Command>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function SourceItem({ item, metadata }: {
  item: SourceItemProps
  metadata: any
}) {
  const { isFocused, toggleFocus } = useFocusWith(item.id)
  return (
    <Command.Item
      keywords={[item.name, item.title ?? "", item.pinyin]}
      value={item.id}
      aria-label={`${item.name}，${isFocused ? "已关注，选择以取消关注" : "选择以关注"}`}
      className="flex justify-between items-center p-space-100 rounded-control hover:bg-hover aria-selected:bg-hover"
      onSelect={toggleFocus}
    >
      <span className="flex gap-space-100 items-center">
        <span
          className={$("w-icon h-icon rounded-control bg-cover")}
          style={getIconStyle(item.id, metadata)}
        />
        <span>{item.name}</span>
        <span className="text-caption text-default self-end mb-space-050">{item.title}</span>
      </span>
      <span className="flex items-center gap-space-050 text-caption text-muted">
        <span className={$(isFocused ? "i-ph:star-fill text-warning" : "i-ph:star-duotone")} aria-hidden="true" />
        {isFocused ? "已关注" : "关注"}
      </span>
    </Command.Item>
  )
}

function articleValue(item: { sourceId: SourceID, id: string | number }) {
  return `article:${item.sourceId}:${item.id}`
}

function NewsItemRow({ item, metadata }: { item: any, metadata: any }) {
  const relativeTime = useRelativeTime(item.pubDate)
  return (
    <Command.Item
      value={articleValue(item)}
      className="news-result cursor-pointer rounded-control hover:bg-hover aria-selected:bg-hover"
      onSelect={() => {
        const rawUrl = window.matchMedia(narrowViewportQuery).matches ? item.mobileUrl || item.url : item.url
        const safeUrl = sanitizeHttpUrl(rawUrl)
        if (safeUrl) window.open(safeUrl, "_blank", "noopener,noreferrer")
      }}
    >
      <span className="result-title">{item.title}</span>
      <span className="result-meta">
        <span className="w-icon h-icon rounded-control bg-cover shrink-0" style={getIconStyle(item.sourceId, metadata)} />
        <span className="min-w-0 truncate">{item.sourceName}</span>
        {item.pubDate && <span className="ml-auto shrink-0">{relativeTime}</span>}
      </span>
    </Command.Item>
  )
}
