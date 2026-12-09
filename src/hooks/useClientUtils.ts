import { type RefObject, useCallback, useEffect, useRef, useState } from "react"

export function useTitle(title: string) {
  useEffect(() => {
    document.title = title
  }, [title])
}

export function usePageMeta({
  title,
  description,
  canonicalPath,
  noindex,
}: {
  title: string
  description?: string
  canonicalPath?: string
  noindex?: boolean
}) {
  useEffect(() => {
    document.title = title

    if (description) {
      let metaDesc = document.querySelector('meta[name="description"]')
      if (!metaDesc) {
        metaDesc = document.createElement("meta")
        metaDesc.setAttribute("name", "description")
        document.head.appendChild(metaDesc)
      }
      metaDesc.setAttribute("content", description)
    }

    if (canonicalPath !== undefined) {
      const origin = "https://news.postsoma-2050.com"
      const href = `${origin}${canonicalPath === "/" ? "/" : canonicalPath}`
      let canonical = document.querySelector('link[rel="canonical"]')
      if (!canonical) {
        canonical = document.createElement("link")
        canonical.setAttribute("rel", "canonical")
        document.head.appendChild(canonical)
      }
      canonical.setAttribute("href", href)

      const ogUrl = document.querySelector('meta[property="og:url"]')
      if (ogUrl) ogUrl.setAttribute("content", href)
    }

    let robots = document.querySelector('meta[name="robots"]')
    if (noindex) {
      if (!robots) {
        robots = document.createElement("meta")
        robots.setAttribute("name", "robots")
        document.head.appendChild(robots)
      }
      robots.setAttribute("content", "noindex, nofollow")
    } else if (robots) {
      robots.setAttribute("content", "index, follow")
    }
  }, [title, description, canonicalPath, noindex])
}

export function useMedia(query: string, defaultState = false): boolean {
  const [matches, setMatches] = useState(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return defaultState
    return window.matchMedia(query).matches
  })

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return
    const mql = window.matchMedia(query)
    setMatches(mql.matches)
    const onChange = (event: MediaQueryListEvent) => setMatches(event.matches)
    mql.addEventListener("change", onChange)
    return () => mql.removeEventListener("change", onChange)
  }, [query])

  return matches
}

export function useInView(ref: RefObject<Element | null>, options?: { once?: boolean }): boolean {
  const once = options?.once ?? false
  const [inView, setInView] = useState(() => typeof IntersectionObserver === "undefined")

  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === "undefined") {
      setInView(true)
      return
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setInView(true)
        if (once) observer.disconnect()
      } else if (!once) {
        setInView(false)
      }
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [ref, once])

  return inView
}

export function useThrottleFn<T extends (...args: any[]) => any>(
  fn: T,
  options: { wait: number, leading?: boolean, trailing?: boolean },
): { run: (...args: Parameters<T>) => void } {
  const fnRef = useRef(fn)
  fnRef.current = fn
  const lastCalledRef = useRef(0)
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const wait = options.wait
  const leading = options.leading ?? true
  const trailing = options.trailing ?? true

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [])

  const run = useCallback((...args: Parameters<T>) => {
    const now = Date.now()
    if (!leading && lastCalledRef.current === 0) lastCalledRef.current = now
    const remaining = wait - (now - lastCalledRef.current)
    if (remaining <= 0) {
      if (timerRef.current) {
        clearTimeout(timerRef.current)
        timerRef.current = undefined
      }
      lastCalledRef.current = now
      fnRef.current(...args)
    } else if (trailing && !timerRef.current) {
      timerRef.current = setTimeout(() => {
        timerRef.current = undefined
        lastCalledRef.current = leading ? Date.now() : 0
        fnRef.current(...args)
      }, remaining)
    }
  }, [wait, leading, trailing])

  return { run }
}
