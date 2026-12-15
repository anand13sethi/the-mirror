/**
 * The member's own profile row. Only the display name is ever edited here; the join date is read-only. Email and
 * private account details are never part of this type.
 */
export type Profile = {
  id: string
  displayName: string
  /** When the person joined the group (ISO timestamp), or null for anyone who is not a member. */
  memberSince: string | null
}
