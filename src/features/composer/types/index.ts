import type { ShowingOffCategory, UpdateCategory } from '@/features/feed'

/** The two kinds of post a person can make here. Check-ins are made by the database, never here. */
export type ComposerKind = 'update' | 'showing_off'

/** What the composer hands to the service. The category has already been checked. */
export type NewPost =
  | {
      kind: 'update'
      authorId: string
      updateCategory: UpdateCategory
      /** Trimmed. Empty only when there is a photo. */
      body: string
      photo: File | null
    }
  | {
      kind: 'showing_off'
      authorId: string
      showingOffCategory: ShowingOffCategory
      /** Trimmed. An optional caption. */
      body: string
      /** Required for Showing Off. */
      photo: File
    }

/** What the poll form hands to the service: trimmed, with no blank options. */
export type NewPoll = {
  question: string
  /** Two to four, each different from the others ignoring case. */
  options: string[]
}
