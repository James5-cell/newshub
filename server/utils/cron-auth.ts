import { subtle } from "uncrypto"

export async function verifyCronSecret(provided: string | undefined, expected: string): Promise<boolean> {
  if (!provided || !expected) return false
  const encoder = new TextEncoder()
  const [a, b] = await Promise.all([
    subtle.digest("SHA-256", encoder.encode(provided)),
    subtle.digest("SHA-256", encoder.encode(expected)),
  ])
  const bytesA = new Uint8Array(a)
  const bytesB = new Uint8Array(b)
  if (bytesA.length !== bytesB.length) return false
  let diff = 0
  for (let i = 0; i < bytesA.length; i++) {
    diff |= bytesA[i] ^ bytesB[i]
  }
  return diff === 0
}
