import { Link, createLazyFileRoute } from "@tanstack/react-router"
import { SELAH_CWS_URLS } from "../../utils/selah-cws"
import { usePageMeta } from "~/hooks/useClientUtils"

export const Route = createLazyFileRoute("/selah/guide")({
  component: SelahGuidePage,
})

const CONTEXT_SCENARIOS = [
  {
    id: "reader",
    label: "专注读正文",
    problem: "页面广告、侧栏或弹窗过多，无法集中注意力阅读",
    toolName: "Selah Reader",
    toolType: "Chrome Extension",
    icon: "i-ph:book-open-duotone",
    cwsUrl: SELAH_CWS_URLS.reader,
    steps: [
      "在 Chrome 中打开任意格式混乱或广告较多的网页。",
      "点击浏览器右上角 Selah Reader 图标（或快捷键）。",
      "自动进入提取后的纯净文本视图，支持调节字体与暗色背景。",
    ],
    note: "Just-in-time 消除干扰，保留原始 URL 引用。",
  },
  {
    id: "translate",
    label: "翻译文章",
    problem: "遇到外语文章、生词或领域专业术语，频繁打断阅读",
    toolName: "Selah Translate",
    toolType: "Chrome Extension",
    icon: "i-ph:translate-duotone",
    cwsUrl: SELAH_CWS_URLS.translate,
    steps: [
      "在阅读英文或外语网页时，选中任意词汇或段落。",
      "行间将自然出现实时翻译浮层或对照译文。",
      "无缝查阅术语解析，无需打开独立的翻译软件或新标签页。",
    ],
    note: "行间对照呈现，保留原文语境。",
  },
  {
    id: "pace",
    label: "安排阅读时间",
    problem: "面对数千字长文章容易走神，或陷入无止境划屏",
    toolName: "Selah Pace",
    toolType: "Chrome Extension",
    icon: "i-ph:timer-duotone",
    cwsUrl: SELAH_CWS_URLS.pace,
    steps: [
      "打开需要深度阅读的长文页面。",
      "启动 Selah Pace，设置一个温和的阅读专注时段（如 15 分钟）。",
      "在专注窗口内静心读完，系统将在本地记录本次阅读会话。",
    ],
    note: "温和无压力的时间辅助，无排行榜与打卡焦虑。",
  },
  {
    id: "bridge",
    label: "理解外语视频",
    problem: "观看外语视频或专业教程时跨语言理解吃力，难以提取结构化要点与精准片段",
    toolName: "Selah Bridge",
    toolType: "Chrome Extension",
    icon: "i-ph:subtitles-duotone",
    cwsUrl: SELAH_CWS_URLS.bridge,
    steps: [
      "在 YouTube 播放外语视频或专业讲座时自动开启实时双语字幕。",
      "一键生成带结构化时间戳的视频全文转写，快速复制给 AI 分析与提炼。",
      "在播放过程中随手记录关键片段书签，并生成带毫秒级定位的分享链接。",
    ],
    note: "专为视频学习打造的跨语阅读与片段捕获，本地存储、无追踪依赖。",
  },
  {
    id: "hold",
    label: "暂存网页",
    problem: "发现有价值的文章或资料，读到一半或暂时没时间深度阅读",
    toolName: "Selah Hold",
    toolType: "Chrome Extension",
    icon: "i-ph:push-pin-duotone",
    cwsUrl: SELAH_CWS_URLS.hold,
    steps: [
      "在任意网页点击 Selah Hold 图标，将该网页一键加入暂存队列。",
      "系统将基于网页信息提示建议分类，或由你决定预计回访时间。",
      "空闲时集中打开暂存队列进行二次深度阅读、研究或归档。",
    ],
    note: "本地优先的短期回访队列，非永久书签栏或收藏夹。",
  },
  {
    id: "listen",
    label: "听读选中文字",
    problem: "阅读时遇到重点段落或句子，希望直接用语音听读发音",
    toolName: "Selah Listen",
    toolType: "Chrome Extension",
    icon: "i-ph:headphones-duotone",
    cwsUrl: SELAH_CWS_URLS.listen,
    steps: [
      "在网页中用鼠标选中想要听读的任意文本或段落。",
      "点击浮出的 Selah Listen 按钮或使用快捷键启动发音。",
      "根据习惯微调朗读语速（1.0x - 2.0x）或切换发音引擎。",
    ],
    note: "支持浏览器本地 TTS 发音与可选 AI 接口接入；仅针对选中文本发音（不支持全篇朗读与熄屏播放）。",
  },
  {
    id: "pagefirst",
    label: "提炼文章要点",
    problem: "想要快速提取网页核心要点，或需要针对当前页面内容进行深度问答与总结",
    toolName: "Selah PageFirst",
    toolType: "Chrome Extension",
    icon: "i-ph:sparkles-duotone",
    cwsUrl: SELAH_CWS_URLS.pagefirst,
    steps: [
      "打开需要提炼或研读的任意长文、报告或资讯网页。",
      "点击浏览器扩展图标启动 Selah PageFirst 智能阅读 Copilot。",
      "查看自动生成的核心要点总结，或输入问题与页面上下文直接对话。",
    ],
    note: "基于当前页面上下文的智能 Copilot，无需离开网页即可提炼与追问。",
  },
  {
    id: "newshub",
    label: "发现新闻",
    problem: "不知道在线世界现在发生了什么，缺乏优质内容源头",
    toolName: "NewsHub",
    toolType: "Web Application",
    icon: "i-ph:newspaper-duotone",
    isInternal: true,
    internalUrl: "/",
    steps: [
      "访问 NewsHub 首页，按“新闻”、“热榜”、“实时”分类浏览。",
      "通过高密度终端式视图快速扫视全球科技与资讯动态。",
      "点击感兴趣的高质量文章标题，直接跳转至原始出处进行深度阅读。",
    ],
    note: "无广告、无排序干扰的高密度信息聚合终端。",
  },
]

