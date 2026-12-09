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
    <div className="flex flex-col items-center justify-center min-h-[50vh] px-4 text-center space-y-4">
      <h1 className="text-2xl font-bold text-white">页面不存在</h1>
      <p className="text-sm text-neutral-400">你访问的地址可能已变更或不存在。</p>
      <Link
        to="/"
        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-red-500/20 border border-red-500/30 text-sm text-red-300 hover:bg-red-500/30 transition-colors"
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
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[120] focus:px-4 focus:py-2 focus:rounded-lg focus:bg-neutral-900 focus:text-white focus:border focus:border-red-400"
      >
        跳过导航
      </a>
      <GlobalOverlayScrollbar
        className={$([
          "reader-scroll h-full overflow-x-auto",
          "px-0 sm:px-4 md:px-10 lg:px-24",
        ])}
      >
        <div className="reader-layout">
          <header
            className={$([
              "grid items-center py-4 px-5",
              "lg:(py-6)",
              "sticky top-0 z-10 backdrop-blur-md",
            ])}
            style={{
              gridTemplateColumns: "1fr auto 1fr",
            }}
          >
            <Header />
          </header>
          <main
            id="main-content"
            className={$([
              "mt-2",
              "min-h-[calc(100vh-180px)]",
              "md:(min-h-[calc(100vh-175px)])",
              "lg:(min-h-[calc(100vh-194px)])",
            ])}
          >
            <Outlet />
          </main>
        </div>
        <footer className="py-6 flex flex-col items-center justify-center text-sm text-neutral-500 font-mono">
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
