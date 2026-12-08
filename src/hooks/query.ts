import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect, useState } from "react"
import type { SourceID, SourceResponse } from "@shared/types"
import { sources } from "@shared/sources"
import { AUTO_REFRESH_INTERVAL, MAX_REFRESH_SOURCES } from "@shared/refresh-policy"
import { safeStorage } from "@shared/storage"
import { useRefetch } from "./useRefetch"
import { applySourceResponses, getMountedSources } from "~/utils/refresh"
import { myFetch } from "~/utils"

const POLL_TIMESTAMPS_KEY = "newshub_last_poll_map"
const POLL_CHANNEL_NAME = "newshub-feed-sync"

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

export function useEntireQuery(items: SourceID[]) {
  const queryClient = useQueryClient()
  const { refresh } = useRefetch()
  const key = [...items].sort().join(",")
  const batch = useQuery({
    queryKey: ["entire", key],
    queryFn: async ({ signal }) => {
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

    const check = async () => {
      if (document.visibilityState !== "visible" || !navigator.onLine || checking) return
      const now = Date.now()
      const effectiveLastCheck = Math.max(lastCheck, readLastPollAt(key))
      if (now - effectiveLastCheck < AUTO_REFRESH_INTERVAL) return
      const mounted = getMountedSources(queryClient, key ? key.split(",") as SourceID[] : [])
      if (!mounted.length) return
      checking = true
      lastCheck = now
      writeLastPollAt(key, now)
      try {
        // Reading another visitor's update must not consume the refresh quota.
        const ids = mounted.slice(0, MAX_REFRESH_SOURCES)
        const responses = await myFetch<SourceResponse[]>("/s/entire", {
          method: "POST", body: { sources: ids },
        })
        applySourceResponses(queryClient, responses)
        channel?.postMessage({ type: "responses", key, responses, at: Date.now() })
        const snapshots = new Map(responses.map(response => [response.id, response]))
        const due = [...new Set(ids.map(id => sources[id]?.redirect ?? id))].filter((id) => {
          const snapshot = snapshots.get(id)
          return !snapshot || (snapshot.status === "stale" && (snapshot.nextRefreshAt ?? 0) <= Date.now())
        })
        if (due.length) {
          const refreshed = await refresh(...due)
          if (refreshed?.data?.length) {
            channel?.postMessage({ type: "responses", key, responses: refreshed.data, at: Date.now() })
          }
        }
      } catch {
        // Automatic checks stay quiet; manual refresh reports failures to the user.
      } finally {
        checking = false
      }
    }
    const timer = setInterval(check, AUTO_REFRESH_INTERVAL)
    document.addEventListener("visibilitychange", check)
    window.addEventListener("focus", check)
    window.addEventListener("online", check)
    return () => {
      clearInterval(timer)
      channel?.close()
      document.removeEventListener("visibilitychange", check)
      window.removeEventListener("focus", check)
      window.removeEventListener("online", check)
    }
  }, [key, queryClient, refresh])

  // Give the shared-cache batch read enough time for cold starts before falling back to per-card requests.
  const [timedOutKey, setTimedOutKey] = useState<string>()
  useEffect(() => {
    if (!key || batch.isFetched) return
    const timer = setTimeout(() => setTimedOutKey(key), 1500)
    return () => clearTimeout(timer)
  }, [key, batch.isFetched])

  return { batchReady: batch.isFetched, waitingForBatch: !batch.isFetched && timedOutKey !== key }
}
