import type { FeedPost, ShowingOffCategory, UpdateCategory } from './types'

export const UPDATE_CATEGORY_LABELS: Record<UpdateCategory, string> = {
  general: 'General update',
  workout: 'Workout',
  walking: 'Walking / steps',
  meal: 'Meal / nutrition',
  personal_best: 'Personal best',
}

export const SHOWING_OFF_CATEGORY_LABELS: Record<ShowingOffCategory, string> = {
  face_skin: 'Face & Skin',
  hair: 'Hair',
  lifestyle_presentation: 'Lifestyle & Presentation',
  outfit: 'Outfit / Wardrobe',
  grooming: 'Grooming / Style',
}

export const CHECKIN_LABEL = 'Daily check-in'
export const POLL_LABEL = 'Poll'
export const RECAP_LABEL = 'Weekly recap'
/** Who a recap is "from": it belongs to the group, so no member is named. */
export const RECAP_AUTHOR = 'The Mirror'

export function isUpdateCategory(value: string): value is UpdateCategory {
  return Object.hasOwn(UPDATE_CATEGORY_LABELS, value)
}

export function isShowingOffCategory(value: string): value is ShowingOffCategory {
  return Object.hasOwn(SHOWING_OFF_CATEGORY_LABELS, value)
}

/** The label shown on a post: its category, or the kind when there is no category. */
export function postCategoryLabel(
  post: Pick<FeedPost, 'kind' | 'updateCategory' | 'showingOffCategory'>,
): string {
  if (post.kind === 'checkin') return CHECKIN_LABEL
  if (post.kind === 'poll') return POLL_LABEL
  if (post.kind === 'recap') return RECAP_LABEL
  if (post.kind === 'showing_off') {
    return post.showingOffCategory
      ? SHOWING_OFF_CATEGORY_LABELS[post.showingOffCategory]
      : 'Showing Off'
  }
  return post.updateCategory ? UPDATE_CATEGORY_LABELS[post.updateCategory] : 'Update'
}

/** The name shown for a post's author. A recap belongs to the group; a removed profile has no name. */
export function postAuthorLabel(post: Pick<FeedPost, 'kind' | 'authorName'>): string {
  if (post.kind === 'recap') return RECAP_AUTHOR
  return post.authorName ?? 'Former member'
}

/** How long a member can change the text of their post (the database enforces the same limit). */
export const POST_EDIT_WINDOW_MS = 10 * 60_000

/** Whether the author can still edit this post's text: an editable kind, inside the window. */
export function isEditable(
  post: Pick<FeedPost, 'kind' | 'createdAt'>,
  now: number = Date.now(),
): boolean {
  if (post.kind !== 'update' && post.kind !== 'showing_off' && post.kind !== 'poll') return false
  return now - new Date(post.createdAt).getTime() < POST_EDIT_WINDOW_MS
}
