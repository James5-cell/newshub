import type { HTMLProps, PropsWithChildren } from "react"
import { useEffect, useRef } from "react"
import { useLocation, useRouter } from "@tanstack/react-router"
import { goToTopAtom } from "~/atoms"

interface OverlayScrollbarProps extends HTMLProps<HTMLDivElement> {
  disabled?: boolean
  options?: unknown
  events?: unknown
  defer?: boolean
}

export function OverlayScrollbar({
  disabled: _disabled,
  children,
  options: _options,
  events: _events,
  defer: _defer,
  className,
  ...props
}: PropsWithChildren<OverlayScrollbarProps>) {
  return (
    <div {...props} className={$("overflow-y-auto overflow-x-hidden", className)}>
      <div>{children}</div>
    </div>
  )
}

export function GlobalOverlayScrollbar({ children, className, ...props }: PropsWithChildren<HTMLProps<HTMLDivElement>>) {
  const ref = useRef<HTMLDivElement>(null)
  const lastTrigger = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const setGoToTop = useSetAtom(goToTopAtom)

  const router = useRouter()
  const location = useLocation()
  const scrollCache = useRef<Map<string, number>>(new Map())
  const previousSearchOpen = useRef(!!location.state.newsSearchOpen)
  const prevPathnameRef = useRef<string>(location.pathname)

  const getHistoryKey = useCallback(() => {
    const historyLoc = (router.history as any)?.location
    return historyLoc?.state?.key || location.href
  }, [router, location.href])

  const onScroll = useCallback((e: Event) => {
    const el = e.currentTarget as HTMLElement
    if (el) {
      const key = getHistoryKey()
      scrollCache.current.set(key, el.scrollTop)
    }

    const now = Date.now()
    if (now - lastTrigger.current > 50) {
      lastTrigger.current = now
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => {
        setGoToTop({
          ok: el.scrollTop > 100,
          el,
          fn: () => el.scrollTo({ top: 0, behavior: "smooth" }),
        })
      }, 500)
    }
  }, [setGoToTop, getHistoryKey])

  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.addEventListener("scroll", onScroll, { passive: true })
    return () => {
      el.removeEventListener("scroll", onScroll)
      if (timer.current) clearTimeout(timer.current)
    }
  }, [onScroll])

  const historyStateKey = (location.state as any)?.key
  useEffect(() => {
    const el = ref.current
    if (!el) return

    const searchOpen = !!location.state.newsSearchOpen
    const modalChanged = previousSearchOpen.current !== searchOpen
    previousSearchOpen.current = searchOpen
    if (modalChanged && prevPathnameRef.current === location.pathname) return

    const currentKey = getHistoryKey()
    const historyAction = (router.history as any)?.action
    const currentPathname = location.pathname

    if (historyAction === "POP") {
      el.scrollTop = scrollCache.current.get(currentKey) ?? 0
    } else if (prevPathnameRef.current === currentPathname) {
      el.scrollTo({ top: 0, behavior: "smooth" })
    } else {
      el.scrollTop = 0
    }

    prevPathnameRef.current = currentPathname
  }, [location.href, location.pathname, location.state.newsSearchOpen, historyStateKey, router, getHistoryKey])

  return (
    <div ref={ref} {...props} className={$("overflow-auto", className)}>
      <div>{children}</div>
    </div>
  )
}
