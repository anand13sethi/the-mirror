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
  if (post.kind === 'showing_off') {
    return post.showingOffCategory
      ? SHOWING_OFF_CATEGORY_LABELS[post.showingOffCategory]
      : 'Showing Off'
  }
  return post.updateCategory ? UPDATE_CATEGORY_LABELS[post.updateCategory] : 'Update'
}
