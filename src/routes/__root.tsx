import "~/styles/globals.css"
import "virtual:uno.css"
import { CatchBoundary, Navigate, Outlet, createRootRouteWithContext } from "@tanstack/react-router"
import type { QueryClient } from "@tanstack/react-query"
import { isMobile } from "react-device-detect"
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
  return <Navigate to="/" replace />
}

function RootComponent() {
  const [mascotHidden] = useMascotVisibility()
  useOnReload()
  useSync()
  useReconcileFocus()
  usePWA()
  return (
    <>
      <GlobalOverlayScrollbar
        className={$([
          !isMobile && "px-4",
          "reader-scroll h-full overflow-x-auto",
          "md:(px-10)",
          "lg:(px-24)",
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
          <main className={$([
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
