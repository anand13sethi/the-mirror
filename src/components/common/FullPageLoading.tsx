import { LoadingState } from '@/components/common/LoadingState'

/** Full-page placeholder while the app decides where a visitor belongs. */
export function FullPageLoading() {
  return (
    <div className="grid min-h-dvh place-items-center p-6">
      <LoadingState className="w-full max-w-sm" />
    </div>
  )
}
