import { useCallback, useEffect, useRef, useState } from "react"
import type { ToastItem } from "~/atoms/types"
import { Timer } from "~/utils"

export function Toast() {
  const toastItems = useAtomValue(toastAtom)

  return (
    <ul
      className="toast-stack fixed z-toast flex flex-col-reverse gap-space-100 pointer-events-none"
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
    icon: "i-ph:check-circle-duotone text-success",
    border: "border-success-line bg-success-surface",
  },
  error: {
    icon: "i-ph:warning-circle-duotone text-danger",
    border: "border-danger-line bg-danger-surface",
  },
  warning: {
    icon: "i-ph:warning-duotone text-warning",
    border: "border-warning-line bg-warning-surface",
  },
  info: {
    icon: "i-ph:info-duotone text-info",
    border: "border-line bg-overlay",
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
        "toast-item-enter pointer-events-auto relative overflow-hidden rounded-card border backdrop-blur-xl shadow-overlay p-space-150",
        "flex items-center gap-space-150 text-body text-default font-medium",
        style.border,
      ])}
    >
      <span className={$(style.icon, "text-subheading flex-shrink-0")} aria-hidden="true" />

      <div className="flex-1 flex items-center justify-between gap-space-100 overflow-hidden">
        <span className="leading-prose text-caption xs:text-body text-default">
          {info.msg}
        </span>

        {info.action && (
          <button
            type="button"
            className="flex-shrink-0 text-caption px-space-100 py-space-050 rounded-control bg-hover hover:bg-selected text-strong font-medium transition-colors"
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
        className="flex-shrink-0 min-w-control min-h-control flex items-center justify-center text-default hover:text-strong transition-colors rounded-control"
        onClick={() => hidden(false)}
      >
        <span className="i-ph:x text-reading block" aria-hidden="true" />
      </button>
    </li>
  )
}
