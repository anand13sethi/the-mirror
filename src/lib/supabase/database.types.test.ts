import { createClient } from '@supabase/supabase-js'
import { describe, expectTypeOf, it } from 'vitest'
import {
  Constants,
  type Database,
  type Enums,
  type Tables,
  type TablesInsert,
} from './database.types'

// These checks run in the type checker (`npm run typecheck`): they fail to compile when the types
// stop matching what supabase-js expects from a generated file, so `npm run db:types` can replace
// the file without app changes. The function below is never called.
function typedQueries() {
  const client = createClient<Database>('https://example.supabase.co', 'sb_publishable_FAKE')
  void client.from('posts').insert({
    author_id: 'a',
    kind: 'update',
    update_category: 'general',
    body: 'x',
  })
  void client.from('daily_checkins').insert({ user_id: 'a', sleep_hours: 7 })
  // @ts-expect-error an unknown column is rejected
  void client.from('posts').insert({ author_id: 'a', kind: 'update', nope: 1 })
  // @ts-expect-error a post kind outside the enum is rejected
  void client.from('posts').insert({ author_id: 'a', kind: 'story' })
  void client.rpc('admin_admit_member', { target: 'a' })
  void client.rpc('keep_alive')
}

describe('database types', () => {
  it('describe the schema in the generated shape', () => {
    expectTypeOf(typedQueries).toBeFunction()
    expectTypeOf<Tables<'profiles'>>().toEqualTypeOf<{
      created_at: string
      display_name: string
      id: string
    }>()
    expectTypeOf<TablesInsert<'daily_checkins'>['user_id']>().toEqualTypeOf<string>()
    expectTypeOf<Enums<'post_kind'>>().toEqualTypeOf<
      'update' | 'showing_off' | 'checkin' | 'poll' | 'recap'
    >()
  })

  it('exposes the enum values at runtime', () => {
    expectTypeOf(Constants.public.Enums.post_kind).toEqualTypeOf<
      readonly ['update', 'showing_off', 'checkin', 'poll', 'recap']
    >()
  })
})
