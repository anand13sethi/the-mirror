// Tests for the words on a check-in post (20261216160000_checkin_post_summary.sql): what the
// check-in logged on line one, and the wins (appreciation) and losses (roast) on line two. The
// targets are the weekly ones: sleep 7 hours or more, workout yes, steps 8K or more; a blank is a
// miss. All names and values are fake. Runs on PGlite like the other database tests.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { asUser, createDatabase, createUser, makeMember, resetData, rowsAs } from './harness.mjs'

const CHECK = /posts_kind_fields_check|check constraint/
const PERMISSION = /permission denied/

const WIN_ENDINGS = ['Respect.', 'Legend behaviour.', 'Keep that energy.']
const LOSS_ENDINGS = [
  'The couch sends its thanks.',
  'Bold strategy.',
  'Your future self has notes.',
]

let db
let alice

beforeAll(async () => {
  db = await createDatabase()
})

afterAll(async () => {
  await db.close()
})

beforeEach(async () => {
  await resetData(db)
  alice = await createUser(db, { name: 'Alice', email: 'alice.fake@example.test' })
  await makeMember(db, alice)
})

const ID = '00000000-0000-4000-8000-000000000001'

/** The text for one check-in, from fixed values and a fixed id. */
async function summary(sleep, workout, steps, id = ID) {
  const { rows } = await db.query('select public.checkin_summary($1, $2, $3, $4) as text', [
    id,
    sleep,
    workout,
    steps,
  ])
  return rows[0].text
}

/** The verdict line: the second line of the text. */
function verdictOf(text) {
  return text.split('\n')[1]
}

describe('line one: what was logged', () => {
  it('writes the three values in words, with trailing zeros dropped', async () => {
    expect((await summary(7.5, true, 8.5)).split('\n')[0]).toBe(
      'Sleep 7.5h · Worked out · 8.5K steps',
    )
    expect((await summary(8, false, 8)).split('\n')[0]).toBe('Sleep 8h · No workout · 8K steps')
  })

  it('reads a blank as "not logged", never as a zero', async () => {
    expect((await summary(null, null, null)).split('\n')[0]).toBe(
      'Sleep not logged · Workout not logged · Steps not logged',
    )
  })
})

describe('line two: wins and losses', () => {
  it('counts sleep of 7 hours or more as a win, and anything under as a loss', async () => {
    expect(verdictOf(await summary(7, null, null))).toMatch(/^Wins: a proper night of sleep/)
    expect(verdictOf(await summary(6.99, null, null))).toMatch(/under 7 hours/)
  })

  it('counts a workout as a win and no workout as a loss', async () => {
    expect(verdictOf(await summary(null, true, null))).toMatch(/^Wins: you actually trained/)
    expect(verdictOf(await summary(null, false, null))).toMatch(
      /no workout, the gym sent a search party/,
    )
  })

  it('counts 8K steps or more as a win, and anything under as a loss', async () => {
    expect(verdictOf(await summary(null, null, 8))).toMatch(/8K\+ steps, the legs did the talking/)
    expect(verdictOf(await summary(null, null, 7.99))).toMatch(/under 8K steps/)
  })

  it('ends an all-win day with appreciation', async () => {
    const verdict = verdictOf(await summary(7.5, true, 8.5))
    expect(
      verdict.startsWith(
        'Wins: a proper night of sleep, you actually trained, 8K+ steps, the legs did the talking. ',
      ),
    ).toBe(true)
    expect(WIN_ENDINGS.some((ending) => verdict.endsWith(ending))).toBe(true)
    expect(verdict).not.toContain('Losses:')
  })

  it('ends an all-loss day with a roast', async () => {
    const verdict = verdictOf(await summary(5, false, 2))
    expect(
      verdict.startsWith(
        'Losses: under 7 hours, the bed has filed a complaint, no workout, the gym sent a search party, under 8K steps, the chair has all the love. ',
      ),
    ).toBe(true)
    expect(LOSS_ENDINGS.some((ending) => verdict.endsWith(ending))).toBe(true)
    expect(verdict).not.toContain('Wins:')
  })

  it('gives both sides on a mixed day, and the roast has the last word', async () => {
    const verdict = verdictOf(await summary(8, true, 3))
    expect(
      verdict.startsWith(
        'Wins: a proper night of sleep, you actually trained. Losses: under 8K steps, the chair has all the love. ',
      ),
    ).toBe(true)
    expect(LOSS_ENDINGS.some((ending) => verdict.endsWith(ending))).toBe(true)
  })

  it('treats a blank as a miss, roasted as "not logged"', async () => {
    const verdict = verdictOf(await summary(null, null, null))
    expect(
      verdict.startsWith(
        'Losses: sleep not logged, the bed is suspicious, workout not logged, the gym is asking questions, steps not logged, the counter is sulking. ',
      ),
    ).toBe(true)
    expect(LOSS_ENDINGS.some((ending) => verdict.endsWith(ending))).toBe(true)
  })

  it('reads one check-in the same way every time, and varies the ending across check-ins', async () => {
    const first = await summary(7.5, true, 8.5, ID)
    expect(await summary(7.5, true, 8.5, ID)).toBe(first)
    const { rows } = await db.query(
      `select public.checkin_summary(gen_random_uuid(), 7.5, true, 8.5) as text
         from generate_series(1, 60)`,
    )
    const endings = new Set(rows.map((row) => WIN_ENDINGS.find((e) => row.text.endsWith(e))))
    expect(endings).toEqual(new Set(WIN_ENDINGS))
  })
})

describe('the check-in post', () => {
  it('is written with the check-in, from its own values', async () => {
    await asUser(
      db,
      alice,
      'insert into public.daily_checkins (user_id, sleep_hours, workout, steps_k) values ($1, 6, false, 9)',
      [alice],
    )
    // Run as the owner: no client may call the text function, so the comparison is the owner's.
    const {
      rows: [row],
    } = await db.query(
      `select p.body = public.checkin_summary(c.id, c.sleep_hours, c.workout, c.steps_k) as same,
              p.body
         from public.posts p join public.daily_checkins c on c.id = p.checkin_id`,
    )
    expect(row.same).toBe(true)
    expect(row.body.split('\n')[0]).toBe('Sleep 6h · No workout · 9K steps')
  })

  it('must have words: a check-in post with an empty body is refused', async () => {
    await asUser(
      db,
      alice,
      'insert into public.daily_checkins (user_id, sleep_hours) values ($1, 7)',
      [alice],
    )
    await expect(
      db.query(`update public.posts set body = '' where kind = 'checkin'`),
    ).rejects.toThrow(CHECK)
  })

  it('is what a member reads back from the feed', async () => {
    await asUser(
      db,
      alice,
      'insert into public.daily_checkins (user_id, sleep_hours, workout, steps_k) values ($1, 7, true, 8)',
      [alice],
    )
    const [row] = await rowsAs(db, alice, 'select body from public.posts')
    expect(row.body.split('\n')[0]).toBe('Sleep 7h · Worked out · 8K steps')
  })
})

describe('privileges', () => {
  it('lets no client run the text function', async () => {
    await expect(
      asUser(db, alice, 'select public.checkin_summary(gen_random_uuid(), 7, true, 8)'),
    ).rejects.toThrow(PERMISSION)
  })
})
