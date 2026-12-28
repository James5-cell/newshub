import { Link, useLocation } from "@tanstack/react-router"
import { NavBar } from "../navbar"
import { Menu } from "./menu"
import { goToTopAtom } from "~/atoms"

function GoTop() {
  const { ok, fn: goToTop } = useAtomValue(goToTopAtom)
  if (!ok) return null
  return (
    <button
      type="button"
      title="返回顶部"
      aria-label="返回顶部"
      className="w-control h-control grid place-items-center rounded-control text-muted hover:bg-hover hover:text-strong"
      onClick={goToTop}
    >
      <span className="i-ph:arrow-fat-up-duotone" aria-hidden="true" />
    </button>
  )
}

function Search() {
  const { toggle } = useSearchBar()
  return (
    <button
      type="button"
      id="open-news-search"
      title="搜索（Ctrl+K / ⌘K）"
      aria-label="搜索新闻和来源" aria-keyshortcuts="Control+K Meta+K"
      className="w-control h-control grid place-items-center rounded-control text-default hover:bg-hover hover:text-strong"
      onClick={() => toggle()}
    >
      <span className="i-ph:magnifying-glass-duotone" aria-hidden="true" />
    </button>
  )
}

export function Header() {
  const currentId = useAtomValue(currentColumnIDAtom)
  const location = useLocation()
  const isNewsPage = location.pathname === "/" || location.pathname.startsWith("/c/")

  return (
    <>
      <span className="flex justify-self-start items-center">
        <Link to="/" className="flex gap-space-100 items-center" title="NewsHub 首页" aria-label="NewsHub 首页">
          <svg viewBox="0 0 512 512" className="w-brand h-brand flex-shrink-0" aria-hidden="true">
            <defs>
              <linearGradient id="navLogoGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="var(--ds-color-brand-start)" />
                <stop offset="100%" stopColor="var(--ds-color-brand-end)" />
              </linearGradient>
            </defs>
            <rect width="512" height="512" rx="112" fill="url(#navLogoGrad)" />
            <g fill="none" stroke="var(--ds-color-brand-ink)" strokeWidth="22" strokeLinecap="round">
              <path d="M 145 190 A 155 155 0 0 1 367 190" />
              <path d="M 182 216 A 110 110 0 0 1 330 216" />
              <path d="M 218 242 A 65 65 0 0 1 294 242" />
            </g>
            <g fill="none" stroke="var(--ds-color-brand-ink)" strokeWidth="22" strokeLinecap="round" strokeLinejoin="round">
              <path d="M 256 260 L 180 420" />
              <path d="M 256 260 L 332 420" />
              <path d="M 218 340 L 294 340" />
              <path d="M 197 385 L 315 385" />
            </g>
            <circle cx="256" cy="250" r="18" fill="var(--ds-color-brand-ink)" />
            <polygon points="268,295 240,350 262,350 248,405 282,342 260,342" fill="var(--ds-color-brand-ink)" />
          </svg>
          <span className="text-heading font-brand leading-brand">
            <span className="block">News</span>
            <span className="block">
              <span className="text-accent">H</span>
              <span>ub</span>
            </span>
          </span>
        </Link>
      </span>

      <span className="justify-self-center">
        {isNewsPage && (
          <span className="hidden s:(inline-block)">
            <NavBar />
          </span>
        )}
      </span>

      <span className="justify-self-end flex gap-space-050 m:gap-space-150 items-center">
        {isNewsPage && (
          <div className="hidden s:flex items-center gap-space-150 text-body font-medium mr-space-050">
            <Link
              to="/c/$column"
              params={{ column: "focus" }}
              className={$(
                "px-space-150 py-space-075 rounded-control transition-colors duration-200 flex items-center gap-space-075 text-caption font-medium",
                currentId === "focus"
                  ? "bg-warning-surface text-warning ring-divider ring-warning-line"
                  : "text-muted hover:text-default hover:bg-hover"
              )}
            >
              <span className="i-ph:star-duotone text-warning text-body" aria-hidden="true" />
              <span>关注</span>
            </Link>
          </div>
        )}

        <div className="flex gap-space-0 xs:gap-space-050 items-center text-reading">
          <Search />
          <GoTop />
          <Menu />
        </div>
      </span>
    </>
  )
}
