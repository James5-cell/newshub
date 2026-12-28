import { type PropsWithChildren, useLayoutEffect } from "react"
import type { FixedColumnID, SourceID } from "@shared/types"
import type { BaseEventPayload, ElementDragType } from "@atlaskit/pragmatic-drag-and-drop/dist/types/internal-types"
import { extractClosestEdge } from "@atlaskit/pragmatic-drag-and-drop-hitbox/closest-edge"
import { reorderWithEdge } from "@atlaskit/pragmatic-drag-and-drop-hitbox/util/reorder-with-edge"
import { createPortal } from "react-dom"
import { useAutoAnimate } from "@formkit/auto-animate/react"
import { sources } from "@shared/sources"
import { Link } from "@tanstack/react-router"
import { DndContext } from "../common/dnd"
import { useSortable } from "../common/dnd/useSortable"
import { NavBar } from "../navbar"
import type { ItemsProps } from "./card"
import { CardWrapper } from "./card"
import { useMedia, useThrottleFn } from "~/hooks/useClientUtils"
import { compactReaderQuery } from "~/styles/breakpoints"
import { columnSourcesAtom, currentColumnIDAtom, currentSourcesAtom } from "~/atoms"
import { primitiveMetadataAtom } from "~/atoms/primitiveMetadataAtom"
import { customSourceMapAtom } from "~/hooks/useCustomSources"
import { useSourceOverrides } from "~/hooks/useSourceOverrides"
import { useSourceCategories } from "~/hooks/useSourceCategories"
import { getSourceIconUrl } from "~/utils/source-icon"

const AnimationDuration = 200
const lastSource = new Map<FixedColumnID, SourceID>()

