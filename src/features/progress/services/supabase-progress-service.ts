import { z } from 'zod'
import { AppError, toAppError, type ErrorLike } from '@/lib/errors'
import { getSupabase } from '@/lib/supabase/client'
import type { CircleGoal, ExportCheckin, Goal, ProgressPhoto, ReceivedRating } from '../types'
import { isGoalKind, isHabitGoalKind } from '../goal-kinds'
import type { ProgressService } from './progress-service'

const PHOTO_BUCKET = 'progress-photos'
/** How long a photo link lives. The photos are private, so a link is made for each visit. */
const PHOTO_URL_SECONDS = 60 * 60
/** The only messages a failed photo save shows. The server's own text stays in `cause`. */
export const PHOTO_UPLOAD_FAILED = "The photo couldn't be uploaded. Try again."
export const PHOTO_WEEK_TAKEN = 'You already added a photo this week. Remove it to add another.'
const GOAL_REFUSED = 'That goal could not be saved. Check the target and the end date.'

/** A refusal by row level security or a check constraint, with copy that says what to change. */
function refusal(error: unknown, message: string): AppError {
  const code = (error as ErrorLike | null)?.code
  if (code === '42501' || code === '23514') {
    return new AppError('validation', { message, cause: error })
  }
  return toAppError(error)
}

function toGoal(row: { kind: string; target: number; starts_on: string; ends_on: string }): Goal {
  if (!isGoalKind(row.kind)) throw new AppError('unknown')
  return {
    kind: row.kind,
    target: Number(row.target),
    startsOn: row.starts_on,
    endsOn: row.ends_on,
  }
}

const GOAL_COLUMNS = 'kind, target, starts_on, ends_on'

const exportSchema = z.object({
  daily_checkins: z.array(
    z.object({
      day: z.string(),
      sleep_hours: z.number().nullable(),
      workout: z.boolean().nullable(),
      steps_k: z.number().nullable(),
    }),
  ),
})

/** Signed links for private photos, in one request. A photo that cannot be linked is shown as absent. */
async function signedLinks(paths: string[]): Promise<Map<string, string>> {
  const links = new Map<string, string>()
  if (paths.length === 0) return links
  const { data, error } = await getSupabase()
    .storage.from(PHOTO_BUCKET)
    .createSignedUrls(paths, PHOTO_URL_SECONDS)
  if (error) return links
  for (const item of data) {
    if (!item.error && item.signedUrl && item.path) links.set(item.path, item.signedUrl)
  }
  return links
}

/**
 * Every read and write names the caller's own id, even though row level security is the real
 * boundary. The photo bucket is private, with a policy that lets only the owner in, and the weight
 * goal is hidden from everyone else by the goals policy.
 */
