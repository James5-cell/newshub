import { useRef, useState } from "react"
import * as Dialog from "@radix-ui/react-dialog"
import { Link, createLazyFileRoute } from "@tanstack/react-router"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import type { CustomSourceInfo } from "~/hooks/useCustomSources"
import { usePageMeta } from "~/hooks/useClientUtils"
import { type AdminSource, type AdminSourceStatus, getAuthHeaders, getSourceStatusLabel } from "~/components/admin/shared"
import { AddSourceForm } from "~/components/admin/AddSourceForm"
import { SourceRow } from "~/components/admin/CustomSourceRow"
import { StaticSourceManager } from "~/components/admin/StaticSourceManager"
import { CategoryPreview } from "~/components/admin/CategoryPreview"
import { SourceSkeletonRow } from "~/components/admin/SourceList"
import "~/components/admin/admin.css"

export const Route = createLazyFileRoute("/admin")({
  component: AdminPage,
})

const SOURCES_PER_PAGE = 4

function AdminStatusView({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center min-h-empty gap-space-200">
      <h1 className="sr-only">来源管理</h1>
      {children}
    </div>
  )
}

function AdminPage() {
  usePageMeta({
    title: "来源管理 | NewsHub",
    canonicalPath: "/admin",
    noindex: true,
  })
  const { loggedIn, enableLogin, login, checkingLogin, loginCheckFailed, retryLoginCheck } = useLogin()
  const queryClient = useQueryClient()
  const toaster = useToast()

  const { data: adminCheck, isLoading: checkingAdmin, isError: adminCheckError, refetch: retryAdminCheck } = useQuery({
    queryKey: ["admin-check"],
    queryFn: async () => {
      const res: { isAdmin: boolean } = await myFetch("/admin/check", {
        headers: getAuthHeaders(),
      })
      return res
    },
    enabled: loggedIn,
    retry: false,
  })

  const { data: allSources = [], isLoading, isError: sourcesError, refetch } = useQuery({
    queryKey: ["admin-sources"],
    queryFn: async () => {
      const res: AdminSource[] = await myFetch("/admin/sources", {
        headers: getAuthHeaders(),
      })
      return res
    },
    enabled: !!adminCheck?.isAdmin,
    retry: false,
  })

  const { data: statuses } = useQuery({
    queryKey: ["admin-source-status"],
    queryFn: () => myFetch<{ data: AdminSourceStatus[] }>("/status", { headers: getAuthHeaders() }),
    enabled: !!adminCheck?.isAdmin,
    staleTime: 30_000,
    retry: false,
  })
  const statusById = new Map(statuses?.data?.map(status => [status.id, status]))

  const invalidateSourceQueries = () => {
    queryClient.invalidateQueries({ queryKey: ["source-categories"] })
    queryClient.invalidateQueries({ queryKey: ["admin-source-status"] })
  }

  const createMutation = useMutation({
    mutationFn: async (body: Record<string, any>) => {
      return await myFetch("/admin/sources", {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
    },
    onSuccess: () => {
      toaster("已新增来源", { type: "success" })
      refetch()
      queryClient.invalidateQueries({ queryKey: ["custom-sources"] })
      invalidateSourceQueries()
    },
  })

  const updateMutation = useMutation({
    mutationFn: async (body: Record<string, any>) => {
      return await myFetch("/admin/sources", {
        method: "PUT",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
    },
    onSuccess: (_, variables) => {
      toaster("已保存来源", { type: "success" })
      if (variables.is_active === 0) {
        queryClient.setQueryData(["custom-sources"], (old: CustomSourceInfo[] | undefined) =>
          old ? old.filter(s => s.id !== variables.id) : [],
        )
      } else {
        queryClient.invalidateQueries({ queryKey: ["custom-sources"] })
      }
      queryClient.setQueryData(["admin-sources"], (old: AdminSource[] | undefined) =>
        old ? old.map(s => s.id === variables.id ? { ...s, ...variables } : s) : old,
      )
      queryClient.invalidateQueries({ queryKey: ["admin-sources"] })
      invalidateSourceQueries()
    },
  })

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      return await myFetch(`/admin/sources?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: getAuthHeaders(),
      })
    },
    onSuccess: (_, deletedId) => {
      toaster("已删除来源", { type: "success" })
      queryClient.setQueryData(["custom-sources"], (old: CustomSourceInfo[] | undefined) =>
        old ? old.filter(s => s.id !== deletedId) : [],
      )
      queryClient.setQueryData(["admin-sources"], (old: AdminSource[] | undefined) =>
        old ? old.filter(s => s.id !== deletedId) : [],
      )
      refetch()
      invalidateSourceQueries()
    },
  })

  const [page, setPage] = useState(0)
  const lastPage = Math.max(0, Math.ceil(allSources.length / SOURCES_PER_PAGE) - 1)
  const currentPage = Math.min(page, lastPage)
  const start = currentPage * SOURCES_PER_PAGE
  const visibleSources = allSources.slice(start, start + SOURCES_PER_PAGE)

  const [editor, setEditor] = useState<{ source: AdminSource | null } | null>(null)
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const dialogRef = useRef<HTMLDivElement>(null)
  const formTriggerRef = useRef<HTMLButtonElement>(null)
  const addSourceRef = useRef<HTMLButtonElement>(null)
  const formSaving = createMutation.isPending || updateMutation.isPending || deleteMutation.isPending

  const openForm = (source: AdminSource | null, trigger: HTMLButtonElement) => {
    createMutation.reset()
    updateMutation.reset()
    deleteMutation.reset()
    setConfirmDiscard(false)
    formTriggerRef.current = trigger
    setEditor({ source })
  }

  const closeForm = () => {
    setConfirmDiscard(false)
    setEditor(null)
  }

  const requestClose = () => {
    if (formSaving) return
    if (dialogRef.current?.querySelector("form[data-dirty=true]")) {
      setConfirmDiscard(true)
      return
    }
    closeForm()
  }

  const checkingAccess = checkingLogin || checkingAdmin
  const sourcesPending = checkingAccess || isLoading

  if (!checkingAccess && (loginCheckFailed || adminCheckError)) {
    return (
      <AdminStatusView>
        <p className="text-body text-default" role="status">
          {loginCheckFailed ? "无法确认登录状态，请稍后重试。" : "无法确认管理员权限，请稍后重试。"}
        </p>
        <button type="button" onClick={() => loginCheckFailed ? retryLoginCheck() : retryAdminCheck()} className="text-body text-accent hover:text-accent-hover underline">重试</button>
        <Link to="/" className="text-body text-muted hover:text-strong">返回首页</Link>
      </AdminStatusView>
    )
  }

  if (!checkingAccess && (!enableLogin || !loggedIn)) {
    return (
      <AdminStatusView>
        <span className="i-ph:lock-duotone text-title op-20" aria-hidden="true" />
        <p className="text-body text-default">{enableLogin ? "请先登录 GitHub 账号" : "当前未开放登录，无法进入来源管理。"}</p>
        {enableLogin && <button type="button" onClick={login} className="text-body text-accent hover:text-accent-hover underline">登录 GitHub</button>}
        <Link to="/" className="text-caption text-default hover:text-strong transition-colors">返回首页</Link>
      </AdminStatusView>
    )
  }

  if (!checkingAccess && !adminCheck?.isAdmin) {
    return (
      <AdminStatusView>
        <span className="i-ph:shield-warning-duotone text-title op-20" aria-hidden="true" />
        <p className="text-body text-default tracking-label">你没有管理员权限</p>
        <Link to="/" className="text-caption text-default hover:text-strong transition-colors">返回首页</Link>
      </AdminStatusView>
    )
  }

  return (
    <div className="max-w-narrow mx-auto pb-space-1000 pt-space-300">
      <div className="flex flex-wrap items-center justify-between gap-space-100 mb-space-300">
        <h1 className="text-heading font-bold tracking-tight text-strong">来源管理</h1>
        <button
          ref={addSourceRef}
          type="button"
          aria-haspopup="dialog"
          disabled={checkingAccess}
          onClick={event => openForm(null, event.currentTarget)}
          className="text-body min-h-control px-space-150 rounded-control border border-accent-line bg-accent-surface text-accent hover:bg-accent-active"
        >
          新增来源
        </button>
      </div>

      <section className="mb-space-400" aria-labelledby="dynamic-sources-heading">
        <h2 id="dynamic-sources-heading" className="text-reading font-semibold text-strong mb-space-100">动态来源</h2>
        <div className="admin-source-grid">
          <div className="admin-source-head text-caption">
            <span>来源</span>
            <span>最后成功更新</span>
          </div>

          <ul className="admin-source-items" aria-busy={sourcesPending}>
            {sourcesPending ? (
              Array.from({ length: SOURCES_PER_PAGE }, (_, index) => (
                <li key={index} aria-hidden="true"><SourceSkeletonRow /></li>
              ))
            ) : !allSources.length ? (
              <li className="flex items-center gap-space-150 p-space-200 text-body text-muted">
                <span>{sourcesError ? "无法加载动态来源。" : "暂无动态来源。"}</span>
                {sourcesError && (
                  <button type="button" onClick={() => refetch()} className="min-h-control text-accent underline">重试</button>
                )}
              </li>
            ) : visibleSources.map(source => (
              <li key={source.id}>
                <SourceRow source={source} status={statusById.get(source.id)} onEdit={trigger => openForm(source, trigger)} />
              </li>
            ))}
          </ul>

          <div className="admin-source-foot text-caption">
            <span role="status">
              {sourcesPending
                ? "正在加载动态来源…"
                : lastPage > 0 ? `${start + 1}–${start + visibleSources.length} / ${allSources.length} 个来源` : `共 ${allSources.length} 个来源`}
            </span>
            {lastPage > 0 && (
              <nav className="flex gap-space-050" aria-label="动态来源分页">
                <button type="button" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}
                  className="min-h-control min-w-control rounded-control hover:bg-hover disabled:opacity-35" aria-label="上一页">
                  <span className="i-ph:caret-left-bold" aria-hidden="true" />
                </button>
                <button type="button" disabled={currentPage === lastPage} onClick={() => setPage(currentPage + 1)}
                  className="min-h-control min-w-control rounded-control hover:bg-hover disabled:opacity-35" aria-label="下一页">
                  <span className="i-ph:caret-right-bold" aria-hidden="true" />
                </button>
              </nav>
            )}
          </div>
        </div>
      </section>

      <StaticSourceManager isAdmin={adminCheck?.isAdmin === true} />

      <CategoryPreview checkingAccess={checkingAccess} />

      <Dialog.Root open={editor !== null} onOpenChange={open => { if (!open) requestClose() }}>
        {editor && (
          <Dialog.Portal>
            <Dialog.Overlay className="admin-dialog-overlay" />
            <Dialog.Content
              ref={dialogRef}
              className="admin-dialog"
              aria-modal="true"
              aria-describedby={undefined}
              onOpenAutoFocus={event => {
                const field = dialogRef.current?.querySelector<HTMLInputElement>("#source-feed:not(:disabled), #source-subdomain, #source-discover")
                if (!field) return
                event.preventDefault()
                field.focus({ preventScroll: true })
              }}
              onCloseAutoFocus={event => {
                event.preventDefault()
                const trigger = formTriggerRef.current
                const target = trigger?.isConnected ? trigger : addSourceRef.current
                target?.focus({ preventScroll: true })
                formTriggerRef.current = null
              }}
            >
              <div className="flex shrink-0 items-center justify-between gap-space-100 px-space-200 py-space-100 border-b border-line">
                <Dialog.Title className="text-reading font-semibold text-strong break-words min-w-0">
                  {editor.source?.name ?? "新增来源"}
                </Dialog.Title>
                <button type="button" onClick={requestClose} disabled={formSaving}
                  className="grid size-control shrink-0 place-items-center rounded-control text-muted hover:bg-hover" aria-label="关闭">
                  <span className="i-ph:x" aria-hidden="true" />
                </button>
              </div>
              {confirmDiscard && (
                <div className="flex flex-wrap items-center justify-between gap-space-100 px-space-200 py-space-100 border-b border-line" role="group" aria-label="未保存的修改">
                  <span role="alert" className="text-body">放弃未保存的修改？</span>
                  <div className="flex gap-space-100">
                    <button type="button" className="min-h-control px-space-100 text-body hover:bg-hover rounded-control" onClick={() => setConfirmDiscard(false)}>继续编辑</button>
                    <button type="button" className="min-h-control px-space-100 text-body rounded-control bg-accent-surface text-accent hover:bg-accent-active" onClick={closeForm}>放弃修改</button>
                  </div>
                </div>
              )}
              <div className="admin-dialog-scroll">
                <AddSourceForm
                  editingSource={editor.source}
                  issue={editor.source?.is_active ? getSourceStatusLabel(statusById.get(editor.source.id)) : undefined}
                  onSubmit={(data) => {
                    if (editor.source) {
                      updateMutation.mutate({ id: editor.source.id, ...data }, { onSuccess: closeForm })
                    } else {
                      createMutation.mutate(data, { onSuccess: closeForm })
                    }
                  }}
                  onDelete={editor.source ? () => {
                    if (!editor.source) return
                    deleteMutation.mutate(editor.source.id, {
                      onSuccess: () => {
                        formTriggerRef.current = addSourceRef.current
                        closeForm()
                      },
                    })
                  } : undefined}
                  onCancelEdit={requestClose}
                  isLoading={formSaving}
                  error={deleteMutation.error ?? (editor.source ? updateMutation.error : createMutation.error)}
                />
              </div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </Dialog.Root>
    </div>
  )
}