function SelahGuidePage() {
  usePageMeta({
    title: "Selah 使用指南 | NewsHub",
    description: "按具体阅读场景查找与搭配 Selah 阅读扩展工具的操作指南。",
    canonicalPath: "/selah/guide",
  })
  const [checklist, setChecklist] = useState<Record<string, boolean>>({
    step1: false,
    step2: false,
    step3: false,
    step4: false,
  })

  const toggleChecklistStep = (key: string) => {
    setChecklist((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  const completedCount = Object.values(checklist).filter(Boolean).length

  return (
    <div className="space-y-space-500 py-space-100">
      {/* Page Title Header */}
      <section className="space-y-space-150 border-b border-line pb-space-400">
        <h1 className="text-heading s:text-display font-bold tracking-tight text-strong">
          阅读时遇到了什么问题？
        </h1>
        <p className="text-reading s:text-body text-muted max-w-prose leading-prose">
          从遇到的问题出发，找到合适的工具和使用步骤。
        </p>
        <nav aria-label="按阅读问题查找工具" className="flex flex-wrap gap-space-100 pt-space-100">
          {CONTEXT_SCENARIOS.map(sc => (
            <Link key={sc.id} to="/selah/guide" hash={sc.id} className="inline-flex min-h-control items-center gap-space-100 rounded-control border border-line-strong px-space-150 text-body text-default hover:border-accent-line hover:bg-hover">
              <span className={`${sc.icon} text-accent`} aria-hidden="true" />
              {sc.label}
            </Link>
          ))}
        </nav>
      </section>

      <details className="rounded-card border border-line px-space-250 py-space-100">
        <summary className="cursor-pointer py-space-150 text-body font-medium text-default">
          首次体验示范流程（{completedCount} / 4）
        </summary>
        <div className="grid grid-cols-1 xs:grid-cols-2 s:grid-cols-4 gap-space-150">
          {[
            { id: "step1", text: "1. 打开一篇文章", sub: "在 NewsHub 或任意网页" },
            { id: "step2", text: "2. 尝试启动 Reader", sub: "一键清理干扰浮窗" },
            { id: "step3", text: "3. 选中任意一句文本", sub: "触发选词辅助交互" },
            { id: "step4", text: "4. 试用 Translate/Listen", sub: "体验翻译或听读" },
          ].map((st) => {
            const checked = checklist[st.id]
            return (
              <label
                key={st.id}
                className={$(
                  "p-space-150 rounded-control border transition-colors cursor-pointer flex flex-col justify-between min-h-space-1000",
                  "  focus-within:ring-focus",
                  checked
                    ? "bg-hover border-accent-line text-strong"
                    : "bg-surface border-line text-default hover:border-line-strong"
                )}
              >
                <div className="flex items-center justify-between gap-space-050">
                  <span className="text-caption font-semibold">{st.text}</span>
                  <input type="checkbox" checked={checked} onChange={() => toggleChecklistStep(st.id)} className="w-icon h-icon accent-focus flex-shrink-0" />
                </div>
                <span className="text-caption text-muted mt-space-050">{st.sub}</span>
              </label>
            )
          })}
        </div>
      </details>

      {/* Contextual Scenarios List */}
      <section className="space-y-space-300">
        {CONTEXT_SCENARIOS.map((sc) => (
          <div
            key={sc.id}
            id={sc.id}
            className="p-space-300 rounded-card bg-surface border border-line hover:border-line-strong transition-colors space-y-space-200 scroll-mt-space-1000"
          >
            <div className="flex flex-col s:flex-row s:items-center justify-between gap-space-150 border-b border-line pb-space-200">
              <div className="flex items-start gap-space-150">
                <div className="w-brand h-brand rounded-control bg-accent-surface border border-accent-line flex items-center justify-center text-accent flex-shrink-0 mt-space-025">
                  <span className={`${sc.icon} text-subheading`} aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-reading s:text-reading font-bold text-strong tracking-tight mt-space-025">
                    {sc.problem}
                  </h2>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-space-100 flex-shrink-0">
                <span className="text-body text-default">
                  {sc.toolName}
                </span>

                {sc.isInternal ? (
                  <Link
                    to={sc.internalUrl}
                    className="inline-flex items-center gap-space-075 px-space-150 py-space-075 rounded-control bg-accent-surface border border-accent-line text-caption font-medium text-accent hover:bg-accent-active transition-colors cursor-pointer"
                  >
                    <span>打开 NewsHub</span>
                    <span className="i-ph:arrow-right-bold text-caption" aria-hidden="true" />
                  </Link>
                ) : (
                  <a
                    href={sc.cwsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-space-075 px-space-150 py-space-075 rounded-control bg-accent-surface border border-accent-line text-caption font-medium text-accent hover:bg-accent-active transition-colors cursor-pointer"
                  >
                    <span>前往 Chrome 应用商店</span>
                    <span className="i-ph:arrow-square-out-duotone text-caption" aria-hidden="true" />
                  </a>
                )}
              </div>
            </div>

            {/* Action Steps */}
            <div className="space-y-space-150 pt-space-050">
              <div className="text-body text-muted">使用步骤</div>
              <ol className="space-y-space-100 list-decimal pl-space-250 text-reading s:text-body leading-prose text-default">
                {sc.steps.map(st => (
                  <li
                    key={st}
                    className="pl-space-050 leading-prose"
                  >
                    {st}
                  </li>
                ))}
              </ol>
              <div className="text-caption text-muted pt-space-050">
                {sc.note}
              </div>
            </div>
          </div>
        ))}
      </section>

      {/* Footer Navigation CTA */}
      <section className="p-space-300 rounded-card bg-surface border border-line flex flex-col xs:flex-row items-center justify-between gap-space-200 text-center xs:text-left">
        <div>
          <h2 className="text-reading font-semibold text-strong">找到适合你当前阅读情境的工具了吗？</h2>
          <p className="text-caption text-muted mt-space-025">
            可随时前往扩展清单查看完整分工说明与对应 Chrome Web Store 安装入口。
          </p>
        </div>

        <div className="flex items-center gap-space-150 flex-shrink-0">
          <Link
            to="/selah/extensions"
            className="inline-flex items-center gap-space-075 px-space-200 py-space-100 rounded-control bg-accent-surface border border-accent-line text-caption font-medium text-accent hover:bg-accent-active transition-colors cursor-pointer"
          >
            <span>浏览扩展清单</span>
            <span className="i-ph:arrow-right-bold text-caption" aria-hidden="true" />
          </Link>
        </div>
      </section>
    </div>
  )
}
