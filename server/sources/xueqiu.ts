interface StockRes {
  data?: {
    items?: {
      code: string
      name: string
      percent: number
      exchange: string
      ad: number
    }[]
  }
}

const hotstock = defineSource(async (context) => {
  const url = "https://stock.xueqiu.com/v5/stock/hot_stock/list.json?size=30&_type=10&type=10"
  const cookie = (await myFetch.raw("https://xueqiu.com/hq", { signal: context?.signal })).headers.getSetCookie()
  const res: StockRes = await myFetch(url, {
    signal: context?.signal,
    headers: {
      cookie: cookie.join("; "),
    },
  })
  return (res?.data?.items ?? []).filter(k => !k.ad).map(k => ({
    id: k.code,
    url: `https://xueqiu.com/s/${k.code}`,
    title: k.name,
    extra: {
      info: `${k.percent}% ${k.exchange}`,
    },
  }))
})

export default defineSource({
  "xueqiu": hotstock,
  "xueqiu-hotstock": hotstock,
})
