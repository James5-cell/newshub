import { type CSSProperties, useEffect, useRef, useState } from "react"
import { safeStorage } from "@shared/storage"
import { mascotConfig } from "~/mascot.config"
import { MascotEngine, type MascotSignal, type MascotSnapshot } from "~/mascot/engine"
import "~/mascot/mascot.css"

const initialSnapshot: MascotSnapshot = {
  mode: "rest",
  behavior: null,
  xPercent: mascotConfig.motion.startHorizontalPercent,
  transitionMs: 700,
  actionMs: 0,
  drives: { ...mascotConfig.drives.defaults },
}

function isEditing(target: Element | null) {
  return Boolean(target?.closest("input, textarea, select, [contenteditable]:not([contenteditable='false'])"))
}

export function NewsNowMascot() {
  const [snapshot, setSnapshot] = useState(initialSnapshot)
  const [theme, setTheme] = useState<"light" | "dark">("dark")
  const signalsRef = useRef<MascotSignal[]>([])
  const buttonRef = useRef<HTMLButtonElement>(null)
  const dockRef = useRef<HTMLElement>(null)
  const rectCacheRef = useRef<{ left: number, top: number, width: number, height: number } | null>(null)
  const [renderPaused, setRenderPaused] = useState(false)

  useEffect(() => {
    const engine = new MascotEngine(safeStorage, Date.now())
    setSnapshot(engine.snapshot())
    engine.consumeChanged()

    const updateCachedRect = () => {
      const box = buttonRef.current?.getBoundingClientRect()
      if (box) {
        rectCacheRef.current = { left: box.left, top: box.top, width: box.width, height: box.height }
      }
    }
    updateCachedRect()

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)")
    const readTheme = () => {
      const next = document.documentElement.classList.contains("dark") ? "dark" : "light"
      setTheme((previous) => {
        if (previous !== next) signalsRef.current.push({ type: "theme" })
        return next
      })
    }
    readTheme()
    const themeObserver = new MutationObserver(readTheme)
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-theme"] })

    let lastScrollPosition = window.scrollY
    const onScroll = (event: Event) => {
      const target = event.target
      const next = target instanceof Element ? target.scrollTop : window.scrollY
      if (Math.abs(next - lastScrollPosition) >= mascotConfig.scheduler.scrollThresholdPx) {
        signalsRef.current.push({ type: "scroll" })
        lastScrollPosition = next
      }
    }

    let lastPointer = { x: 0, y: 0, at: 0 }
    let lastPointerActivityAt = 0
    let lastPointerSampleAt = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    let intersecting = true
    let step: () => void

    const scheduleNext = () => {
      if (timer !== undefined) clearTimeout(timer)
      if (document.hidden || !intersecting) {
        timer = undefined
        return
      }
      const delay = engine.nextWakeDelayMs(Date.now(), motionQuery.matches)
      timer = setTimeout(step, delay)
    }

    step = () => {
      const now = Date.now()
      engine.tick(now, signalsRef.current.splice(0), motionQuery.matches)
      if (engine.consumeChanged()) {
        setSnapshot(engine.snapshot())
      }
      scheduleNext()
    }

    const onPointerMove = (event: PointerEvent) => {
      const now = Date.now()
      if (now - lastPointerSampleAt < mascotConfig.scheduler.tickMs) return
      lastPointerSampleAt = now
      const current = { x: event.clientX, y: event.clientY, at: now }
      if (now - lastPointerActivityAt >= 1_000) {
        signalsRef.current.push({ type: "pointer_activity", near: false })
        lastPointerActivityAt = now
      }
      const elapsed = now - lastPointer.at
      if (lastPointer.at && elapsed > 0) {
        const speed = Math.hypot(current.x - lastPointer.x, current.y - lastPointer.y) / elapsed * 1_000
        const box = rectCacheRef.current
        const distance = box
          ? Math.hypot(current.x - (box.left + box.width / 2), current.y - (box.top + box.height / 2))
          : Number.POSITIVE_INFINITY
        if (speed >= mascotConfig.scheduler.rapidPointerSpeedPxPerSecond && distance < mascotConfig.scheduler.nearbyRadiusPx) {
          signalsRef.current.push({ type: "nearby" })
          step()
        }
      }
      lastPointer = current
    }

    const onVisibility = () => {
      setRenderPaused(document.hidden || !intersecting)
      signalsRef.current.push({ type: "document_hidden", value: document.hidden })
      step()
    }

    const intersectionObserver = new IntersectionObserver(([entry]) => {
      intersecting = entry.isIntersecting
      setRenderPaused(document.hidden || !intersecting)
      if (!document.hidden && intersecting) step()
      else if (timer !== undefined) {
        clearTimeout(timer)
        timer = undefined
      }
    })
    if (dockRef.current) intersectionObserver.observe(dockRef.current)

    const resizeObserver = typeof ResizeObserver !== "undefined"
      ? new ResizeObserver(updateCachedRect)
      : null
    if (resizeObserver && buttonRef.current) resizeObserver.observe(buttonRef.current)

    const onFullscreen = () => signalsRef.current.push({ type: "fullscreen", value: Boolean(document.fullscreenElement) })
    const onFocusIn = (event: FocusEvent) => {
      signalsRef.current.push({ type: "busy", value: isEditing(event.target as Element) })
      step()
    }
    const onFocusOut = (event: FocusEvent) => {
      if (isEditing(event.target as Element) && !isEditing(event.relatedTarget as Element)) {
        signalsRef.current.push({ type: "busy", value: false })
        step()
      }
    }

    document.addEventListener("visibilitychange", onVisibility)
    document.addEventListener("fullscreenchange", onFullscreen)
    document.addEventListener("focusin", onFocusIn)
    document.addEventListener("focusout", onFocusOut)
    document.addEventListener("scroll", onScroll, { capture: true, passive: true })
    window.addEventListener("pointermove", onPointerMove, { passive: true })
    window.addEventListener("resize", updateCachedRect, { passive: true })
    onVisibility()
    onFullscreen()
    signalsRef.current.push({ type: "busy", value: isEditing(document.activeElement) })

    return () => {
      if (timer !== undefined) clearTimeout(timer)
      intersectionObserver.disconnect()
      resizeObserver?.disconnect()
      themeObserver.disconnect()
      document.removeEventListener("visibilitychange", onVisibility)
      document.removeEventListener("fullscreenchange", onFullscreen)
      document.removeEventListener("focusin", onFocusIn)
      document.removeEventListener("focusout", onFocusOut)
      document.removeEventListener("scroll", onScroll, true)
      window.removeEventListener("pointermove", onPointerMove)
      window.removeEventListener("resize", updateCachedRect)
      signalsRef.current = []
    }
  }, [])

  const anchorX = () => {
    const box = buttonRef.current?.getBoundingClientRect()
    if (box) rectCacheRef.current = { left: box.left, top: box.top, width: box.width, height: box.height }
    return box ? (box.left + box.width / 2) / window.innerWidth * 100 : snapshot.xPercent
  }
  const enqueue = (signal: MascotSignal) => signalsRef.current.push(signal)
  const plate = theme === "dark" ? mascotConfig.core.dark : mascotConfig.core.light
  const sprout = theme === "dark" ? mascotConfig.core.sprout.dark : mascotConfig.core.sprout.light
  const paper = theme === "dark" ? mascotConfig.slots.paper.dark : mascotConfig.slots.paper.light
  const signal = theme === "dark" ? mascotConfig.slots.signal.dark : mascotConfig.slots.signal.light
  const style = {
    left: "50%",
    bottom: mascotConfig.motion.companionBottom,
    "--news-x": `${snapshot.xPercent - 50}vw`,
    "--news-transition-ms": `${snapshot.transitionMs}ms`,
    "--news-action-ms": `${snapshot.actionMs}ms`,
  } as CSSProperties

  return (
    <aside ref={dockRef} data-render-paused={renderPaused || snapshot.mode === "guarded" || snapshot.mode === "shy_wait" ? "true" : "false"} aria-label="NewsHub 桌宠" className="news-mascot-dock" data-mode={snapshot.mode}
      data-behavior={snapshot.behavior ?? "idle"} data-theme={theme} style={style}
      onTransitionEnd={(event) => {
        if (event.target === event.currentTarget && event.propertyName === "transform") {
          const box = buttonRef.current?.getBoundingClientRect()
          if (box) rectCacheRef.current = { left: box.left, top: box.top, width: box.width, height: box.height }
          enqueue({ type: "transition_end" })
        }
      }}>
      <button ref={buttonRef} type="button" className="news-mascot-button"
        aria-label="与 NewsHub 桌宠互动"
        onPointerEnter={() => enqueue({ type: "hover", anchorX: anchorX() })}
        onClick={() => enqueue({ type: "tap", at: Date.now(), anchorX: anchorX() })}>
        <span className="news-mascot-stage" aria-hidden="true">
          <span className="news-mascot-core">
            <img className="news-mascot-plate" src={plate} alt="" draggable={false} />
            <span className="news-mascot-sprout" style={{
              left: mascotConfig.core.sprout.left,
              top: mascotConfig.core.sprout.top,
              width: mascotConfig.core.sprout.displayWidth,
              height: mascotConfig.core.sprout.displayHeight,
              transformOrigin: mascotConfig.core.sprout.pivot,
            }}><img src={sprout} alt="" draggable={false} /></span>
            <span className="news-mascot-paper" style={{
              left: mascotConfig.slots.paper.left,
              top: mascotConfig.slots.paper.top,
              width: mascotConfig.slots.paper.width,
              zIndex: mascotConfig.slots.paper.zIndex,
              transformOrigin: mascotConfig.slots.paper.pivot,
            }} data-slot-click={mascotConfig.slots.paper.behavior.on_click}
              data-slot-shock={mascotConfig.slots.paper.behavior.on_shock}>
              <img src={paper} alt="" draggable={false} />
            </span>
            <span className="news-mascot-signal" style={{
              right: mascotConfig.slots.signal.right,
              top: mascotConfig.slots.signal.top,
              width: mascotConfig.slots.signal.width,
              zIndex: mascotConfig.slots.signal.zIndex,
              transformOrigin: mascotConfig.slots.signal.pivot,
              "--news-signal-pulse-ms": `${mascotConfig.slots.signal.behavior.pulseMs}ms`,
              "--news-signal-pulse-min": mascotConfig.slots.signal.behavior.pulseMin,
              "--news-signal-pulse-max": mascotConfig.slots.signal.behavior.pulseMax,
            } as CSSProperties} data-slot-click={mascotConfig.slots.signal.behavior.on_click}
              data-slot-shock={mascotConfig.slots.signal.behavior.on_shock}
              data-slot-antic={mascotConfig.slots.signal.behavior.on_antic}>
              <img src={signal} alt="" draggable={false} />
            </span>
            <span className="news-mascot-eyes">
              {mascotConfig.core.eyes.map((eye) => {
                const extent = eye.haloRadius + 6.5
                return (
                  <span className="news-mascot-eye" key={`${eye.x}-${eye.y}`} style={{
                    left: `${(eye.x - extent) / mascotConfig.core.width * 100}%`,
                    top: `${(eye.y - extent) / mascotConfig.core.height * 100}%`,
                    width: `${extent * 2 / mascotConfig.core.width * 100}%`,
                    height: `${extent * 2 / mascotConfig.core.height * 100}%`,
                  }}>
                    <svg viewBox={`0 0 ${extent * 2} ${extent * 2}`}>
                      <circle className="news-mascot-eye-halo" cx={extent} cy={extent} r={eye.haloRadius} />
                      <circle className="news-mascot-eye-moon" cx={extent} cy={extent} r={eye.moonRadius} />
                    </svg>
                  </span>
                )
              })}
            </span>
            <span className="news-mascot-cheek news-mascot-cheek-left" />
            <span className="news-mascot-cheek news-mascot-cheek-right" />
          </span>
        </span>
      </button>
    </aside>
  )
}
