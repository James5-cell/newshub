import { useTitle } from "react-use"
import { useEffect, useRef, useState } from "react"
import { Link, createLazyFileRoute } from "@tanstack/react-router"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { AnimatePresence, motion } from "framer-motion"
import type { CustomSourceInfo } from "~/hooks/useCustomSources"
import { type AdminSource, getAuthHeaders } from "~/components/admin/shared"
import { AddSourceForm } from "~/components/admin/AddSourceForm"
import { SourceRow } from "~/components/admin/CustomSourceRow"
import { StaticSourceManager } from "~/components/admin/StaticSourceManager"
import { CategoryPreview } from "~/components/admin/CategoryPreview"

export const Route = createLazyFileRoute("/admin")({
  component: AdminPage,
})

function AdminStatusView({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
      <h1 className="sr-only">來源管理</h1>
      {children}
    </div>
  )
}

function AdminPage() {
  useTitle("來源管理 | NewsHub")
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

  const invalidateCategoryQueries = () => {
    queryClient.invalidateQueries({ queryKey: ["source-categories-preview"] })
    queryClient.invalidateQueries({ queryKey: ["source-categories"] })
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
      toaster("新增自訂來源成功", { type: "success" })
      refetch()
      queryClient.invalidateQueries({ queryKey: ["custom-sources"] })
      invalidateCategoryQueries()
    },
    onError: (err: any) => {
      toaster(err.message || "新增自訂來源失敗", { type: "error" })
    },
  })

  const [updatingDynamicIds, setUpdatingDynamicIds] = useState<Set<string>>(() => new Set())

  const updateMutation = useMutation({
    mutationFn: async (body: Record<string, any>) => {
      setUpdatingDynamicIds(prev => new Set(prev).add(body.id))
      return await myFetch("/admin/sources", {
        method: "PUT",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify(body),
      })
    },
    onSuccess: (_, variables) => {
      toaster("更新自訂來源成功", { type: "success" })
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
      invalidateCategoryQueries()
    },
    onError: (err: any) => {
      toaster(err.message || "更新自訂來源失敗", { type: "error" })
    },
    onSettled: (_, __, variables) => {
      setUpdatingDynamicIds((prev) => {
        if (!prev.has(variables.id)) return prev
        const next = new Set(prev)
        next.delete(variables.id)
        return next
      })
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
      toaster("刪除自訂來源成功", { type: "success" })
      queryClient.setQueryData(["custom-sources"], (old: CustomSourceInfo[] | undefined) =>
        old ? old.filter(s => s.id !== deletedId) : [],
      )
      queryClient.setQueryData(["admin-sources"], (old: AdminSource[] | undefined) =>
        old ? old.filter(s => s.id !== deletedId) : [],
      )
      refetch()
      invalidateCategoryQueries()
    },
    onError: (err: any) => {
      toaster(err.message || "刪除自訂來源失敗", { type: "error" })
    },
  })

  const [editingSource, setEditingSource] = useState<AdminSource | null>(null)
  const [showForm, setShowForm] = useState(false)

  const formRef = useRef<HTMLDivElement>(null)
  const formTriggerRef = useRef<HTMLButtonElement>(null)
  const addSourceRef = useRef<HTMLButtonElement>(null)
  const formSaving = showForm && (createMutation.isPending || updateMutation.isPending)

  const openForm = (source: AdminSource | null, trigger: HTMLButtonElement) => {
    if (showForm && source?.id === editingSource?.id) {
      formRef.current?.querySelector<HTMLInputElement>("input")?.focus()
      return
    }
    if (showForm && formRef.current?.querySelector("form[data-dirty=true]")) {
      if (!window.confirm("目前有尚未儲存的變更。要捨棄草稿並切換來源嗎？")) return
    }
    createMutation.reset()
    updateMutation.reset()
    formTriggerRef.current = trigger
    setEditingSource(source)
    setShowForm(true)
  }

  const closeForm = () => {
    setEditingSource(null)
    setShowForm(false)
  }

  useEffect(() => {
    if (showForm) {
      formRef.current?.querySelector<HTMLInputElement>("input")?.focus()
    } else if (formTriggerRef.current) {
      const trigger = formTriggerRef.current.isConnected ? formTriggerRef.current : addSourceRef.current
      formTriggerRef.current = null
      trigger?.focus()
    }
  }, [showForm, editingSource?.id])

  if (checkingLogin || checkingAdmin) {
    return (
      <div className="flex items-center justify-center min-h-[60vh] gap-3" role="status">
        <h1 className="sr-only">來源管理</h1>
        <span className="i-ph:circle-dashed-duotone text-xl animate-spin op-20" />
        <span className="text-sm text-neutral-400">{checkingLogin ? "正在確認登入狀態…" : "正在確認管理員權限…"}</span>
      </div>
    )
  }

  if (loginCheckFailed || adminCheckError) {
    return (
      <AdminStatusView>
        <p className="text-sm text-neutral-300" role="status">
          {loginCheckFailed ? "無法確認登入狀態，請稍後重試。" : "無法確認管理員權限，請稍後重試。"}
        </p>
        <button type="button" onClick={() => loginCheckFailed ? retryLoginCheck() : retryAdminCheck()} className="text-sm text-red-300 hover:text-red-200 underline underline-offset-4">重試</button>
        <Link to="/" className="text-sm text-neutral-400 hover:text-white">返回首頁</Link>
      </AdminStatusView>
    )
  }

  if (!enableLogin || !loggedIn) {
    return (
      <AdminStatusView>
        <span className="i-ph:lock-duotone text-3xl op-20" />
        <p className="text-sm text-neutral-300">{enableLogin ? "請先登入 GitHub 帳號" : "目前未開放登入，無法進入來源管理。"}</p>
        {enableLogin && <button type="button" onClick={login} className="text-sm text-red-300 hover:text-red-200 underline underline-offset-4">登入 GitHub</button>}
        <Link to="/" className="text-xs text-neutral-300 hover:text-white transition-colors">返回首頁</Link>
      </AdminStatusView>
    )
  }

  if (!adminCheck?.isAdmin) {
    return (
      <AdminStatusView>
        <span className="i-ph:shield-warning-duotone text-3xl op-20" />
        <p className="text-sm text-neutral-300 tracking-wide">你沒有管理員權限</p>
        <Link to="/" className="text-xs text-neutral-300 hover:text-white transition-colors">返回首頁</Link>
      </AdminStatusView>
    )
  }

  return (
    <div className="max-w-5xl mx-auto px-6 pb-24 pt-8">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-12">
        <div>
          <h1 className="text-xl font-medium tracking-tight op-90">來源管理</h1>
          <p className="text-sm text-neutral-400 mt-1">管理動態與靜態來源的分類、權重與顯隱</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            ref={addSourceRef}
            type="button"
            hidden={showForm}
            onClick={event => openForm(null, event.currentTarget)}
            className="text-sm min-h-11 px-3 py-1.5 rounded-md border border-white/15 op-85 hover:op-100 hover:border-white/20 transition-all duration-300"
          >
            新增來源
          </button>
          <Link to="/" className="inline-flex items-center min-h-11 px-2 text-sm text-neutral-300 hover:text-white">
            返回首頁
          </Link>
        </div>
      </div>

      <AnimatePresence>
        {(showForm || editingSource) && (
          <motion.div
            ref={formRef}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.3, ease: "easeInOut" }}
            className="overflow-hidden mb-10"
          >
            <AddSourceForm
              key={editingSource?.id ?? "new-source"}
              editingSource={editingSource}
              onSubmit={(data) => {
                if (editingSource) {
                  updateMutation.mutate({ id: editingSource.id, ...data }, { onSuccess: closeForm })
                } else {
                  createMutation.mutate(data, { onSuccess: closeForm })
                }
              }}
              onCancelEdit={closeForm}
              isLoading={formSaving}
              error={editingSource ? updateMutation.error : createMutation.error}
            />
          </motion.div>
        )}
      </AnimatePresence>

      <section className="mb-14">
        <div className="flex items-baseline justify-between mb-5">
          <h2 className="text-sm font-medium op-60 tracking-wide">動態來源</h2>
          {!sourcesError && !isLoading && <span className="text-xs text-neutral-400">{allSources.length} 項</span>}
        </div>

        {isLoading ? (
          <p role="status" className="text-sm text-neutral-400">正在載入動態來源…</p>
        ) : sourcesError && !allSources.length ? (
          <div role="status" className="flex items-center gap-3 text-sm text-neutral-300">
            <span>無法載入動態來源。</span>
            <button type="button" onClick={() => refetch()} className="min-h-11 text-red-300 underline">重試</button>
          </div>
        ) : !allSources.length ? (
          <div className="flex items-center gap-3 text-sm text-neutral-400">
            <span>尚無動態來源。</span>
            <button type="button" hidden={showForm} onClick={event => openForm(null, event.currentTarget)} className="min-h-11 text-red-300 underline">新增第一個來源</button>
          </div>
        ) : (
          <div className="flex flex-col gap-px rounded-xl overflow-hidden border border-white/5">
            {allSources.map(source => (
              <SourceRow
                key={source.id}
                source={source}
                onToggle={() => updateMutation.mutate({
                  id: source.id,
                  is_active: source.is_active ? 0 : 1,
                })}
                onEdit={trigger => openForm(source, trigger)}
                onDelete={() => {
                  if (confirm(`確定要刪除「${source.name}」嗎？`)) {
                    deleteMutation.mutate(source.id)
                  }
                }}
                isUpdating={formSaving || updatingDynamicIds.has(source.id)}
              />
            ))}
          </div>
        )}
      </section>

      <StaticSourceManager isAdmin={adminCheck?.isAdmin === true} />

      {adminCheck?.isAdmin && <CategoryPreview />}
    </div>
  )
}
