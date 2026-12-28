import { Link, Outlet, createLazyFileRoute, useLocation } from "@tanstack/react-router"

export const Route = createLazyFileRoute("/selah")({
  component: SelahLayout,
})

function SelahLayout() {
  const location = useLocation()
  const currentPath = location.pathname

  const navItems = [
    { label: "概览", to: "/selah" as const, pathMatch: (p: string) => p === "/selah" || p === "/selah/" },
    { label: "全部工具", to: "/selah/extensions" as const, pathMatch: (p: string) => p.startsWith("/selah/extensions") },
    { label: "使用指南", to: "/selah/guide" as const, pathMatch: (p: string) => p.startsWith("/selah/guide") },
  ]

  return (
    <div className="reader-document py-space-200 s:py-space-400 space-y-space-400">
      {/* Product Container Header in Page Body */}
      <section className="space-y-space-250 border-b border-line">
        <div className="flex flex-col xs:flex-row xs:items-end justify-between gap-space-200">
          {/* Selah Product Brand Title */}
          <div className="space-y-space-100">
            <Link to="/selah" className="text-subheading font-semibold text-strong inline-flex items-center gap-space-100">
              <span className="i-ph:circles-three-plus-duotone text-accent text-subheading" aria-hidden="true" />
              Selah 阅读工具
            </Link>
          </div>
        </div>

        {/* Selah Internal Page Tab Navigation Bar */}
        <nav aria-label="Selah Hub 页内导航" className="flex items-center gap-space-100 border-b border-transparent overflow-x-auto">
          {navItems.map((item) => {
            const active = item.pathMatch(currentPath)
            return (
              <Link
                key={item.label}
                to={item.to}
                aria-current={active ? "page" : undefined}
                className={$(
                  "px-space-150 py-space-100 text-body font-medium transition-colors relative cursor-pointer flex-shrink-0",
                  " rounded-small",
                  active
                    ? "text-strong font-semibold after:(content-[''] absolute -bottom-divider left-space-0 right-space-0 h-focus bg-accent)"
                    : "text-muted hover:text-default"
                )}
              >
                {item.label}
              </Link>
            )
          })}
        </nav>
      </section>

      {/* Main Content Area */}
      <div id="selah-main-content">
        <Outlet />
      </div>
    </div>
  )
}
