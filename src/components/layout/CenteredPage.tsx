import type { ReactNode } from 'react'
import { OfflineBanner } from '@/components/common/OfflineBanner'
import { BrandMark } from '@/components/layout/BrandMark'
import { BRAND } from '@/components/layout/brand'

/** Full-page centred layout (brand header + content) for pages outside the app shell. */
export function CenteredPage({ children }: { children: ReactNode }) {
  return (
    <main id="main" className="grid min-h-dvh place-items-center px-[15px] py-10">
      <div className="grid w-full max-w-[400px] justify-items-center gap-6">
        <div className="grid justify-items-center gap-3 text-center">
          <BrandMark className="size-12" />
          <div>
            <div className="text-[13px] font-bold tracking-[0.08em]">{BRAND.name}</div>
            <div className="subtitle mt-0.5">{BRAND.tagline}</div>
          </div>
        </div>
        <div className="grid w-full justify-items-center">
          <OfflineBanner className="w-full" bannerClassName="mb-6" />
          {children}
        </div>
      </div>
    </main>
  )
}
