import { Suspense, lazy, useEffect, useState } from "react"
import { CatchBoundary, useRouter } from "@tanstack/react-router"
import { safeSessionStorage } from "@shared/storage"
import { searchDraftKey, useSearchBar } from "~/hooks/useSearch"

const SearchBar = lazy(() => import("./index").then(module => ({ default: module.SearchBar })))

export function SearchEntry() {
  const { opened, toggle } = useSearchBar()
  const { history } = useRouter()
  const [requested, setRequested] = useState(false)

  useEffect(() => {
    const url = new URL(window.location.href)
    const query = url.searchParams.get("q")?.trim()
    if (!query) return
    safeSessionStorage.setItem(searchDraftKey, query)
    url.searchParams.delete("q")
    history.replace(`${url.pathname}${url.search}${url.hash}`, { ...history.location.state, newsSearchOpen: true })
  }, [history])

  useEffect(() => {
    if (opened) setRequested(true)
  }, [opened])

  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (event.key === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault()
        if (!document.querySelector('[role="dialog"][aria-modal="true"]')) toggle()
      }
    }
    document.addEventListener("keydown", keydown)
    return () => document.removeEventListener("keydown", keydown)
  }, [toggle])

  if (!requested && !opened) return null

  return (
    <CatchBoundary getResetKey={() => "search"} errorComponent={() => opened ? (
      <div className="fixed inset-x-space-200 top-space-1000 z-toast mx-auto max-w-toast rounded-control border border-line-strong bg-overlay p-space-200 text-body text-default">
        <p role="alert">搜索组件暂时无法加载。</p>
        <div className="mt-space-050 flex flex-wrap gap-x-space-200">
          <button type="button" className="min-h-control text-accent underline" onClick={() => window.location.reload()}>重新载入页面</button>
          <button type="button" className="min-h-control" onClick={() => {
            toggle(false)
            document.getElementById("open-news-search")?.focus()
          }}>关闭</button>
        </div>
      </div>
    ) : null}
    >
      <Suspense fallback={<p role="status" className="sr-only">正在打开搜索…</p>}>
        <SearchBar />
      </Suspense>
    </CatchBoundary>
  )
}
