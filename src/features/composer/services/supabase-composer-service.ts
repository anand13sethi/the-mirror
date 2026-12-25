import { AppError, toAppError } from '@/lib/errors'
import { getSupabase, type AppSupabaseClient } from '@/lib/supabase/client'
import type { Database } from '@/lib/supabase/database.types'
import { PHOTO_EXTENSIONS, PHOTO_MAX_BYTES } from '../photo'
import { resizePhoto } from '../photo-resize'
import type { NewPost } from '../types'
import type { ComposerService } from './composer-service'

type PostInsert = Database['public']['Tables']['posts']['Insert']

const PHOTO_BUCKET = 'post-photos'
/**
 * A stored photo never changes (its name is random and a post's photo cannot be replaced), so the
 * browser may keep it for a year, and the feed does not download it again.
 */
const PHOTO_CACHE_SECONDS = '31536000'
/** The only message a failed upload shows. The server's own text stays in `cause`. */
export const PHOTO_UPLOAD_FAILED = "The photo couldn't be uploaded. Try again."

/** Uploads under `<author id>/<random name>`, the folder the storage policy checks. */
async function uploadPhoto(supabase: AppSupabaseClient, authorId: string, file: File) {
  if (!Object.hasOwn(PHOTO_EXTENSIONS, file.type)) throw new AppError('validation')
  // The smaller copy is what is stored; the original never leaves the device.
  const prepared = await resizePhoto(file)
  if (prepared.size > PHOTO_MAX_BYTES) {
    throw new AppError('validation', { message: 'That photo is still too large. Choose another.' })
  }
  const extension = PHOTO_EXTENSIONS[prepared.type]
  const path = `${authorId}/${crypto.randomUUID()}.${extension}`
  const { error } = await supabase.storage.from(PHOTO_BUCKET).upload(path, prepared, {
    contentType: prepared.type,
    upsert: false,
    cacheControl: PHOTO_CACHE_SECONDS,
  })
  if (error) {
    throw new AppError(toAppError(error).code, { message: PHOTO_UPLOAD_FAILED, cause: error })
  }
  return path
}

async function removeQuietly(supabase: AppSupabaseClient, path: string) {
  try {
    await supabase.storage.from(PHOTO_BUCKET).remove([path])
  } catch {
    // The post was not saved. A stray private photo is harmless and can be cleared later.
  }
}

function toRow(post: NewPost, photoPath: string | null): PostInsert {
  const shared = { author_id: post.authorId, body: post.body, photo_path: photoPath }
  if (post.kind === 'update') {
    return {
      ...shared,
      kind: 'update',
      update_category: post.updateCategory,
      showing_off_category: null,
    }
  }
  return {
    ...shared,
    kind: 'showing_off',
    update_category: null,
    showing_off_category: post.showingOffCategory,
  }
}

export const supabaseComposerService: ComposerService = {
  async createPost(post) {
    try {
      const supabase = getSupabase()
      const photoPath = post.photo ? await uploadPhoto(supabase, post.authorId, post.photo) : null
      const { error } = await supabase.from('posts').insert(toRow(post, photoPath))
      if (error) {
        if (photoPath) await removeQuietly(supabase, photoPath)
        throw error
      }
    } catch (error) {
      throw toAppError(error)
    }
  },

  async createPoll({ question, options }) {
    try {
      // The database function checks the group, the lengths and the options again.
      const { error } = await getSupabase().rpc('create_poll', {
        p_question: question,
        p_options: options,
      })
      if (error) throw error
    } catch (error) {
      throw toAppError(error)
    }
  },
}