export function Dnd() {
  const [items] = useAtom(currentSourcesAtom)
  const setMetadata = useSetAtom(primitiveMetadataAtom)
  const manualOrderByColumn = useAtomValue(primitiveMetadataAtom).manualOrderByColumn
  const currentColumnID = useAtomValue(currentColumnIDAtom)

  const { data: catData, isError: isCatError, refetch: refetchCategories } = useSourceCategories()
  const customSourceIds = useCustomSourceIds(currentColumnID, isCatError)
  const { hiddenSourceIds } = useSourceOverrides(isCatError)
  const customMap = useCustomSourceMap(isCatError)

  const allItems = useMemo(() => {
    const manual = !!manualOrderByColumn?.[currentColumnID]

    if (catData) {
      if (currentColumnID === "focus") {
        return items as SourceID[]
      }
      const catList = catData.categories[currentColumnID as keyof typeof catData.categories] as SourceID[] | undefined
      if (!catList) return []
      if (!manual) {
        return catList as SourceID[]
      }
      const catSet = new Set(catList.map(String))
      const userOrdered = items.filter(id => catSet.has(String(id)))
      const userSet = new Set(userOrdered.map(String))
      const newItems = catList.filter(id => !userSet.has(String(id)))
      return [...userOrdered, ...newItems] as SourceID[]
    }

    if (currentColumnID === "focus") return items as SourceID[]

    // Fallback when backend is unavailable or error
    if (isCatError) {
      if (currentColumnID === "more" || currentColumnID === "news") {
        const allStatic = Object.entries(sources).filter(([, s]) => !s.redirect).map(([id]) => id)
        const dynIds = customSourceIds
        const hiddenSet = new Set(hiddenSourceIds)
        return [...allStatic, ...dynIds].filter(id => !hiddenSet.has(id)) as SourceID[]
      }
      const staticSet = new Set(items as string[])
      const dynamicIds = customSourceIds.filter(id => !staticSet.has(id))
      const hiddenSet = new Set(hiddenSourceIds)
      return [...items, ...dynamicIds].filter(id => !hiddenSet.has(id)) as SourceID[]
    }

    return []
  }, [catData, isCatError, currentColumnID, items, customSourceIds, hiddenSourceIds, manualOrderByColumn])

  const [parent] = useAutoAnimate({ duration: AnimationDuration })
  const { batchReady, waitingForBatch } = useEntireQuery(allItems, currentColumnID)
  const setColumnSources = useSetAtom(columnSourcesAtom)
  useEffect(() => {
    setColumnSources(allItems)
    return () => setColumnSources([])
  }, [allItems, setColumnSources])
  const compact = useMedia(compactReaderQuery)
  const rail = useRef<HTMLOListElement>(null)
  const setRail = useCallback((node: HTMLOListElement | null) => {
    rail.current = node
    parent(compact ? null : node)
  }, [compact, parent])
  const railWidth = useRef(0)
  const [position, setPosition] = useState(0)
  const [announcement, announce] = useState("")
  const index = Math.max(0, Math.min(position, allItems.length - 1))
  const activeId = allItems[index]
  const nameOf = (id: SourceID) => catData?.metadata?.[id]?.name || sources[id]?.name || customMap[id]?.name || id

  const saveOrder = useCallback((order: SourceID[]) => {
    setMetadata(prev => ({
      ...prev,
      updatedTime: Date.now(),
      action: "manual",
      manualOrderByColumn: currentColumnID === "focus"
        ? prev.manualOrderByColumn
        : { ...prev.manualOrderByColumn, [currentColumnID]: true },
      data: { ...prev.data, [currentColumnID]: order },
    }))
  }, [currentColumnID, setMetadata])

  const goTo = useCallback((nextIndex: number) => {
    const list = rail.current
    const card = list?.children[nextIndex] as HTMLElement | undefined
    if (list && card) list.scrollLeft = card.offsetLeft - (list.children[0] as HTMLElement).offsetLeft
  }, [])

  useLayoutEffect(() => {
    if (!compact || !allItems.length) return
    const list = rail.current
    if (!list) return
    const align = () => {
      railWidth.current = list.clientWidth
      const saved = lastSource.get(currentColumnID)
      const next = saved ? Math.max(0, allItems.indexOf(saved)) : 0
      goTo(next)
      setPosition(next)
    }
    align()
    const observer = new ResizeObserver(() => {
      if (railWidth.current !== list.clientWidth) align()
    })
    observer.observe(list)
    return () => observer.disconnect()
  }, [compact, allItems, currentColumnID, goTo])

  const move = (from: number, direction: number) => {
    const to = from + direction
    if (to < 0 || to >= allItems.length) return
    const order = [...allItems]
    const [moved] = order.splice(from, 1)
    order.splice(to, 0, moved)
    if (compact) lastSource.set(currentColumnID, moved)
    saveOrder(order)
    announce(`${nameOf(moved)}已移至第 ${to + 1} 位，共 ${order.length} 个来源`)
    requestAnimationFrame(() => {
      if (compact) goTo(to)
      document.getElementById(`order-${moved}`)?.focus({ preventScroll: true })
    })
  }

  if (!allItems.length) {
    return (
      <>
        <ColumnNavigation />
        <div className="py-space-800 px-space-200 text-center text-body text-muted" role="status">
          {currentColumnID === "focus" ? (
            <>
              <p className="text-reading text-default mb-space-100">还没有关注的来源</p>
              <p>在新闻来源卡片上点击星标，即可在这里查看。</p>
              <Link to="/c/$column" params={{ column: "hottest" }} className="inline-block mt-space-200 text-accent hover:text-accent-hover underline">浏览热门来源</Link>
            </>
          ) : isCatError ? (
            <div className="space-y-space-150">
              <p>来源清单加载失败，请检查网络后重试。</p>
              <button type="button" onClick={() => void refetchCategories()} className="min-h-control px-space-200 rounded-control border border-line-strong text-accent hover:text-accent-hover hover:bg-hover">
                重新加载
              </button>
            </div>
          ) : catData ? "这个分类暂时没有内容。" : "正在加载来源…"}
        </div>
      </>
    )
  }

  return (
    <DndWrapper items={allItems} onReorder={saveOrder} isSingleColumn={compact}>
      <div className="reader-controls">
        <ColumnNavigation />
        {compact && allItems.length > 1 && (
          <nav aria-label="切换新闻来源" className="source-switcher flex items-center justify-between gap-space-100 mb-space-100">
            <div className="min-w-0 flex items-baseline gap-space-100 text-body" aria-live="polite" aria-atomic="true">
              <span className="truncate font-medium text-default">{nameOf(activeId)}</span>
              <span className="shrink-0 text-caption text-muted tabular-nums">{index + 1} / {allItems.length}</span>
            </div>
            <div className="flex gap-space-050">
              {([-1, 1] as const).map((step) => {
                const target = index + step
                const unavailable = target < 0 || target >= allItems.length
                return (
                  <button key={step} type="button" aria-label={step === -1 ? "上一个来源" : "下一个来源"}
                    aria-disabled={unavailable}
                    tabIndex={unavailable ? -1 : undefined}
                    onClick={() => {
                      if (!unavailable) goTo(target)
                    }}
                    className="grid h-control w-control place-items-center rounded-control border border-line-strong text-default hover:bg-hover aria-disabled:opacity-35 aria-disabled:cursor-not-allowed"
                  >
                    <span className={step === -1 ? "i-ph:caret-left-bold" : "i-ph:caret-right-bold"} aria-hidden="true" />
                  </button>
                )
              })}
            </div>
          </nav>
        )}
      </div>
      <ol
        ref={setRail}
        className={compact ? "news-source-rail relative flex overflow-x-auto snap-x snap-mandatory" : "news-grid"}
        onScroll={compact ? event => {
          const list = event.currentTarget
          if (list.children.length < 2 || list.clientWidth !== railWidth.current) return
          const stride = (list.children[1] as HTMLElement).offsetLeft - (list.children[0] as HTMLElement).offsetLeft
          if (stride > 0) {
            const next = Math.max(0, Math.min(allItems.length - 1, Math.round(list.scrollLeft / stride)))
            lastSource.set(currentColumnID, allItems[next])
            setPosition(next)
          }
        } : undefined}
      >
        {allItems.map((id, i) => {
          let readerState: ItemsProps["readerState"]
          if (compact) {
            readerState = "idle"
            if (i === index) readerState = "active"
            else if (batchReady && Math.abs(i - index) === 1) readerState = "preload"
          }
          return (
            <li key={id} className={compact ? "w-full shrink-0 snap-center" : "min-w-0"}>
              <SortableCardWrapper
                id={id}
                readerColumn={compact ? currentColumnID : undefined}
                readerState={readerState}
                waitForBatch={waitingForBatch}
                managedByBatch
                deferRender={!compact && i >= 6}
                order={{ first: i === 0, last: i === allItems.length - 1, move: step => move(i, step) }}
              />
            </li>
          )
        })}
      </ol>
      <p className="sr-only" role="status">{announcement}</p>
    </DndWrapper>
  )
}

