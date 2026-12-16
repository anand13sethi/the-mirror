/**
 * A check-in post's body is written by the database as two lines: what was logged, then one line on
 * the wins and losses (see supabase/migrations/20261216160000_checkin_post_summary.sql). A body with
 * no line break is read as the verdict alone.
 */
export function splitCheckinBody(body: string): { stats: string; verdict: string } {
  const index = body.indexOf('\n')
  if (index === -1) return { stats: '', verdict: body }
  return { stats: body.slice(0, index), verdict: body.slice(index + 1).trim() }
}
