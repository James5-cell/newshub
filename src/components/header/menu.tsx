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
      <button ref={triggerRef} type="button" className="flex items-center justify-center w-control h-control rounded-control hover:bg-hover" aria-label="打开菜单" aria-expanded={shown} aria-controls="dropdown-menu" onClick={() => show(value => !value)}>
        {
          enableLogin && loggedIn && getAvatarUrl(userInfo.avatar)
            ? (
                <img
                  src={getAvatarUrl(userInfo.avatar)}
                  alt=""
                  className="h-icon-lg w-icon-lg rounded-full object-cover ring-divider ring-line transition-colors duration-200 hover:ring-line"
                />
              )
            : (
                <svg
                  aria-hidden="true"
                  width="24"
                  height="24"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="size-icon-md text-muted hover:text-strong transition-colors cursor-pointer"
                >
                  <circle cx="12" cy="8" r="4"/>
                  <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7"/>
                </svg>
              )
        }
      </button>
      {shown && (
        <div className="absolute right-space-0 top-full z-menu pt-space-050">
          <div
            id="dropdown-menu"
            className={$([
              "rounded-card overflow-x-hidden overflow-y-auto overscroll-contain",
              "bg-overlay",
              "border border-line",
              "shadow-overlay",
            ])}
          >
            {/* Section: Account */}
            <ul className="p-space-075 list-none m-space-0">
              {enableLogin && (loggedIn
                ? (
                    <li><button type="button" className="flex items-center gap-space-100 w-full text-left" onClick={() => { logout(); show(false) }}>
                      <span className="i-ph:sign-out-duotone inline-block op-50" aria-hidden="true" />
                      <span>退出登录</span>
                    </button></li>
                  )
                : (
                    <li><button type="button" className="flex items-center gap-space-100 w-full text-left" onClick={() => { login(); show(false) }}>
                      <span className="i-ph:github-logo-duotone inline-block op-50" aria-hidden="true" />
                      <span>GitHub 账号登录</span>
                    </button></li>
                  ))}
              <AdminMenuEntry loggedIn={loggedIn} onSelect={() => show(false)} />
            </ul>

            {/* Section: Mobile Navigation Links */}
            <div className="p-space-075 s:hidden border-t border-line pt-space-075 mt-space-050">
              {isSelah ? (
                <>
                  <div className="px-space-100 py-space-050 text-caption font-mono text-muted uppercase tracking-label">
                    Selah 阅读工具
                  </div>
                  <ul className="space-y-space-025 list-none m-space-0 p-space-0">
                    <li>
                      <Link to="/selah" className="flex items-center gap-space-100 w-full" onClick={() => show(false)}>
                        <span className="i-ph:compass-duotone inline-block text-accent" aria-hidden="true" />
                        <span>概览</span>
                      </Link>
                    </li>
                    <li>
                      <Link to="/selah/extensions" className="flex items-center gap-space-100 w-full" onClick={() => show(false)}>
                        <span className="i-ph:squares-four-duotone inline-block text-accent" aria-hidden="true" />
                        <span>全部工具</span>
                      </Link>
                    </li>
                    <li>
                      <Link to="/selah/guide" className="flex items-center gap-space-100 w-full" onClick={() => show(false)}>
                        <span className="i-ph:book-open-duotone inline-block text-accent" aria-hidden="true" />
                        <span>使用指南</span>
                      </Link>
                    </li>
                  </ul>
                </>
              ) : (
                <ul className="space-y-space-025 list-none m-space-0 p-space-0">
                  <li>
                    <Link
                      to="/c/$column"
                      params={{ column: "focus" }}
                      className="flex items-center gap-space-100 w-full"
                      onClick={() => show(false)}
                    >
                      <span className="i-ph:star-duotone inline-block op-50" aria-hidden="true" />
                      <span>关注</span>
                    </Link>
                  </li>
                  <li><button
                    type="button"
                    className="flex items-center gap-space-100 w-full text-left"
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
            <div className="border-t border-line mx-space-100" />

            {/* Section: External & Info links */}
            <div className="p-space-075 space-y-space-025">
              <button
                type="button"
                onClick={() => setMascotHidden(!mascotHidden)}
                className="w-full flex items-center gap-space-150 px-space-200 py-space-100 text-body text-muted hover:text-strong hover:bg-hover transition-colors rounded-control text-left"
              >
                <span className="i-ph:smiley-duotone text-reading" aria-hidden="true" />
                {mascotHidden ? "显示桌宠" : "隐藏桌宠"}
              </button>
              <Link
                to="/selah"
                className="flex items-center justify-between px-space-150 py-space-100 text-body text-accent bg-accent-surface hover:bg-accent-active border border-accent-line rounded-control transition-colors cursor-pointer font-medium"
                onClick={() => show(false)}
              >
                <div className="flex min-w-0 items-center gap-space-100">
                  <span className="i-ph:circles-three-plus-duotone text-reading text-accent" aria-hidden="true" />
                  <span>Selah System</span>
                </div>
                <span className="shrink-0 text-caption font-mono px-space-075 py-space-025 rounded-small bg-accent-surface text-accent">
                  套件
                </span>
              </Link>
              <Link
                to="/about"
                className="flex items-center gap-space-150 px-space-200 py-space-100 text-body text-muted hover:text-strong hover:bg-hover transition-colors cursor-pointer"
                onClick={() => show(false)}
              >
                <span className="i-ph:info-duotone text-reading" aria-hidden="true" />
                关于 NewsHub
              </Link>
              <a
                href="/llms.txt"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-space-150 px-space-200 py-space-100 text-body text-muted hover:text-strong hover:bg-hover transition-colors cursor-pointer"
              >
                <span className="i-ph:robot-duotone text-reading" aria-hidden="true" />
                llms.txt (GEO)
              </a>
              <a
                href="https://postsoma-2050.website/"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-space-150 px-space-200 py-space-100 text-body text-muted hover:text-strong hover:bg-hover transition-colors cursor-pointer"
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
      <Link to="/admin" className="flex items-center gap-space-100 w-full" onClick={onSelect}>
        <span className="i-ph:gear-six-duotone inline-block op-50" aria-hidden="true" />
        <span>管理来源</span>
      </Link>
    </li>
  )
}
