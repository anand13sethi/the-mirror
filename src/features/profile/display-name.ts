import { z } from 'zod'

export const DISPLAY_NAME_MAX = 40

// The same characters that `public.clean_text` trims in the database (see the core schema
// migration): spaces, tabs, line breaks, Unicode spaces and invisible marks, at both ends.
const EDGE_CHARACTERS =
  /^[\s\u00a0\u00ad\u1680\u180e\u2000-\u200f\u2028-\u202f\u205f-\u2064\u2066-\u206f\u3000\ufeff]+|[\s\u00a0\u00ad\u1680\u180e\u2000-\u200f\u2028-\u202f\u205f-\u2064\u2066-\u206f\u3000\ufeff]+$/g

/** Trims the same characters the database trims, so the saved value passes its check. */
export function cleanDisplayName(value: string): string {
  return value.replace(EDGE_CHARACTERS, '')
}

/** 1 to 40 characters after trimming. Characters are counted as the database counts them. */
export const displayNameSchema = z.object({
  displayName: z
    .string()
    .transform(cleanDisplayName)
    .pipe(
      z
        .string()
        .min(1, 'Enter a display name.')
        .refine(
          (value) => [...value].length <= DISPLAY_NAME_MAX,
          `Use ${DISPLAY_NAME_MAX} characters or fewer.`,
        ),
    ),
})

export type DisplayNameValues = z.input<typeof displayNameSchema>
export type DisplayNameOutput = z.output<typeof displayNameSchema>
