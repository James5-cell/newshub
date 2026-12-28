import type { PropsWithChildren } from "react"
import type { FixedColumnID, NewsItem, SourceID, SourceResponse } from "@shared/types"
import { useQuery } from "@tanstack/react-query"
import { forwardRef, useImperativeHandle, useLayoutEffect, useState } from "react"
import { sources } from "@shared/sources"
import { AUTO_REFRESH_INTERVAL } from "@shared/refresh-policy"
import { sanitizeHttpUrl } from "@shared/url"
import { OverlayScrollbar } from "../common/overlay-scrollbar"
import { narrowViewportAtom } from "~/atoms"
import { useInView } from "~/hooks/useClientUtils"
import { useRefreshToastAction } from "~/hooks/useRefetch"
import { customSourceMapAtom } from "~/hooks/useCustomSources"
import { useSourceCategories } from "~/hooks/useSourceCategories"
import { toTimestampMs } from "~/utils/refresh"
import { getSourceIconUrl } from "~/utils/source-icon"

export interface ItemsProps extends React.HTMLAttributes<HTMLDivElement> {
  id: SourceID
  order?: { first: boolean, last: boolean, move: (direction: number) => void }
  readerColumn?: FixedColumnID
  readerState?: "active" | "preload" | "idle"
  waitForBatch?: boolean
  managedByBatch?: boolean
  deferRender?: boolean
  isDragging?: boolean
  setHandleRef?: (ref: HTMLElement | null) => void
}

type NewsCardProps = Pick<ItemsProps, "id" | "setHandleRef" | "order" | "readerColumn" | "readerState" | "waitForBatch" | "managedByBatch">

export const CardWrapper = forwardRef<HTMLElement, ItemsProps>(({ id, order, isDragging, readerState, waitForBatch, managedByBatch, deferRender, readerColumn, setHandleRef, style, ...props }, dndRef) => {
  const ref = useRef<HTMLDivElement>(null)

  const inView = useInView(ref, {
    once: true,
  })

  useImperativeHandle(dndRef, () => ref.current! as HTMLDivElement)

  return (
    <div
      ref={ref}
      className={$(
        "source-card flex flex-col h-feed-card rounded-card cursor-default",
        "transition-colors duration-200",
        deferRender && "deferred-source-card",
        isDragging && "op-50",
        "bg-surface border border-line",
        "hover:border-line-strong",
      )}
      style={{
        transformOrigin: "50% 50%",
        ...style,
      }}
      {...props}
    >
      {(readerState ? readerState !== "idle" : inView) && (
        <div className="contents" inert={readerState === "preload"}>
          <NewsCard waitForBatch={waitForBatch} managedByBatch={managedByBatch} readerState={readerState} readerColumn={readerColumn} id={id} order={order} setHandleRef={setHandleRef} />
        </div>
      )}
    </div>
  )
})

