export interface SourceIconMeta {
  isDynamic?: boolean
  provider?: string
  subdomain?: string
  home?: string
}

function faviconUrlFromHome(home?: string): string {
  if (!home) return ""
  try {
    return `https://www.google.com/s2/favicons?domain=${new URL(home).hostname}&sz=64`
  } catch {
    return ""
  }
}

function resolveDynamicIconUrl(info: SourceIconMeta): string {
  if (info.provider === "buzzing" && info.subdomain) {
    return `https://${info.subdomain}.buzzing.cc/icon.png`
  }
  return faviconUrlFromHome(info.home)
}

export function getSourceIconUrl(
  id: string,
  meta?: SourceIconMeta,
  fallback?: { isStatic?: boolean, provider?: string, subdomain?: string, home?: string },
): string {
  if (meta) {
    if (!meta.isDynamic) return `/icons/${id.split("-")[0]}.png`
    return resolveDynamicIconUrl(meta)
  }
  if (fallback?.isStatic) return `/icons/${id.split("-")[0]}.png`
  if (fallback) return resolveDynamicIconUrl(fallback)
  return ""
}
