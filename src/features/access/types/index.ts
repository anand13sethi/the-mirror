/**
 * What the signed-in person may do, as the database says it. Both flags come from the database
 * (`is_member()` and `is_admin()`), never from user metadata.
 */
export type Access = {
  /** A row exists in `memberships` for the caller: they are in the group. */
  isMember: boolean
  /** A row exists in `app_admins` for the caller: they are the Ghost. Never also a member. */
  isAdmin: boolean
}
