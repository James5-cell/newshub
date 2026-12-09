import { useCallback, useEffect, useRef, useState } from "react"
import type { ToastItem } from "~/atoms/types"
import { Timer } from "~/utils"

export function Toast() {
  const toastItems = useAtomValue(toastAtom)

  return (
    <ul
      className="fixed bottom-6 right-6 z-99 flex flex-col-reverse gap-2.5 max-w-[360px] w-[calc(100vw-32px)] sm:w-[360px] pointer-events-none"
      aria-live="polite"
    >
      {toastItems.map(item => (
        <Item key={item.id} info={item} />
      ))}
    </ul>
  )
}

const typeStyles = {
  success: {
    icon: "i-ph:check-circle-duotone text-emerald-400",
    border: "border-emerald-500/25 bg-emerald-950/30",
  },
  error: {
    icon: "i-ph:warning-circle-duotone text-red-400",
    border: "border-red-500/25 bg-red-950/30",
  },
  warning: {
    icon: "i-ph:warning-duotone text-amber-400",
    border: "border-amber-500/25 bg-amber-950/30",
  },
  info: {
    icon: "i-ph:info-duotone text-sky-400",
    border: "border-white/10 bg-[#1A1A1A]/95",
  },
}

function Item({ info }: { info: ToastItem }) {
  const type = info.type ?? "info"
  const style = typeStyles[type]
  const setToastItems = useSetAtom(toastAtom)

  const hidden = useCallback((dismiss = true) => {
    setToastItems(prev => prev.filter(k => k.id !== info.id))
    if (dismiss) {
      info.onDismiss?.()
    }
  }, [info, setToastItems])

  const timer = useRef<Timer | undefined>(undefined)

  useEffect(() => {
    timer.current = new Timer(() => {
      hidden()
    }, info.duration ?? 4000)
    return () => timer.current?.clear()
  }, [hidden, info.duration])

  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const interacting = hovered || focused
  useEffect(() => {
    if (interacting) {
      timer.current?.pause()
    } else {
      timer.current?.resume()
    }
  }, [interacting])

  return (
    <li
      role={type === "error" ? "alert" : "status"}
      onFocusCapture={() => setFocused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false)
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={$([
        "toast-item-enter pointer-events-auto relative overflow-hidden rounded-xl border backdrop-blur-xl shadow-2xl shadow-black/80 p-3.5",
        "flex items-center gap-3 text-sm text-neutral-200 font-medium",
        style.border,
      ])}
    >
      <span className={$(style.icon, "text-xl flex-shrink-0")} aria-hidden="true" />

      <div className="flex-1 flex items-center justify-between gap-2 overflow-hidden">
        <span className="leading-snug text-xs sm:text-sm text-neutral-200">
          {info.msg}
        </span>

        {info.action && (
          <button
            type="button"
            className="flex-shrink-0 text-xs px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white font-medium transition-colors"
            onClick={() => {
              hidden(false)
              info.action?.onClick()
            }}
          >
            {info.action.label}
          </button>
        )}
      </div>

      <button
        type="button"
        title="关闭"
        aria-label="关闭通知"
        className="flex-shrink-0 min-w-8 min-h-8 flex items-center justify-center text-neutral-300 hover:text-white transition-colors rounded-md"
        onClick={() => hidden(false)}
      >
        <span className="i-ph:x text-base block" aria-hidden="true" />
      </button>
    </li>
  )
}
