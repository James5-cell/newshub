import { load } from "cheerio"
import { describe, expect, it } from "vitest"

describe("cheerio selector compatibility", () => {
  it("supports the selector patterns used by source adapters", () => {
    const $ = load(`
      <main id="app">
        <section class="list" data-state="ready">
          <article data-hpc><h2><a href="/one">One</a></h2><p>First</p></article>
          <article data-hpc><h2><a href="/two">Two</a></h2><p>Second</p></article>
        </section>
        <link rel="alternate" type="application/rss+xml" href="/feed.xml">
      </main>
    `)

    expect($("main .Box div[data-hpc] > article")).toHaveLength(0)
    expect($("main article[data-hpc] > h2 a")).toHaveLength(2)
    expect($("article:has(a[href='/two']) > p").text()).toBe("Second")
    expect($("a[href$='feed.xml']")).toHaveLength(0)
    expect($("link[rel='alternate']").attr("href")).toBe("/feed.xml")
    expect($("#app section[data-state='ready'] > article:last-child a").attr("href")).toBe("/two")
  })
})
