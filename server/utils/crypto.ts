import _md5 from "md5"
import { subtle as _ } from "uncrypto"

type T = typeof crypto.subtle
const subtle: T = _
let supportsSubtleMd5: boolean | undefined

export async function md5(s: string) {
  if (supportsSubtleMd5 === false) return _md5(s)
  try {
    // Cloudflare Workers WebCrypto supports MD5; Node.js does not.
    const digest = await myCrypto(s, "MD5")
    supportsSubtleMd5 = true
    return digest
  } catch {
    supportsSubtleMd5 = false
    return _md5(s)
  }
}

type Algorithm = "MD5" | "SHA-1" | "SHA-256" | "SHA-384" | "SHA-512"
export async function myCrypto(s: string, algorithm: Algorithm) {
  const sUint8 = new TextEncoder().encode(s)
  const hashBuffer = await subtle.digest(algorithm, sUint8)
  const hashArray = Array.from(new Uint8Array(hashBuffer))
  const hashHex = hashArray.map(b => b.toString(16).padStart(2, "0")).join("")
  return hashHex
}
