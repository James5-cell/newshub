import { Link, useLocation } from "@tanstack/react-router"

export function Footer() {
  const location = useLocation()
  const isSelahPage = location.pathname.startsWith("/selah")

  return (
    <div className="flex flex-col items-center justify-center gap-space-150 text-center text-caption text-muted">
      {/* Dynamic Selah System / Return Pill Callout */}
      <div className="my-space-050">
        {isSelahPage ? (
          <Link
            to="/"
            className="inline-flex items-center gap-space-100 px-space-200 py-space-075 rounded-full bg-hover border border-line-strong text-default hover:bg-hover hover:border-line-strong hover:text-strong transition-colors group shadow-raised cursor-pointer"
          >
            <span className="i-ph:arrow-left-bold text-caption text-muted group-hover:-translate-x-space-025 transition-transform" />
            <span className="font-sans font-medium text-caption">返回 NewsHub 发现首页</span>
          </Link>
        ) : (
          <Link
            to="/selah"
            className="inline-flex items-center gap-space-100 px-space-200 py-space-075 text-muted hover:text-strong transition-colors group"
          >
            <span className="i-ph:circles-three-plus-duotone text-body" />
            <span className="font-sans font-medium text-caption">探索 Selah 阅读工具体系</span>
            <span className="i-ph:arrow-right-bold text-caption group-hover:translate-x-space-025 transition-transform text-muted group-hover:text-strong" />
          </Link>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-space-150 text-muted">
        <Link to="/about" className="hover:text-default transition-colors">
          关于 NewsHub
        </Link>
        <span className="text-subtle">•</span>
        <a href="/llms.txt" target="_blank" rel="noopener noreferrer" className="hover:text-default transition-colors">
          llms.txt (GEO)
        </a>
        <span className="text-subtle">•</span>
        <a href="/sitemap.xml" target="_blank" rel="noopener noreferrer" className="hover:text-default transition-colors">
          Sitemap
        </a>
      </div>
      <div>
        <span>NewsHub © 2026 By </span>
        <a
          href="https://postsoma-2050.website/"
          target="_blank"
          rel="noopener noreferrer"
          className="text-default hover:text-strong transition-colors underline"
        >
          postsoma-2050
        </a>
      </div>
    </div>
  )
}
