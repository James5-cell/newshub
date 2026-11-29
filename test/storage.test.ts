import { afterEach, expect, it, vi } from "vitest"
import { safeSessionStorage, safeStorage } from "@shared/storage"
afterEach(() => vi.unstubAllGlobals())
it("keeps reading and writing when browser storage is denied", () => {
  vi.stubGlobal("localStorage", { getItem() { throw new Error("denied") }, setItem() { throw new Error("full") }, removeItem() { throw new Error("denied") } })
  expect(() => safeStorage.setItem("test-storage", "value")).not.toThrow()
  expect(safeStorage.getItem("test-storage")).toBe("value")
  safeStorage.removeItem("test-storage")
  expect(safeStorage.getItem("test-storage")).toBeNull()
})

it("keeps search drafts separate from local preferences when storage is unavailable", () => {
  vi.stubGlobal("localStorage", undefined)
  vi.stubGlobal("sessionStorage", undefined)
  const key = "shared-test-key"
  safeStorage.setItem(key, "preference")
  safeSessionStorage.setItem(key, "draft")
  expect(safeSessionStorage.getItem(key)).toBe("draft")
  safeSessionStorage.removeItem(key)
  expect(safeSessionStorage.getItem(key)).toBeNull()
  expect(safeStorage.getItem(key)).toBe("preference")
  safeStorage.removeItem(key)
})
