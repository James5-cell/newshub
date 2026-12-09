import { safeStorage } from "@shared/storage"
import { sanitizeHttpUrl } from "@shared/url"
import { Link, useLocation } from "@tanstack/react-router"
import { useQuery } from "@tanstack/react-query"
import { useMascotVisibility } from "~/hooks/useMascotVisibility"

function getAvatarUrl(raw?: string): string | undefined {
  const safe = sanitizeHttpUrl(raw)
  if (!safe) return undefined
  try {
    const url = new URL(safe)
    url.searchParams.set("s", "24")
    return url.href
  } catch {
    return safe
  }
}

export function Menu() {
  const { loggedIn, login, logout, userInfo, enableLogin } = useLogin()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const [shown, show] = useState(false)
  const { toggle: toggleSearch } = useSearchBar()
  const location = useLocation()
  const isSelah = location.pathname.startsWith("/selah")
  const [mascotHidden, setMascotHidden] = useMascotVisibility()

  return (
    <span
      className="relative"
      onKeyDown={event => {
        if (event.key === "Escape" && shown) {
          show(false)
          triggerRef.current?.focus()
        }
      }}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) show(false)
      }}
    >
      <button ref={triggerRef} type="button" className="flex items-center justify-center w-11 h-11 rounded-lg hover:bg-white/5" aria-label="打开菜单" aria-expanded={shown} aria-controls="dropdown-menu" onClick={() => show(value => !value)}>
        {
          enableLogin && loggedIn && getAvatarUrl(userInfo.avatar)
            ? (
                <img
                  src={getAvatarUrl(userInfo.avatar)}
                  alt=""
                  className="h-6 w-6 rounded-full object-cover ring-1 ring-white/10 transition-all duration-200 hover:ring-white/25"
                />
              )
            : (
                <svg
                  aria-hidden="true"
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="text-white/70 hover:text-white transition-colors cursor-pointer"
                >
                  <circle cx="12" cy="8" r="4"/>
                  <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/>
                </svg>
              )
        }
      </button>
      {shown && (
        <div className="absolute right-0 top-full z-99 pt-1">
          <div
            id="dropdown-menu"
            className={$([
              "rounded-lg overflow-x-hidden overflow-y-auto overscroll-contain",
              "bg-[#1A1A1A]",
              "border border-white/[0.08]",
              "shadow-2xl shadow-black/80",
            ])}
          >
            {/* Section: Account */}
            <ul className="p-1.5 list-none m-0">
              {enableLogin && (loggedIn
                ? (
                    <li><button type="button" className="flex items-center gap-2.5 w-full text-left" onClick={() => { logout(); show(false) }}>
                      <span className="i-ph:sign-out-duotone inline-block op-50" aria-hidden="true" />
                      <span>退出登录</span>
                    </button></li>
                  )
                : (
                    <li><button type="button" className="flex items-center gap-2.5 w-full text-left" onClick={() => { login(); show(false) }}>
                      <span className="i-ph:github-logo-duotone inline-block op-50" aria-hidden="true" />
                      <span>GitHub 账号登录</span>
                    </button></li>
                  ))}
              <AdminMenuEntry loggedIn={loggedIn} onSelect={() => show(false)} />
            </ul>

            {/* Section: Mobile Navigation Links */}
            <div className="p-1.5 md:hidden border-t border-white/[0.06] pt-1.5 mt-1">
              {isSelah ? (
                <>
                  <div className="px-2 py-1 text-[10px] font-mono text-neutral-400 uppercase tracking-wider">
                    Selah 阅读工具
                  </div>
                  <ul className="space-y-0.5 list-none m-0 p-0">
                    <li>
                      <Link to="/selah" className="flex items-center gap-2.5 w-full" onClick={() => show(false)}>
                        <span className="i-ph:compass-duotone inline-block text-red-400" aria-hidden="true" />
                        <span>概览</span>
                      </Link>
                    </li>
                    <li>
                      <Link to="/selah/extensions" className="flex items-center gap-2.5 w-full" onClick={() => show(false)}>
                        <span className="i-ph:squares-four-duotone inline-block text-red-400" aria-hidden="true" />
                        <span>全部工具</span>
                      </Link>
                    </li>
                    <li>
                      <Link to="/selah/guide" className="flex items-center gap-2.5 w-full" onClick={() => show(false)}>
                        <span className="i-ph:book-open-duotone inline-block text-red-400" aria-hidden="true" />
                        <span>使用指南</span>
                      </Link>
                    </li>
                  </ul>
                </>
              ) : (
                <ul className="space-y-0.5 list-none m-0 p-0">
                  <li>
                    <Link
                      to="/c/$column"
                      params={{ column: "focus" }}
                      className="flex items-center gap-2.5 w-full"
                      onClick={() => show(false)}
                    >
                      <span className="i-ph:star-duotone inline-block op-50" aria-hidden="true" />
                      <span>关注</span>
                    </Link>
                  </li>
                  <li><button
                    type="button"
                    className="flex items-center gap-2.5 w-full text-left"
                    onClick={() => {
                      triggerRef.current?.focus()
                      toggleSearch()
                      show(false)
                    }}
                  >
                    <span className="i-ph:magnifying-glass-duotone inline-block op-50" aria-hidden="true" />
                    <span>搜索</span>
                  </button></li>
                </ul>
              )}
            </div>

            {/* Divider */}
            <div className="border-t border-white/[0.06] mx-2" />

            {/* Section: External & Info links */}
            <div className="p-1.5 space-y-0.5">
              <button
                type="button"
                onClick={() => setMascotHidden(!mascotHidden)}
                className="w-full flex items-center gap-3 px-4 py-2 text-sm text-white/70 hover:text-white hover:bg-white/5 transition-colors rounded-md text-left"
              >
                <span className="i-ph:smiley-duotone text-base" aria-hidden="true" />
                {mascotHidden ? "显示桌宠" : "隐藏桌宠"}
              </button>
              <Link
                to="/selah"
                className="flex items-center justify-between px-3 py-2 text-sm text-red-300 bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 rounded-md transition-all cursor-pointer font-medium"
                onClick={() => show(false)}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="i-ph:circles-three-plus-duotone text-base text-red-400" aria-hidden="true" />
                  <span>Selah System</span>
                </div>
                <span className="shrink-0 text-[10px] font-mono px-1.5 py-0.2 rounded bg-red-500/20 text-red-300">
                  套件
                </span>
              </Link>
              <Link
                to="/about"
                className="flex items-center gap-3 px-4 py-2 text-sm text-white/70 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
                onClick={() => show(false)}
              >
                <span className="i-ph:info-duotone text-base" aria-hidden="true" />
                关于 NewsHub
              </Link>
              <a
                href="/llms.txt"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 px-4 py-2 text-sm text-white/70 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
              >
                <span className="i-ph:robot-duotone text-base" aria-hidden="true" />
                llms.txt (GEO)
              </a>
              <a
                href="https://postsoma-2050.website/"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 px-4 py-2 text-sm text-white/70 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
              >
                <svg
                  aria-hidden="true"
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect x="3" y="3" width="18" height="18" rx="2"/>
                  <path d="M9 3v18M3 9h6M3 15h6"/>
                </svg>
                postsoma-2050
              </a>
            </div>
          </div>
        </div>
      )}
    </span>
  )
}

function AdminMenuEntry({ loggedIn, onSelect }: { loggedIn: boolean, onSelect: () => void }) {
  const jwt = safeParseString(safeStorage.getItem("jwt"))
  const { data } = useQuery({
    queryKey: ["admin-check"],
    queryFn: async () => {
      const res: { isAdmin: boolean } = await myFetch("/admin/check", {
        headers: jwt ? { Authorization: `Bearer ${jwt}` } : {},
      })
      return res
    },
    enabled: loggedIn,
    staleTime: 1000 * 60 * 5,
    retry: false,
  })

  if (!data?.isAdmin) return null

  return (
    <li>
      <Link to="/admin" className="flex items-center gap-2.5 w-full" onClick={onSelect}>
        <span className="i-ph:gear-six-duotone inline-block op-50" aria-hidden="true" />
        <span>管理来源</span>
      </Link>
    </li>
  )
}
