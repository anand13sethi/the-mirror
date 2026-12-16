import { describe, expect, it } from 'vitest'
import { composerSchema, POST_BODY_MAX_LENGTH } from './form-schema'
import { PHOTO_PICK_MAX_BYTES } from './photo'

const jpeg = () => new File(['x'], 'a.jpg', { type: 'image/jpeg' })

const base = {
  kind: 'update' as const,
  updateCategory: 'general',
  showingOffCategory: '',
  body: 'Went for a walk',
  photo: null,
}

/** The messages for each field, after checking `values`. */
function issuesFor(values: Record<string, unknown>) {
  const result = composerSchema.safeParse(values)
  if (result.success) return {}
  const issues: Record<string, string> = {}
  for (const issue of result.error.issues) {
    issues[String(issue.path[0] ?? '')] ??= issue.message
  }
  return issues
}

describe('composerSchema: Update', () => {
  it('accepts text alone, a photo alone, or both', () => {
    expect(composerSchema.safeParse(base).success).toBe(true)
    expect(composerSchema.safeParse({ ...base, body: '', photo: jpeg() }).success).toBe(true)
    expect(composerSchema.safeParse({ ...base, photo: jpeg() }).success).toBe(true)
  })

  it('needs text or a photo', () => {
    expect(issuesFor({ ...base, body: '' })).toEqual({ body: 'Add some text or a photo.' })
  })

  it('treats a body of only spaces as no text', () => {
    expect(issuesFor({ ...base, body: '   ' })).toEqual({ body: 'Add some text or a photo.' })
  })

  it('needs a category from the list', () => {
    expect(issuesFor({ ...base, updateCategory: '' })).toEqual({
      updateCategory: 'Choose a category.',
    })
    expect(issuesFor({ ...base, updateCategory: 'challenge' })).toEqual({
      updateCategory: 'Choose a category.',
    })
  })

  it('does not offer group challenges as a category', () => {
    expect(issuesFor({ ...base, updateCategory: 'challenge' })).toHaveProperty('updateCategory')
  })

  it('counts body length in characters, so an emoji is one character', () => {
    const atLimit = '🔥'.repeat(POST_BODY_MAX_LENGTH)
    expect(composerSchema.safeParse({ ...base, body: atLimit }).success).toBe(true)
    expect(issuesFor({ ...base, body: `${atLimit}🔥` })).toEqual({
      body: 'Use 1000 characters or fewer.',
    })
  })
})

describe('composerSchema: Showing Off', () => {
  const showingOff = {
    kind: 'showing_off' as const,
    updateCategory: '',
    showingOffCategory: 'outfit',
    body: '',
    photo: jpeg(),
  }

  it('needs a photo, and a caption is optional', () => {
    expect(composerSchema.safeParse(showingOff).success).toBe(true)
    expect(issuesFor({ ...showingOff, photo: null })).toEqual({
      photo: 'Showing Off posts need a photo.',
    })
  })

  it('needs a Showing Off category, not an Update one', () => {
    expect(issuesFor({ ...showingOff, showingOffCategory: '' })).toEqual({
      showingOffCategory: 'Choose a category.',
    })
    expect(issuesFor({ ...showingOff, showingOffCategory: 'workout' })).toEqual({
      showingOffCategory: 'Choose a category.',
    })
  })
})

describe('composerSchema: photos', () => {
  it.each(['image/gif', 'image/heic', 'application/pdf', ''])('rejects the type %j', (type) => {
    const file = new File(['x'], 'a', { type })
    expect(issuesFor({ ...base, photo: file })).toEqual({
      photo: 'Use a JPEG, PNG or WebP photo.',
    })
  })

  it.each(['image/jpeg', 'image/png', 'image/webp'])('accepts %s', (type) => {
    const file = new File(['x'], 'a', { type })
    expect(composerSchema.safeParse({ ...base, photo: file }).success).toBe(true)
  })

  it('rejects a photo over 25 MB and accepts one exactly at the limit', () => {
    const over = new File([new Uint8Array(PHOTO_PICK_MAX_BYTES + 1)], 'big.jpg', {
      type: 'image/jpeg',
    })
    const atLimit = new File([new Uint8Array(PHOTO_PICK_MAX_BYTES)], 'ok.jpg', {
      type: 'image/jpeg',
    })
    expect(issuesFor({ ...base, photo: over })).toEqual({
      photo: 'That photo is over 25 MB. Choose a smaller one.',
    })
    expect(composerSchema.safeParse({ ...base, photo: atLimit }).success).toBe(true)
  })
})