function NewsCard({ id, setHandleRef, order, readerColumn, readerState, waitForBatch, managedByBatch }: NewsCardProps) {
  const [ordering, setOrdering] = useState(false)
  const orderButtonRef = useRef<HTMLButtonElement | null>(null)
  const { runRefresh, isRefreshing, limitReached, refreshTooltip } = useRefreshToastAction(
    "获取共享最新内容，无需登录；未到更新间隔时使用缓存",
  )
  const handleSingleRefresh = () => runRefresh(id)

  const { data: catData } = useSourceCategories()
  const meta = catData?.metadata?.[id]

  const customMap = useAtomValue(customSourceMapAtom)
  const staticSource = sources[id]
  const customSource = customMap[id as string]

  const name = meta?.name || staticSource?.name || customSource?.name || (id as string)
  const title = meta?.title || staticSource?.title || customSource?.title
  const desc = staticSource?.desc
  const home = sanitizeHttpUrl(meta?.home || staticSource?.home || customSource?.home)
  const sourceType = meta?.type || staticSource?.type || customSource?.type

  const iconUrl = getSourceIconUrl(
    id,
    meta,
    customSource ?? (staticSource ? { isStatic: true } : undefined),
  )

  const { data, isFetching, isError, refetch } = useQuery({
    queryKey: ["source", id],
    enabled: !waitForBatch,
    queryFn: async ({ queryKey }) => {
      const id = queryKey[1] as SourceID
      const cached = cacheSources.get(id)
      if (cached && cached.nextRefreshAt && Date.now() < cached.nextRefreshAt) return cached
      const response = await myFetch<SourceResponse>(`/s?id=${encodeURIComponent(id)}`, { timeout: 60000 })

      let normalizedResponse = response
      try {
        const sType = meta?.type || sources[id]?.type || customMap[id as string]?.type
        const prevItems = cacheSources.get(id)?.items
        if (response.items && sType === "hottest" && prevItems) {
          normalizedResponse = {
            ...response,
            items: response.items.map((item, i) => {
              const o = prevItems.findIndex(k => k.id === item.id)
              return {
                ...item,
                extra: {
                  ...item?.extra,
                  diff: o === -1 ? undefined : o - i,
                },
              }
            }),
          }
        }
      } catch (e) {
        console.error(e)
      }

      const latest = cacheSources.get(id)
      if (latest && toTimestampMs(latest.updatedTime) > toTimestampMs(normalizedResponse.updatedTime)) return latest
      cacheSources.set(id, normalizedResponse)
      return normalizedResponse
    },
    initialData: () => cacheSources.get(id),
    initialDataUpdatedAt: () => toTimestampMs(cacheSources.get(id)?.updatedTime) || undefined,
    staleTime: ({ state }) => state.data?.nextRefreshAt
      ? Math.max(0, state.data.nextRefreshAt - state.dataUpdatedAt)
      : AUTO_REFRESH_INTERVAL,
    refetchOnMount: () => {
      const cached = cacheSources.get(id)
      if (!cached) return true
      const expired = !cached.nextRefreshAt || Date.now() >= cached.nextRefreshAt
      if (!cached.items.length && expired) return true
      if (!managedByBatch && expired) return true
      return false
    },
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    retry: false,
  })
  const uncachedFailure = data?.status === "stale" && !data.items.length && !toTimestampMs(data.updatedTime)

  // An adjacent card may finish its first request before the reader ever sees it.
  const wasPreloaded = useRef(false)
  useEffect(() => {
    if (readerState === "preload") {
      wasPreloaded.current = true
    } else if (readerState === "active" && wasPreloaded.current && !waitForBatch && !isFetching) {
      wasPreloaded.current = false
      if (isError && !data?.items.length) void refetch()
    }
  }, [readerState, waitForBatch, isFetching, isError, data, refetch])

  const { isFocused, toggleFocus } = useFocusWith(id)

  return (
    <>
      {/* Card header */}
      <div className="source-card-header flex justify-between items-center gap-space-050 px-space-150 py-space-100 border-b border-line">
        <div className="flex gap-space-100 items-center min-w-0">
          {home
            ? (
                <a
                  className="w-source h-source rounded-full flex-shrink-0 border border-line overflow-hidden bg-surface block"
                  target="_blank"
                  href={home}
                  title={desc}
                  aria-label={`访问${name}网站`}
                  rel="noopener noreferrer"
                >
                  {iconUrl && (
                    <img
                      src={iconUrl}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover"
                      onError={e => e.currentTarget.style.display = "none"}
                    />
                  )}
                </a>
              )
            : (
                <div
                  className="w-source h-source rounded-full flex-shrink-0 border border-line overflow-hidden bg-surface"
                  title={desc}
                  aria-hidden="true"
                >
                  {iconUrl && (
                    <img
                      src={iconUrl}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover"
                      onError={e => e.currentTarget.style.display = "none"}
                    />
                  )}
                </div>
              )}
          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-space-075 min-w-0">
              <h2 className="text-body font-semibold text-strong truncate shrink-0 max-w-full" title={desc}>
                {name}
              </h2>
              {title && title.trim().toLowerCase() !== name.trim().toLowerCase() && (
                <span className="source-card-subtitle text-caption text-muted truncate">{title}</span>
              )}
            </div>
            <span className="text-caption text-muted flex items-center gap-space-050">
              <UpdatedTime isError={isError || uncachedFailure} isFetching={isFetching} isStale={data?.status === "stale"} updatedTime={data?.updatedTime} />
            </span>
          </div>
        </div>
        <div className="flex gap-space-050 items-center text-body flex-shrink-0">
          <button
            type="button"
            title={refreshTooltip}
            disabled={isRefreshing || isFetching || limitReached}
            aria-label={`刷新${name}`}
            aria-busy={isRefreshing || isFetching}
            className={$(
              "min-w-control min-h-control flex items-center justify-center rounded-small transition-colors duration-200",
              (isFetching || isRefreshing) ? "op-50" : "op-50 hover:op-90",
              limitReached && "op-35 cursor-not-allowed hover:op-35",
            )}
            onClick={handleSingleRefresh}
          >
            <span
              aria-hidden="true"
              className={$((isFetching || isRefreshing) ? "animate-spin i-ph:circle-dashed-duotone" : "i-ph:arrow-counter-clockwise-duotone")}
            />
          </button>
          <button
            type="button"
            aria-label={isFocused ? `取消关注${name}` : `关注${name}`}
            aria-pressed={isFocused}
            title={isFocused ? "取消关注" : "关注"}
            className="w-control h-control flex items-center justify-center rounded-small hover:bg-hover transition-colors"
            onClick={toggleFocus}
          >
            <span aria-hidden="true" className={$(isFocused ? "i-ph:star-fill text-warning" : "i-ph:star-duotone text-muted")} />
          </button>
          {setHandleRef && order && (
            <div className="relative" onBlur={event => {
              if (!event.currentTarget.contains(event.relatedTarget)) setOrdering(false)
            }} onKeyDown={event => {
              if (event.key === "Escape" && ordering) {
                setOrdering(false)
                orderButtonRef.current?.focus()
              }
            }}>
              <button
                id={`order-${id}`}
                ref={node => {
                  orderButtonRef.current = node
                  setHandleRef(node)
                }}
                type="button"
                aria-label={`调整${name}顺序`}
                aria-expanded={ordering}
                title="调整顺序，也可拖动"
                onClick={() => setOrdering(open => !open)}
                className="grid w-control h-control place-items-center rounded-small text-muted hover:bg-hover cursor-grab"
              >
                <span className="i-ph:dots-six-vertical-duotone" aria-hidden="true" />
              </button>
              {ordering && (
                <div className="absolute right-space-0 z-in-card min-w-admin-field rounded-control bg-overlay border border-line-strong p-space-050">
                  {([-1, 1] as const).map(step => (
                    <button key={step} type="button" disabled={step === -1 ? order.first : order.last}
                      className="block w-full min-h-control rounded-small px-space-150 text-left hover:bg-hover disabled:opacity-35"
                      onClick={() => { setOrdering(false); order.move(step) }}
                    >
                      {step === -1 ? "往前移" : "往后移"}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Scrollable news feed */}
      <NewsFeed column={readerColumn} id={id} ready={!!data?.items.length}>
        <div>
          {!!data?.items?.length && (
            sourceType === "hottest"
              ? <NewsListHot items={data.items} />
              : <NewsListTimeLine items={data.items} />
          )}
          {!waitForBatch && !isFetching && !data?.items?.length && (
            <p className="px-space-200 py-space-400 text-body text-muted" role="status">
              {(isError || uncachedFailure) ? "暂时无法加载内容，可点击上方刷新按钮重试。" : "暂无内容，请稍后再来。"}
            </p>
          )}
        </div>
      </NewsFeed>
    </>
  )
}

const feedOffsets = new Map<string, number>()

function NewsFeed({ column, id, ready, children }: PropsWithChildren<{ column?: FixedColumnID, id: SourceID, ready: boolean }>) {
  const feed = useRef<HTMLDivElement>(null)
  const key = column && `${column}:${id}`
  useLayoutEffect(() => {
    if (key && ready && feed.current) feed.current.scrollTop = feedOffsets.get(key) ?? 0
  }, [key, ready])

  if (!key) return <OverlayScrollbar className="reader-feed min-h-0 flex-1 overflow-y-auto" options={{ overflow: { x: "hidden" } }} defer>{children}</OverlayScrollbar>
  return (
    <div ref={feed} className="reader-feed min-h-0 flex-1 overflow-y-auto" onScroll={e => {
      if (ready) feedOffsets.set(key, e.currentTarget.scrollTop)
    }}>{children}</div>
  )
}

function UpdatedTime({ updatedTime, isError, isFetching, isStale }: { updatedTime?: number | string, isError: boolean, isFetching: boolean, isStale: boolean }) {
  const relativeTime = useRelativeTime(updatedTime ?? "")
  if (relativeTime) return <span title={isStale || isError ? "暂未获取到新内容，显示上次成功更新的数据" : "上次成功抓取时间"}>{`${relativeTime}检查${isStale || isError ? " · 暂用旧数据" : ""}`}</span>
  if (isError || (isStale && !isFetching)) return <span className="text-danger">获取失败</span>
  return "加载中..."
}

function DiffNumber({ diff }: { diff: number }) {
  const [shown, setShown] = useState(true)
  useEffect(() => {
    setShown(true)
    const timer = setTimeout(() => {
      setShown(false)
    }, 5000)
    return () => clearTimeout(timer)
  }, [diff])

  if (!shown) return null
  return (
    <span
      className={$(
        "absolute left-space-0 -top-space-100 text-caption opacity-60 transition-opacity duration-300",
        diff < 0 ? "text-success" : "text-accent",
      )}
    >
      {diff > 0 ? `+${diff}` : diff}
    </span>
  )
}

function ExtraInfo({ item }: { item: NewsItem }) {
  if (item?.extra?.info) {
    return <>{item.extra.info}</>
  }
  if (item?.extra?.icon) {
    const { url, scale } = typeof item.extra.icon === "string" ? { url: item.extra.icon, scale: undefined } : item.extra.icon
    const safeIconUrl = sanitizeHttpUrl(url)
    if (!safeIconUrl) return null
    return (
      <img
        src={safeIconUrl}
        alt=""
        style={{
          transform: `scale(${scale ?? 1})`,
        }}
        className="h-icon inline leading-brand"
        referrerPolicy="no-referrer"
        onError={e => e.currentTarget.style.display = "none"}
      />
    )
  }
}

function NewsUpdatedTime({ date }: { date: string | number }) {
  const relativeTime = useRelativeTime(date)
  const published = new Date(date)
  const fullTime = Number.isNaN(published.getTime()) ? undefined : published.toISOString()
  return <span title={fullTime ? `发布时间：${fullTime}` : "发布时间未知"}>{relativeTime}</span>
}

function NewsListHot({ items }: { items: NewsItem[] }) {
  const isNarrow = useAtomValue(narrowViewportAtom)
  return (
    <ol className="flex flex-col">
      {items?.map((item, i) => (
        <li key={item.id}>
        <a
          href={sanitizeHttpUrl(isNarrow ? item.mobileUrl || item.url : item.url) || undefined}
          target="_blank"
          rel="noopener noreferrer"
          title={item.extra?.hover}
          className={$(
            "flex gap-space-100 items-stretch relative cursor-pointer [&_*]:cursor-pointer",
            "transition-colors duration-150",
            "hover:bg-hover",
            "border-b border-line",
            "visited:(text-subtle)",
          )}
        >
          <span className="bg-surface min-w-icon-md h-icon-md flex justify-center items-center rounded-small text-caption text-muted font-mono self-start mt-space-025">
            {i + 1}
          </span>
          {!!item.extra?.diff && <DiffNumber diff={item.extra.diff} />}
          <span className="flex-1 min-w-0">
            <span className="news-headline">
              {item.title}
            </span>
            <span className="text-caption text-muted ml-space-075 align-middle whitespace-nowrap">
              <ExtraInfo item={item} />
            </span>
          </span>
        </a>
        </li>
      ))}
    </ol>
  )
}

function NewsListTimeLine({ items }: { items: NewsItem[] }) {
  const isNarrow = useAtomValue(narrowViewportAtom)
  return (
    <ol className="flex flex-col">
      {items?.map(item => (
        <li
          key={item.id}
          className="border-b border-line last:border-b-0"
        >
          <a
            className="block cursor-pointer hover:bg-hover visited:text-subtle"
            href={sanitizeHttpUrl(isNarrow ? item.mobileUrl || item.url : item.url) || undefined}
            title={item.extra?.hover}
            target="_blank"
            rel="noopener noreferrer"
          >
            <span className="news-meta flex items-center gap-space-075 mb-space-025 text-caption text-muted">
              <span className="w-marker h-marker rounded-full bg-accent shrink-0" />
              {(item.pubDate || item.extra?.date) && <NewsUpdatedTime date={(item.pubDate || item.extra?.date)!} />}
              <ExtraInfo item={item} />
            </span>
            <span className="news-headline">{item.title}</span>
          </a>
        </li>
      ))}
    </ol>
  )
}