export const supabaseProgressService: ProgressService = {
  async getGoal(userId) {
    try {
      const { data, error } = await getSupabase()
        .from('member_goals')
        .select(GOAL_COLUMNS)
        .eq('user_id', userId)
        .maybeSingle()
      if (error) throw error
      return data ? toGoal(data) : null
    } catch (error) {
      throw toAppError(error)
    }
  },

  async saveGoal(input) {
    try {
      const supabase = getSupabase()
      // An update when there is a goal, an insert when there is not. Not an upsert, which would
      // need the right to change `user_id`, a right nobody has.
      const changed = await supabase
        .from('member_goals')
        .update({ kind: input.kind, target: input.target, ends_on: input.endsOn })
        .eq('user_id', input.userId)
        .select(GOAL_COLUMNS)
      if (changed.error) throw changed.error
      const updated = changed.data[0]
      if (updated) return toGoal(updated)

      const inserted = await supabase
        .from('member_goals')
        .insert({
          user_id: input.userId,
          kind: input.kind,
          target: input.target,
          ends_on: input.endsOn,
        })
        .select(GOAL_COLUMNS)
        .single()
      if (inserted.error) throw inserted.error
      return toGoal(inserted.data)
    } catch (error) {
      throw refusal(error, GOAL_REFUSED)
    }
  },

  async deleteGoal(userId) {
    try {
      const { error } = await getSupabase().from('member_goals').delete().eq('user_id', userId)
      if (error) throw error
    } catch (error) {
      throw toAppError(error)
    }
  },

  async listCircleGoals(userId, today) {
    try {
      const { data, error } = await getSupabase()
        .from('member_goals')
        .select('user_id, kind, target, ends_on, profile:profiles(display_name)')
        .neq('user_id', userId)
        .neq('kind', 'weight_kg')
        .gte('ends_on', today)
        .order('ends_on')
      if (error) throw error
      const goals: CircleGoal[] = []
      for (const row of data) {
        if (!isHabitGoalKind(row.kind)) continue
        goals.push({
          userId: row.user_id,
          displayName: row.profile?.display_name ?? 'Member',
          kind: row.kind,
          target: Number(row.target),
          endsOn: row.ends_on,
        })
      }
      return goals
    } catch (error) {
      throw toAppError(error)
    }
  },

  async listPhotos(userId) {
    try {
      const { data, error } = await getSupabase()
        .from('progress_photos')
        .select('id, week_start, path')
        .eq('user_id', userId)
        .order('week_start', { ascending: false })
      if (error) throw error
      const links = await signedLinks(data.map((row) => row.path))
      return data.map((row): ProgressPhoto => ({
        id: row.id,
        weekStart: row.week_start,
        path: row.path,
        url: links.get(row.path) ?? null,
      }))
    } catch (error) {
      throw toAppError(error)
    }
  },

  async addPhoto(userId, file) {
    // The composer owns the photo rules (types, the 5 MB limit, the resize), so they are the same
    // everywhere. It is loaded only when a photo is added.
    const { PHOTO_EXTENSIONS, PHOTO_MAX_BYTES, resizePhoto } = await import('@/features/composer')
    const supabase = getSupabase()
    let path: string | null = null
    try {
      if (!Object.hasOwn(PHOTO_EXTENSIONS, file.type)) throw new AppError('validation')
      const prepared = await resizePhoto(file)
      if (prepared.size > PHOTO_MAX_BYTES) {
        throw new AppError('validation', {
          message: 'That photo is still too large. Choose another.',
        })
      }
      const extension = PHOTO_EXTENSIONS[prepared.type]
      path = `${userId}/${crypto.randomUUID()}.${extension}`
      const upload = await supabase.storage
        .from(PHOTO_BUCKET)
        .upload(path, prepared, { contentType: prepared.type, upsert: false })
      if (upload.error) {
        throw new AppError(toAppError(upload.error).code, {
          message: PHOTO_UPLOAD_FAILED,
          cause: upload.error,
        })
      }
      const { data, error } = await supabase
        .from('progress_photos')
        .insert({ user_id: userId, path })
        .select('id, week_start, path')
        .single()
      if (error) {
        const code = (error as ErrorLike).code
        if (code === '23505') {
          throw new AppError('validation', { message: PHOTO_WEEK_TAKEN, cause: error })
        }
        throw error
      }
      const links = await signedLinks([data.path])
      return {
        id: data.id,
        weekStart: data.week_start,
        path: data.path,
        url: links.get(data.path) ?? null,
      }
    } catch (error) {
      if (path !== null) {
        // The row was not saved, so the file has no owner in the app. Try to clear it; if that
        // fails, a stray private file is harmless.
        await supabase.storage
          .from(PHOTO_BUCKET)
          .remove([path])
          .catch(() => undefined)
      }
      throw toAppError(error)
    }
  },

  async deletePhoto(photoId) {
    try {
      const { error } = await getSupabase().from('progress_photos').delete().eq('id', photoId)
      if (error) throw error
    } catch (error) {
      throw toAppError(error)
    }
  },

  async listReceivedRatings() {
    try {
      const { data, error } = await getSupabase().rpc('my_received_ratings', { p_limit: 200 })
      if (error) throw error
      return data
        .map((row): ReceivedRating => ({
          postId: row.post_id,
          postedAt: row.posted_at,
          ratedCount: row.rated_count,
          faceSkin: Number(row.avg_face_skin),
          hair: Number(row.avg_hair),
          presentation: Number(row.avg_presentation),
        }))
        .sort((a, b) => a.postedAt.localeCompare(b.postedAt))
    } catch (error) {
      throw toAppError(error)
    }
  },

  async exportMyData() {
    try {
      const { data, error } = await getSupabase().rpc('export_my_data')
      if (error) throw error
      const parsed = exportSchema.safeParse(data)
      if (!parsed.success) throw new AppError('unknown', { cause: parsed.error })
      const checkins: ExportCheckin[] = parsed.data.daily_checkins.map((row) => ({
        day: row.day,
        sleepHours: row.sleep_hours,
        workout: row.workout,
        stepsK: row.steps_k,
      }))
      return { json: `${JSON.stringify(data, null, 2)}\n`, checkins }
    } catch (error) {
      throw toAppError(error)
    }
  },
}
