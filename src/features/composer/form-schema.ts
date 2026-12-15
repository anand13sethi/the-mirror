import { z } from 'zod'
import { isShowingOffCategory, isUpdateCategory } from '@/features/feed'
import { photoProblem } from './photo'

/** The database allows up to 1000 characters in a post body. Length counts characters, not bytes. */
export const POST_BODY_MAX_LENGTH = 1000

/**
 * One form for both kinds. The rules that depend on the kind are checked here, so the messages
 * sit on the right field and the submit button can rely on them.
 */
export const composerSchema = z
  .object({
    kind: z.enum(['update', 'showing_off']),
    updateCategory: z.string(),
    showingOffCategory: z.string(),
    body: z
      .string()
      .trim()
      .refine((value) => [...value].length <= POST_BODY_MAX_LENGTH, {
        message: `Use ${POST_BODY_MAX_LENGTH} characters or fewer.`,
      }),
    photo: z.custom<File | null>((value) => value === null || value instanceof File, {
      message: 'Choose a photo to upload.',
    }),
  })
  .superRefine((values, ctx) => {
    if (values.kind === 'update') {
      if (!isUpdateCategory(values.updateCategory)) {
        ctx.addIssue({ code: 'custom', path: ['updateCategory'], message: 'Choose a category.' })
      }
      if (values.body === '' && values.photo === null) {
        ctx.addIssue({
          code: 'custom',
          path: ['body'],
          message: 'Add some text or a photo.',
        })
      }
    } else {
      if (!isShowingOffCategory(values.showingOffCategory)) {
        ctx.addIssue({
          code: 'custom',
          path: ['showingOffCategory'],
          message: 'Choose a category.',
        })
      }
      if (values.photo === null) {
        ctx.addIssue({
          code: 'custom',
          path: ['photo'],
          message: 'Showing Off posts need a photo.',
        })
      }
    }
    if (values.photo) {
      const problem = photoProblem(values.photo)
      if (problem) ctx.addIssue({ code: 'custom', path: ['photo'], message: problem })
    }
  })

export type ComposerValues = z.input<typeof composerSchema>
export type ComposerOutput = z.output<typeof composerSchema>
