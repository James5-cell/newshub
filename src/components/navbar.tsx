import { metadata } from "@shared/metadata"
import { Link } from "@tanstack/react-router"
import { useRefreshToastAction } from "~/hooks/useRefetch"
import { columnSourcesAtom, currentColumnIDAtom, focusSourcesAtom } from "~/atoms"

export function NavBar() {
  const currentId = useAtomValue(currentColumnIDAtom)
  const emptyFocus = !useAtomValue(focusSourcesAtom).length && currentId === "focus"
  const columnSources = useAtomValue(columnSourcesAtom)
  const { runRefresh, isRefreshing, limitReached, refreshTooltip } = useRefreshToastAction(
    "刷新当前板块的全部来源，所有访客共享更新，无需登录",
  )

  // Whole column (or the user's own 关注 list), not just the cards scrolled into view.
  const handleGlobalRefresh = () => runRefresh(...columnSources)

  return (
    <div className="flex min-w-0 flex-wrap justify-center items-center gap-space-050">
      {/* Primary Column Navigation Pills */}
      <nav
        className={$([
          "flex flex-wrap justify-center rounded-card text-body gap-space-0 xs:gap-space-050",
          "bg-surface border border-line",
        ])}
        aria-label="分类导航"
      >
        {(["news", "hottest", "realtime"] as const).map(columnId => (
          <Link
            key={columnId}
            to="/c/$column"
            params={{ column: columnId }}
            aria-current={currentId === columnId ? "page" : undefined}
            className={$(
              "px-space-100 xs:px-space-100 py-space-075 rounded-control cursor-pointer transition-colors duration-200 text-body font-medium whitespace-nowrap flex-shrink-0",
              currentId === columnId
                ? "bg-selected text-strong"
                : "text-muted hover:text-strong hover:bg-hover",
            )}
          >
            {metadata[columnId].name}
          </Link>
        ))}
        <Link
          to="/c/$column"
          params={{ column: "focus" }}
          aria-current={currentId === "focus" ? "page" : undefined}
          className={$(
            "s:hidden px-space-100 xs:px-space-100 py-space-075 rounded-control text-body font-medium transition-colors whitespace-nowrap flex-shrink-0",
            currentId === "focus" ? "bg-selected text-strong" : "text-muted hover:text-strong hover:bg-hover",
          )}
        >
          关注
        </Link>
      </nav>

      {/* Standalone Action Control: Refresh Button (Always visible to all users) */}
      <button
        type="button"
        onClick={handleGlobalRefresh}
        disabled={emptyFocus || limitReached || isRefreshing}
        title={refreshTooltip}
        aria-label="刷新当前板块"
        aria-busy={isRefreshing}
        className={$(
          "h-control min-w-control px-space-100 rounded-card transition-colors duration-200 flex shrink-0 items-center justify-center gap-space-075 text-caption font-medium border",
          (emptyFocus || limitReached)
            ? "bg-surface border-line text-disabled cursor-not-allowed"
            : "bg-surface border-line text-muted hover:text-strong hover:bg-hover hover:border-line-strong active:scale-95 cursor-pointer shadow-raised",
        )}
      >
        <span
          aria-hidden="true"
          className={$(
            "i-ph:arrow-counter-clockwise-duotone text-reading s:text-reading",
            isRefreshing && "animate-spin text-accent",
          )}
        />
        <span className="hidden xs:inline">刷新</span>
      </button>
    </div>
  )
}
