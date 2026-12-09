import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect, useRef, useState } from "react"
import type { FixedColumnID, SourceID, SourceResponse } from "@shared/types"
import { sources } from "@shared/sources"
import { AUTO_REFRESH_INTERVAL, MAX_REFRESH_SOURCES } from "@shared/refresh-policy"
import { safeStorage } from "@shared/storage"
import { useRefetch } from "./useRefetch"
import { applySourceResponses } from "~/utils/refresh"
import { cacheSources } from "~/utils/data"
import { myFetch } from "~/utils"

const POLL_TIMESTAMPS_KEY = "newshub_last_poll_map"
const POLL_CHANNEL_NAME = "newshub-feed-sync"
const PUBLIC_COLUMN_ENDPOINTS = new Set<FixedColumnID>(["news", "hottest", "realtime", "more"])

function readLastPollAt(key: string): number {
  try {
    const raw = safeStorage.getItem(POLL_TIMESTAMPS_KEY)
    if (!raw) return 0
    const parsed = JSON.parse(raw) as Record<string, unknown>
    const val = parsed?.[key]
    return typeof val === "number" && Number.isFinite(val) ? val : 0
  } catch {
    return 0
  }
}

function writeLastPollAt(key: string, now: number) {
  try {
    const raw = safeStorage.getItem(POLL_TIMESTAMPS_KEY)
    const parsed = raw ? JSON.parse(raw) as Record<string, number> : {}
    const next: Record<string, number> = { ...(parsed && typeof parsed === "object" ? parsed : {}), [key]: now }
    const entries = Object.entries(next)
      .filter(([, ts]) => typeof ts === "number" && Number.isFinite(ts))
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
    safeStorage.setItem(POLL_TIMESTAMPS_KEY, JSON.stringify(Object.fromEntries(entries)))
  } catch {
    // ignore storage errors
  }
}

async function withPollLock<T>(fn: () => Promise<T>): Promise<T | undefined> {
  const locks = typeof navigator !== "undefined" ? navigator.locks : undefined
  if (!locks?.request) return fn()
  return await locks.request("newshub-poll", { ifAvailable: true }, async (lock) => {
    if (!lock) return undefined
    return await fn()
  })
}

export function useEntireQuery(items: SourceID[], columnId?: FixedColumnID) {
  const queryClient = useQueryClient()
  const { refresh } = useRefetch()
  const key = [...items].sort().join(",")
  const usePublicColumnGet = Boolean(columnId && PUBLIC_COLUMN_ENDPOINTS.has(columnId))

  const batch = useQuery({
    queryKey: ["entire", columnId ?? "custom", key],
    queryFn: async ({ signal }) => {
      if (usePublicColumnGet && columnId) {
        try {
          const result = await myFetch<SourceResponse[]>(`/s/column/${columnId}`, { signal })
          if (!signal?.aborted) applySourceResponses(queryClient, result)
          return true
        } catch (err) {
          if (signal?.aborted) return false
          // Fall back to /s/entire if the column endpoint is unavailable (e.g. partial test mocks).
          console.warn("Column GET fallback to /s/entire", err)
        }
      }
      for (let offset = 0; offset < items.length; offset += MAX_REFRESH_SOURCES) {
        if (signal?.aborted) break
        const result = await myFetch<SourceResponse[]>("/s/entire", {
          method: "POST",
          body: { sources: items.slice(offset, offset + MAX_REFRESH_SOURCES) },
          signal,
        })
        if (!signal?.aborted) applySourceResponses(queryClient, result)
      }
      return true
    },
    enabled: items.length > 0,
    staleTime: AUTO_REFRESH_INTERVAL,
    refetchOnWindowFocus: false,
    retry: false,
  })

  // Auto-refresh once per column visit (as soon as the shared cache has loaded) and then on every
  // poll tick. Only sources past their interval are sent, so a fresh shared cache costs nothing.
  const entryKeyRef = useRef<string | undefined>(undefined)
  useEffect(() => {
    let lastCheck = Date.now()
    let checking = false
    const channel = typeof BroadcastChannel !== "undefined"
      ? new BroadcastChannel(POLL_CHANNEL_NAME)
      : null

    if (channel) {
      channel.onmessage = (event: MessageEvent) => {
        const payload = event.data as { type?: string, key?: string, responses?: SourceResponse[], at?: number } | null
        if (payload?.type === "responses" && Array.isArray(payload.responses)) {
          applySourceResponses(queryClient, payload.responses)
          if (payload.key === key) {
            lastCheck = Math.max(lastCheck, payload.at ?? Date.now())
          }
        }
      }
    }

    const check = async (entry: boolean) => {
      if (document.visibilityState !== "visible" || !navigator.onLine || checking) return
      const throttled = () => Date.now() - Math.max(lastCheck, readLastPollAt(key)) < AUTO_REFRESH_INTERVAL
      if (!entry && throttled()) return
      const ids = [...new Set((key ? key.split(",") as SourceID[] : []).map(id => sources[id]?.redirect ?? id))].slice(0, MAX_REFRESH_SOURCES)
      if (!ids.length) return
      checking = true
      try {
        await withPollLock(async () => {
          if (!entry && throttled()) return
          const lockNow = Date.now()
          lastCheck = lockNow
          writeLastPollAt(key, lockNow)

          // Entry already holds the batch snapshot; periodic ticks re-read the shared cache first.
          let snapshotOf = (id: SourceID): SourceResponse | undefined => cacheSources.get(id)
          if (!entry) {
            const responses = usePublicColumnGet && columnId
              ? await myFetch<SourceResponse[]>(`/s/column/${columnId}`)
              : await myFetch<SourceResponse[]>("/s/entire", {
                  method: "POST",
                  body: { sources: ids },
                })
            applySourceResponses(queryClient, responses)
            channel?.postMessage({ type: "responses", key, responses, at: Date.now() })
            const snapshots = new Map(responses.map(response => [response.id, response]))
            snapshotOf = id => snapshots.get(id)
          }
          const due = ids.filter((id) => {
            const snapshot = snapshotOf(id)
            return !snapshot || (snapshot.nextRefreshAt ?? 0) <= Date.now()
          })
          if (!due.length) return
          const refreshed = await refresh(...due)
          if (refreshed?.data?.length) {
            channel?.postMessage({ type: "responses", key, responses: refreshed.data, at: Date.now() })
          }
        })
      } catch {
        // Automatic checks stay quiet; manual refresh reports failures to the user.
      } finally {
        checking = false
      }
    }
    if (batch.isFetched && key && entryKeyRef.current !== key) {
      entryKeyRef.current = key
      void check(true)
    }
    const tick = () => void check(false)
    const timer = setInterval(tick, AUTO_REFRESH_INTERVAL)
    document.addEventListener("visibilitychange", tick)
    window.addEventListener("focus", tick)
    window.addEventListener("online", tick)
    return () => {
      clearInterval(timer)
      channel?.close()
      document.removeEventListener("visibilitychange", tick)
      window.removeEventListener("focus", tick)
      window.removeEventListener("online", tick)
    }
  }, [key, columnId, usePublicColumnGet, queryClient, refresh, batch.isFetched])

  // Allow enough time for Cloudflare cold starts before falling back to per-card requests.
  const [timedOutKey, setTimedOutKey] = useState<string>()
  useEffect(() => {
    if (!key || batch.isFetched) return
    const timer = setTimeout(() => setTimedOutKey(key), 8000)
    return () => clearTimeout(timer)
  }, [key, batch.isFetched])

  return { batchReady: batch.isFetched, waitingForBatch: !batch.isFetched && timedOutKey !== key }
}
