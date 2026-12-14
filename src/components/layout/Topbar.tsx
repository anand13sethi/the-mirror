import { PLACEHOLDER_USER } from '@/lib/placeholder-user'
import { useRouteTitle } from '@/components/layout/use-route-title'
import { Avatar } from '@/components/ui/avatar'

export function Topbar() {
  const title = useRouteTitle()
  return (
    <header className="sticky top-0 z-(--z-topbar) flex h-(--topbar-height-mobile) items-center justify-between border-b border-border bg-card/78 px-[17px] backdrop-blur-md sm:h-(--topbar-height) sm:px-[clamp(18px,4vw,48px)]">
      <p className="text-[13px] text-muted-foreground">
        {title ? `Your corner of the internet / ${title}` : 'Your corner of the internet'}
      </p>
      <Avatar name={PLACEHOLDER_USER.name} tone="indigo" />
    </header>
  )
}