function ColumnNavigation() {
  return (
    <div className="column-navigation flex justify-center s:hidden mb-space-100">
      <NavBar />
    </div>
  )
}

function DndWrapper({ items, onReorder, isSingleColumn, children }: PropsWithChildren<{
  items: SourceID[]
  onReorder: (order: SourceID[]) => void
  isSingleColumn: boolean
}>) {
  const onDropTargetChange = useCallback(({ location, source }: BaseEventPayload<ElementDragType>) => {
    const target = location.current.dropTargets[0]
    if (!target?.data || !source?.data) return
    const closestEdgeOfTarget = extractClosestEdge(target.data)
    const fromIndex = items.indexOf(source.data.id as SourceID)
    const toIndex = items.indexOf(target.data.id as SourceID)
    if (fromIndex === toIndex || fromIndex === -1 || toIndex === -1) return
    const update = reorderWithEdge({
      list: items,
      startIndex: fromIndex,
      indexOfTarget: toIndex,
      closestEdgeOfTarget,
      axis: isSingleColumn || closestEdgeOfTarget === "left" || closestEdgeOfTarget === "right" ? "horizontal" : "vertical",
    })
    if (update.every((id, idx) => id === items[idx])) return
    onReorder(update)
  }, [items, onReorder, isSingleColumn])
  // 避免动画干扰
  const { run } = useThrottleFn(onDropTargetChange, {
    leading: true,
    trailing: true,
    wait: AnimationDuration,
  })
  const { el } = useAtomValue(goToTopAtom)
  return (
    <DndContext onDropTargetChange={run} autoscroll={el ? { element: el } : undefined}>
      {children}
    </DndContext>
  )
}

function CardOverlay({ id }: { id: SourceID }) {
  const { data: catData } = useSourceCategories()
  const customMap = useAtomValue(customSourceMapAtom)
  const meta = catData?.metadata?.[id]
  const staticSource = sources[id]
  const customSource = customMap[id as string]
  const name = meta?.name || staticSource?.name || customSource?.name || id
  const iconUrl = getSourceIconUrl(
    id,
    meta,
    customSource ?? (staticSource ? { isStatic: true } : undefined),
  )

  return (
    <div className={$(
      "flex flex-col p-space-200 backdrop-blur-5",
      "bg-surface border border-line",
      !isiOS() && "rounded-card",
    )}
    >
      <div className="flex justify-between mx-space-100 items-center">
        <div className="flex gap-space-100 items-center">
          <div
            className="w-source h-source rounded-full bg-cover bg-center border border-line"
            style={{
              backgroundImage: iconUrl ? `url(${iconUrl})` : undefined,
            }}
          />
          <span className="flex flex-col">
            <span className="text-reading font-medium op-80">{name}</span>
            <span className="text-caption op-30">拖拽中</span>
          </span>
        </div>
        <div className="flex gap-space-100 text-body op-40">
          <button
            type="button"
            aria-label="拖拽排序"
            className="i-ph:dots-six-vertical cursor-grabbing"
          />
        </div>
      </div>
    </div>
  )
}

function SortableCardWrapper({ id, order, readerColumn, readerState, waitForBatch, managedByBatch, deferRender }: ItemsProps) {
  const allowedEdges = useMemo<("top" | "bottom" | "left" | "right")[]>(
    () => readerColumn ? ["left", "right"] : ["top", "bottom", "left", "right"],
    [readerColumn],
  )
  const {
    isDragging,
    setNodeRef,
    setHandleRef,
    OverlayContainer,
  } = useSortable({ id, allowedEdges })

  useEffect(() => {
    if (OverlayContainer) {
      OverlayContainer.classList.add("bg-raised")
      if (!isiOS()) OverlayContainer.classList.add("rounded-card")
    }
  }, [OverlayContainer])

  return (
    <>
      <CardWrapper
        ref={setNodeRef}
        id={id}
        order={order}
        readerColumn={readerColumn}
        readerState={readerState}
        waitForBatch={waitForBatch}
        managedByBatch={managedByBatch}
        deferRender={deferRender}
        isDragging={isDragging}
        setHandleRef={setHandleRef}
      />
      {OverlayContainer && createPortal(<CardOverlay id={id} />, OverlayContainer)}
    </>
  )
}
