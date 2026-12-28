import { Link, createLazyFileRoute } from "@tanstack/react-router"
import { usePageMeta } from "~/hooks/useClientUtils"

export const Route = createLazyFileRoute("/selah/")({
  component: SelahHubIndex,
})

function SelahHubIndex() {
  usePageMeta({
    title: "Selah 阅读工具 | NewsHub",
    description: "Selah System 浏览器阅读扩展套件概览：暂存网页、专注阅读、双语字幕、翻译、听读与 AI 页面助手。",
    canonicalPath: "/selah",
  })
  return (
    <div className="space-y-space-400 py-space-200">
      {/* Hero Section */}
      <section className="space-y-space-200 border-b border-line pb-space-400">
        <div className="space-y-space-100">
          <h1 className="text-title s:text-display font-bold tracking-tight text-strong leading-prose">
            让阅读更从容
          </h1>
          <p className="text-reading text-muted max-w-prose leading-prose">
            暂存网页、专注阅读、翻译或听读。选择你需要的浏览器工具，按自己的方式阅读。
          </p>
        </div>
      </section>

      {/* Two Exploration Entrance Cards Only */}
      <section className="grid grid-cols-1 s:grid-cols-2 gap-space-300" aria-label="Selah 阅读工具探索入口">
        {/* Card A */}
        <Link
          to="/selah/extensions"
          hash="utilities"
          className="p-space-300 xs:p-space-400 rounded-card bg-surface border border-line hover:border-accent-line hover:bg-hover transition-colors group flex flex-col justify-between gap-space-300 cursor-pointer motion-reduce:transition-none"
        >
          <div className="space-y-space-100">
            <h2 className="text-subheading xs:text-heading font-bold text-strong tracking-tight group-hover:text-accent transition-colors">
              内容与注意力
            </h2>
            <p className="text-reading s:text-body text-muted leading-prose">暂存网页、安排阅读时间，或整理视频内容。</p>
            <p className="text-caption xs:text-body text-muted">
              Selah Hold · Selah Pace · Selah Bridge
            </p>
          </div>

          <div className="flex items-center gap-space-050 text-caption font-medium text-accent group-hover:text-accent transition-colors pt-space-100 border-t border-line">
            <span>查看内容与注意力工具</span>
            <span className="i-ph:arrow-right-bold text-caption group-hover:translate-x-space-050 transition-transform motion-reduce:transition-none" aria-hidden="true" />
          </div>
        </Link>

        {/* Card B */}
        <Link
          to="/selah/extensions"
          hash="in-reading"
          className="p-space-300 xs:p-space-400 rounded-card bg-surface border border-line hover:border-accent-line hover:bg-hover transition-colors group flex flex-col justify-between gap-space-300 cursor-pointer motion-reduce:transition-none"
        >
          <div className="space-y-space-100">
            <h2 className="text-subheading xs:text-heading font-bold text-strong tracking-tight group-hover:text-accent transition-colors">
              阅读中的即时工具
            </h2>
            <p className="text-reading s:text-body text-muted leading-prose">清理页面、翻译文字、听读或提问。</p>
            <p className="text-caption xs:text-body text-muted">
              Selah Reader · Selah Translate · Selah Listen · Selah PageFirst
            </p>
          </div>

          <div className="flex items-center gap-space-050 text-caption font-medium text-accent group-hover:text-accent transition-colors pt-space-100 border-t border-line">
            <span>查看阅读工具</span>
            <span className="i-ph:arrow-right-bold text-caption group-hover:translate-x-space-050 transition-transform motion-reduce:transition-none" aria-hidden="true" />
          </div>
        </Link>
      </section>
      <p className="text-reading s:text-body text-muted leading-prose">不确定从哪里开始？<Link to="/selah/guide" className="text-accent hover:text-accent-hover underline">按遇到的问题查找工具</Link></p>
    </div>
  )
}
