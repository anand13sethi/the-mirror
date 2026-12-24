// Public entry of the access feature: who may see the group. Membership and the Ghost role come
// from the database (`is_member()` / `is_admin()`), never from user metadata.
export { RequireAccess } from './components/RequireAccess'
export { RequireAdmin } from './components/RequireAdmin'
export { AccessServiceContext } from './hooks/access-service-context'
export { accessKeys, canEnter, useAccess, useGroupAccess } from './hooks/use-access'
export type { AccessService } from './services'
export type { Access } from './types'
