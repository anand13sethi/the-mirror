import { z } from 'zod'

export const COMMENT_MAX_LENGTH = 500

/** A comment is 1 to 500 characters after trimming. Length counts characters, as the database does. */
export const commentSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, 'Write a comment first.')
    .refine((value) => [...value].length <= COMMENT_MAX_LENGTH, {
      message: `Use ${COMMENT_MAX_LENGTH} characters or fewer.`,
    }),
})

export type CommentValues = z.input<typeof commentSchema>
export type CommentOutput = z.output<typeof commentSchema>
