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
      className="w-11 h-11 grid place-items-center rounded-lg text-neutral-400 hover:bg-white/5 hover:text-white"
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
      className="w-11 h-11 grid place-items-center rounded-lg text-neutral-300 hover:bg-white/5 hover:text-white"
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
        <Link to="/" className="flex gap-2 items-center" title="NewsHub 首页" aria-label="NewsHub 首页">
          <svg viewBox="0 0 512 512" className="w-9 h-9 flex-shrink-0" aria-hidden="true">
            <defs>
              <linearGradient id="navLogoGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FF3B30" />
                <stop offset="100%" stopColor="#E53935" />
              </linearGradient>
            </defs>
            <rect width="512" height="512" rx="112" fill="url(#navLogoGrad)" />
            <g fill="none" stroke="#FFFFFF" strokeWidth="22" strokeLinecap="round">
              <path d="M 145 190 A 155 155 0 0 1 367 190" />
              <path d="M 182 216 A 110 110 0 0 1 330 216" />
              <path d="M 218 242 A 65 65 0 0 1 294 242" />
            </g>
            <g fill="none" stroke="#FFFFFF" strokeWidth="22" strokeLinecap="round" strokeLinejoin="round">
              <path d="M 256 260 L 180 420" />
              <path d="M 256 260 L 332 420" />
              <path d="M 218 340 L 294 340" />
              <path d="M 197 385 L 315 385" />
            </g>
            <circle cx="256" cy="250" r="18" fill="#FFFFFF" />
            <polygon points="268,295 240,350 262,350 248,405 282,342 260,342" fill="#FFFFFF" />
          </svg>
          <span className="text-2xl font-brand line-height-none!">
            <span className="block">News</span>
            <span className="block mt--1">
              <span className="color-primary-6">H</span>
              <span>ub</span>
            </span>
          </span>
        </Link>
      </span>

      <span className="justify-self-center">
        {isNewsPage && (
          <span className="hidden md:(inline-block)">
            <NavBar />
          </span>
        )}
      </span>

      <span className="justify-self-end flex gap-4 items-center">
        {isNewsPage && (
          <div className="hidden md:flex items-center gap-3 text-sm font-medium mr-1">
            <Link
              to="/c/$column"
              params={{ column: "focus" }}
              className={$(
                "px-3 py-1.5 rounded-lg transition-all duration-200 flex items-center gap-1.5 text-xs font-medium",
                currentId === "focus"
                  ? "bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30"
                  : "text-white/50 hover:text-white/85 hover:bg-white/[0.04]"
              )}
            >
              <span className="i-ph:star-duotone text-amber-400/90 text-sm" aria-hidden="true" />
              <span>关注</span>
            </Link>
          </div>
        )}

        <div className="flex gap-2 items-center text-lg">
          <Search />
          <GoTop />
          <Menu />
        </div>
      </span>
    </>
  )
}
