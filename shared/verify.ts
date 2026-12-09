export class MetadataValidationError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "MetadataValidationError"
  }
}

export function verifyPrimitiveMetadata(target: any) {
  if (!target || typeof target !== "object" || Array.isArray(target)) {
    throw new MetadataValidationError("Invalid primitive metadata object")
  }
  if (!target.data || typeof target.data !== "object" || Array.isArray(target.data)) {
    throw new MetadataValidationError("Invalid metadata data map")
  }
  for (const [col, list] of Object.entries(target.data)) {
    if (typeof col !== "string" || col.length > 64) {
      throw new MetadataValidationError("Invalid metadata column key")
    }
    if (!Array.isArray(list) || list.length > 200) {
      throw new MetadataValidationError("Invalid metadata column list")
    }
    for (const item of list) {
      if (typeof item !== "string" || item.length > 120) {
        throw new MetadataValidationError("Invalid metadata source id")
      }
    }
  }
  if (typeof target.updatedTime !== "number" || !Number.isFinite(target.updatedTime) || target.updatedTime < 0) {
    throw new MetadataValidationError("Invalid metadata updatedTime")
  }
  if (target.manualOrderByColumn !== undefined) {
    if (!target.manualOrderByColumn || typeof target.manualOrderByColumn !== "object" || Array.isArray(target.manualOrderByColumn)) {
      throw new MetadataValidationError("Invalid metadata manualOrderByColumn")
    }
    for (const [col, val] of Object.entries(target.manualOrderByColumn)) {
      if (typeof col !== "string" || col.length > 64 || typeof val !== "boolean") {
        throw new MetadataValidationError("Invalid metadata manualOrderByColumn entry")
      }
    }
  }
  return target as {
    data: Record<string, string[]>
    updatedTime: number
    manualOrderByColumn?: Record<string, boolean>
  }
}
