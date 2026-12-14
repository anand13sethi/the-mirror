import { useEffect, useRef } from 'react'
import { Outlet, ScrollRestoration, useLocation } from 'react-router'
import { OfflineBanner } from '@/components/common/OfflineBanner'
import { PageContainer } from '@/components/layout/PageContainer'
import { Topbar } from '@/components/layout/Topbar'
import { BottomNav } from '@/components/navigation/BottomNav'
import { Sidebar } from '@/components/navigation/Sidebar'

/** Layout route for the signed-in app: sidebar, topbar, content, and the phone bottom nav. */
export function AppShell() {
  const mainRef = useRef<HTMLElement>(null)
  const { pathname } = useLocation()
  const isFirstRender = useRef(true)

  // After a client-side navigation, move focus to the new page's heading (or <main>), so
  // keyboard and screen-reader users land on the new content. Not on the initial load.
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false
      return
    }
    const main = mainRef.current
    const target = main?.querySelector<HTMLElement>('h1') ?? main
    if (target) {
      target.tabIndex = -1
      target.focus({ preventScroll: true })
    }
  }, [pathname])

  return (
    <div className="min-h-dvh sm:grid sm:grid-cols-[var(--sidebar-width-sm)_minmax(0,1fr)] md:grid-cols-[var(--sidebar-width)_minmax(0,1fr)]">
      <a
        href="#main"
        className="sr-only rounded-lg bg-card px-4 py-2 font-bold shadow-modal outline-offset-2 outline-ring focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-(--z-toast) focus:px-4 focus:py-2 focus-visible:outline-2 focus-visible:outline-solid"
      >
        Skip to content
      </a>
      <Sidebar />
      <div className="min-w-0">
        <Topbar />
        {/* Between the topbar and the page. Takes no space while online. */}
        <OfflineBanner
          className="mx-auto max-w-(--content-max-width) px-[15px] sm:px-[clamp(18px,4vw,48px)]"
          bannerClassName="mt-3"
        />
        <main id="main" ref={mainRef} tabIndex={-1}>
          <PageContainer>
            <Outlet />
          </PageContainer>
        </main>
      </div>
      <BottomNav />
      <ScrollRestoration />
    </div>
  )
}
