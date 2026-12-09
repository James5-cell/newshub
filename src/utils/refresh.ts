import type { QueryClient } from "@tanstack/react-query"
import type { SourceID, SourceResponse } from "@shared/types"
import { sources } from "@shared/sources"
import { cacheSources } from "./data"

const redirectAliases = new Map<SourceID, SourceID[]>()
for (const [id, source] of Object.entries(sources)) {
  if (source.redirect) {
    const list = redirectAliases.get(source.redirect) ?? []
    list.push(id as SourceID)
    redirectAliases.set(source.redirect, list)
  }
}

export function toTimestampMs(value?: number | string): number {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0
  if (typeof value === "string" && value.trim()) {
    const asNumber = Number(value)
    if (Number.isFinite(asNumber)) return asNumber
    const parsed = Date.parse(value)
    return Number.isNaN(parsed) ? 0 : parsed
  }
  return 0
}

export function applySourceResponses(queryClient: QueryClient, responses: SourceResponse[]) {
  for (const response of responses) {
    const aliases = redirectAliases.get(response.id) ?? []
    for (const id of [response.id, ...aliases]) {
      const previous = cacheSources.get(id)
      const prevTime = previous ? toTimestampMs(previous.updatedTime) : -1
      const nextTime = toTimestampMs(response.updatedTime)
      // An earlier cache request can complete after a refresh. Never roll it back.
      if (previous && prevTime > nextTime) continue
      if (previous && prevTime === nextTime) {
        const mergedNextRefreshAt = Math.max(previous.nextRefreshAt ?? 0, response.nextRefreshAt ?? 0) || undefined
        if (previous.status === "success" && response.status === "cache") {
          if (mergedNextRefreshAt !== previous.nextRefreshAt) {
            const updated = { ...previous, nextRefreshAt: mergedNextRefreshAt }
            cacheSources.set(id, updated)
            queryClient.setQueryData(["source", id], updated)
          }
          continue
        }
        const merged: SourceResponse = {
          ...response,
          items: response.items.length ? response.items : previous.items,
          nextRefreshAt: mergedNextRefreshAt,
        }
        cacheSources.set(id, merged)
        queryClient.setQueryData(["source", id], merged)
        continue
      }
      cacheSources.set(id, response)
      queryClient.setQueryData(["source", id], response)
    }
  }
}

export function getMountedSources(queryClient: QueryClient, ids?: SourceID[]): SourceID[] {
  const selected = ids && new Set<string>(ids)
  return queryClient.getQueryCache().findAll({ queryKey: ["source"], type: "active" }).map(query => query.queryKey[1] as SourceID).filter(id => !selected || selected.has(id))
}
