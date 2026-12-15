import type { ReactNode } from 'react'
import { OfflineBanner } from '@/components/common/OfflineBanner'
import { BrandLockup } from '@/components/layout/BrandMark'
import { BRAND } from '@/components/layout/brand'

/** Full-page centred layout (brand header + content) for pages outside the app shell. */
export function CenteredPage({ children }: { children: ReactNode }) {
  return (
    <main id="main" className="grid min-h-dvh place-items-center px-5 py-10">
      <div className="grid w-full max-w-[400px] justify-items-center gap-7">
        <div className="grid justify-items-center gap-2 text-center">
          <BrandLockup markClassName="size-8" className="[&>span:last-child]:text-[26px]" />
          <p className="subtitle">{BRAND.tagline}</p>
        </div>
        <div className="grid w-full justify-items-center">
          <OfflineBanner className="w-full" bannerClassName="mb-6" />
          {children}
        </div>
      </div>
    </main>
  )
}
