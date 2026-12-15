import { GhostConsole } from '@/features/ghost'

// Behind RequireAdmin in the router. This route is in no navigation and has no title on purpose.
export function Component() {
  return <GhostConsole />
}
