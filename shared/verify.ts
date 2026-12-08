import z from "zod"

export function verifyPrimitiveMetadata(target: any) {
  return z.object({
    data: z.record(z.string().max(64), z.array(z.string().max(120)).max(200)),
    updatedTime: z.number().finite().nonnegative(),
    manualOrderByColumn: z.record(z.string().max(64), z.boolean()).optional(),
  }).parse(target)
}
