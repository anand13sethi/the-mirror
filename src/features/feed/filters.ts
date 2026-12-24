import { isShowingOffCategory, isUpdateCategory } from './labels'
import { NO_FILTERS, type CategoryFilter, type FeedFilters } from './types'

/** The personal-best wall: Updates in the `personal_best` category, from everyone. */
export const PERSONAL_BESTS: CategoryFilter = { type: 'update', category: 'personal_best' }

/** Whether any filter is on. An unfiltered feed is the one kept on the device. */
export function isFiltered(filters: FeedFilters): boolean {
  return filters.category !== null || filters.authorId !== null || filters.search.trim() !== ''
}

/** The filters with the search trimmed, so the same words always make the same request and key. */
export function normalizeFilters(filters: FeedFilters): FeedFilters {
  return isFiltered(filters) ? { ...filters, search: filters.search.trim() } : NO_FILTERS
}

export function isPersonalBests(category: CategoryFilter | null): boolean {
  return category?.type === 'update' && category.category === 'personal_best'
}

/** A category as one string for a select: `update:workout`, `showing_off:hair`, `poll`, `checkin`. */
export function categoryValue(category: CategoryFilter | null): string {
  if (category === null) return ''
  return category.type === 'poll' || category.type === 'checkin'
    ? category.type
    : `${category.type}:${category.category}`
}

/** The reverse of `categoryValue`. Anything unknown means no category. */
export function parseCategory(value: string): CategoryFilter | null {
  if (value === 'poll' || value === 'checkin') return { type: value }
  const [type, category = ''] = value.split(':')
  if (type === 'update' && isUpdateCategory(category)) return { type, category }
  if (type === 'showing_off' && isShowingOffCategory(category)) return { type, category }
  return null
}

/** Escapes the characters `like` treats as wildcards, so a search for "50%" finds "50%". */
export function likePattern(search: string): string {
  return `%${search.trim().replace(/[\\%_]/g, (character) => `\\${character}`)}%`
}
