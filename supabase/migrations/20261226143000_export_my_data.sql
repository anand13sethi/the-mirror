-- Export my data: everything the caller owns, as one jsonb document the app saves as a file.
-- Only the caller's own rows are read, each by the caller's id. Other people appear only as the
-- display name of someone who rated the caller's post (the group already sees that name there);
-- no email, no other person's check-in, body entry, goal or photo is read. Photo files are not
-- included: the document lists the weeks that have a progress photo.
-- Members only: the Ghost has no data of its own to export.

create function public.export_my_data()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if not public.is_member() then
    raise exception 'only a member can export their data' using errcode = 'insufficient_privilege';
  end if;

  return jsonb_build_object(
    'exported_at', now(),
    'profile', (
      select jsonb_build_object('display_name', pr.display_name, 'member_since', m.joined_at)
      from public.profiles pr
      join public.memberships m on m.user_id = pr.id
      where pr.id = me
    ),
    'posts', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'kind', p.kind,
          'update_category', p.update_category,
          'showing_off_category', p.showing_off_category,
          'body', p.body,
          'has_photo', p.photo_path is not null,
          'created_at', p.created_at
        )
        order by p.created_at, p.id
      )
      from public.posts p
      where p.author_id = me
    ), '[]'::jsonb),
    'daily_checkins', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'day', d.day,
          'sleep_hours', d.sleep_hours,
          'workout', d.workout,
          'steps_k', d.steps_k
        )
        order by d.day
      )
      from public.daily_checkins d
      where d.user_id = me
    ), '[]'::jsonb),
    'body_checkins', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'week_start', b.week_start,
          'is_baseline', b.is_join,
          'weight_kg', b.weight_kg,
          'waist_cm', b.waist_cm,
          'body_fat_pct', b.body_fat_pct
        )
        order by b.week_start, b.is_join desc
      )
      from public.body_checkins b
      where b.user_id = me
    ), '[]'::jsonb),
    'ratings_received', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'post_created_at', p.created_at,
          'rater', rp.display_name,
          'face_skin', r.face_skin,
          'hair', r.hair,
          'presentation', r.presentation,
          'rated_at', r.updated_at
        )
        order by p.created_at, rp.display_name, r.rater_id
      )
      from public.posts p
      join public.post_ratings r on r.post_id = p.id
      join public.memberships rm on rm.user_id = r.rater_id
      join public.profiles rp on rp.id = r.rater_id
      where p.author_id = me and p.kind = 'showing_off'
    ), '[]'::jsonb),
    'goal', (
      select jsonb_build_object(
        'kind', g.kind,
        'target', g.target,
        'starts_on', g.starts_on,
        'ends_on', g.ends_on
      )
      from public.member_goals g
      where g.user_id = me
    ),
    'progress_photo_weeks', coalesce((
      select jsonb_agg(ph.week_start order by ph.week_start)
      from public.progress_photos ph
      where ph.user_id = me
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.export_my_data() from public, anon, authenticated;
grant execute on function public.export_my_data() to authenticated;
