// Public entry of the Ghost's console (/ghost). Only the Ghost sees it: the route guard and the
// database decide who may read or change anything. The console never shows an email.
export { GhostConsole } from './components/GhostConsole'
export { GhostServiceContext } from './hooks/ghost-service-context'
export { ghostKeys } from './hooks/use-ghost'
export type { GhostService } from './services'
export type { GhostAction, GhostMember, GhostWaitingAccount, PostKind, RecentPost } from './types'
