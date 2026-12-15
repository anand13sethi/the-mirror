/**
 * The member's own profile row. Only the display name is ever read or edited here. Email and
 * private account details are never part of this type.
 */
export type Profile = {
  id: string
  displayName: string
}
