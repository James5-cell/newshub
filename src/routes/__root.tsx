import "~/styles/globals.css"
import "virtual:uno.css"
import { CatchBoundary, Link, Outlet, createRootRouteWithContext } from "@tanstack/react-router"
import type { QueryClient } from "@tanstack/react-query"
import { Suspense, lazy } from "react"
import { useReconcileFocus } from "~/hooks/useSourceCategories"
import { Header } from "~/components/header"
import { GlobalOverlayScrollbar } from "~/components/common/overlay-scrollbar"
import { Footer } from "~/components/footer"
import { Toast } from "~/components/common/toast"
import { SearchEntry } from "~/components/common/search-bar/entry"
import { useMascotVisibility } from "~/hooks/useMascotVisibility"
import { PostSomaAnalytics } from "~/components/analytics/PostSomaAnalytics"

const NewsNowMascot = lazy(() => import("~/components/mascot").then(module => ({ default: module.NewsNowMascot })))
const ReactQueryDevtools = import.meta.env.DEV
  ? lazy(() => import("@tanstack/react-query-devtools").then(m => ({ default: m.ReactQueryDevtools })))
  : null
const TanStackRouterDevtools = import.meta.env.DEV
  ? lazy(() => import("@tanstack/router-devtools").then(m => ({ default: m.TanStackRouterDevtools })))
  : null

export const Route = createRootRouteWithContext<{
  queryClient: QueryClient
}>()({
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
})

function NotFoundComponent() {
  return (
    <div className="flex flex-col items-center justify-center min-h-empty px-space-200 text-center space-y-space-200">
      <h1 className="text-heading font-bold text-strong">页面不存在</h1>
      <p className="text-body text-muted">你访问的地址可能已变更或不存在。</p>
      <Link
        to="/"
        className="inline-flex items-center gap-space-100 px-space-200 py-space-100 rounded-control bg-accent-surface border border-accent-line text-body text-accent hover:bg-accent-active transition-colors"
      >
        返回 NewsHub 首页
      </Link>
    </div>
  )
}

function RootComponent() {
  const [mascotHidden] = useMascotVisibility()
  useSync()
  useReconcileFocus()
  usePWA()
  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-space-150 focus:left-space-150 focus:z-skip focus:px-space-200 focus:py-space-100 focus:rounded-control focus:bg-overlay focus:text-strong focus:border focus:border-accent-line"
      >
        跳过导航
      </a>
      <GlobalOverlayScrollbar className="reader-scroll h-full">
        <div className="reader-layout">
          <header className="reader-header">
            <div className="reader-frame">
              <Header />
            </div>
          </header>
          <main id="main-content" className="reader-main reader-frame">
            <Outlet />
          </main>
        </div>
        <footer className="reader-frame py-space-300 flex flex-col items-center justify-center text-body text-subtle">
          <Footer />
        </footer>
      </GlobalOverlayScrollbar>
      <Toast />
      <SearchEntry />
      {!mascotHidden && (
        <CatchBoundary getResetKey={() => "mascot"} errorComponent={() => null}>
          <Suspense>
            <NewsNowMascot />
          </Suspense>
        </CatchBoundary>
      )}
      <PostSomaAnalytics />
      {import.meta.env.DEV && ReactQueryDevtools && TanStackRouterDevtools && (
        <Suspense>
          <ReactQueryDevtools buttonPosition="bottom-left" />
          <TanStackRouterDevtools position="bottom-right" />
        </Suspense>
      )}
    </>
  )
}
