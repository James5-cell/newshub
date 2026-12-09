interface Res {
  version: string
  title: string
  description: string
  home_page_url: string
  feed_url: string
  icon: string
  favicon: string
  items: {
    url: string
    date_modified?: string
    content_html: string
    date_published: string
    title: string
    id: string
  }[]
}

const share = defineSource(async (context) => {
  const settled = await Promise.allSettled(["create", "ideas", "programmer", "share"]
    .map(k => myFetch(`https://www.v2ex.com/feed/${k}.json`, { signal: context?.signal }) as Promise<Res>))
  const feeds = settled
    .filter((r): r is PromiseFulfilledResult<Res> => r.status === "fulfilled" && Array.isArray(r.value?.items))
    .map(r => r.value)
  if (!feeds.length) throw new Error("All V2EX feeds failed")
  return feeds.flatMap(k => k.items).map(k => ({
    id: k.id,
    title: k.title,
    extra: {
      date: k.date_modified ?? k.date_published,
    },
    url: k.url,
  })).sort((m, n) => Date.parse(n.extra.date || "") - Date.parse(m.extra.date || ""))
})

export default defineSource({
  "v2ex": share,
  "v2ex-share": share,
})
