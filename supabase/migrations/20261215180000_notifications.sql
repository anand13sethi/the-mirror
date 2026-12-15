-- The Mirror: in-app notifications and their two preferences (docs/features/notifications.md).
-- Tables: notification_preferences (one row per member) and notifications (one row per message to
-- one recipient). Clients never insert or delete notifications: rows come from security definer
-- triggers on reactions, comments and membership proposals, and from the two scheduled reminder
-- functions. A member reads their own rows, marks them read, and saves their own preferences.
-- Same privilege pattern as the other migrations: nothing is granted until it is named, and every
-- function is revoked from public, anon and authenticated before any grant back.

-- ---------------------------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------------------------

create table public.notification_preferences (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  -- Group posts and milestones: reactions, comments, proposals and decisions, the weekly report.
  activity boolean not null default true,
  -- Reminders for your commitments: the daily check-in and the weekly weigh-in.
  nudges boolean not null default true,
  updated_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null
    constraint notifications_kind_check check (
      kind in (
        'reaction', 'comment', 'proposal', 'decision', 'weekly_report',
        'checkin_reminder', 'weigh_in_reminder'
      )
    ),
  -- What the notification is about: a post (reaction, comment) or a proposal (proposal, decision).
  -- Kept as a bare id with no foreign key, so it never blocks a delete.
  subject_id uuid,
  -- Who did it. Null for reminders and decisions, and cleared if that account is deleted.
  actor_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index notifications_recipient_created_at_idx
  on public.notifications (recipient_id, created_at desc);

-- Every member starts with both preferences on. Accounts that are members when this runs get a row
-- here; later members get one the first time they save a preference (the app upserts their own row).
-- Without a row the preference counts as on, so nothing depends on the row existing.
insert into public.notification_preferences (user_id)
select m.user_id from public.memberships m
on conflict (user_id) do nothing;

-- ---------------------------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------------------------

-- Whether a notification of this category may be written for this recipient: the recipient must be
-- a current member, and the matching preference must be on (no row means on). Only the two
-- categories 'activity' and 'nudges' are valid.
create function public.wants_notification(recipient uuid, category text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  switched_on boolean;
begin
  if category not in ('activity', 'nudges') then
    raise exception 'unknown notification category' using errcode = 'invalid_parameter_value';
  end if;
  if not exists (select 1 from public.memberships m where m.user_id = recipient) then
    return false;
  end if;
  select case when category = 'activity' then p.activity else p.nudges end
    into switched_on
    from public.notification_preferences p
    where p.user_id = recipient;
  return coalesce(switched_on, true);
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Triggers: activity notifications. Each one skips the actor (nobody is notified of their own
-- action) and checks the recipient's preference and membership through wants_notification().
-- ---------------------------------------------------------------------------------------------

-- A reaction notifies the author of the post.
create function public.notify_on_reaction()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  post_author uuid;
begin
  select p.author_id into post_author from public.posts p where p.id = new.post_id;
  if post_author is not null
    and post_author <> new.user_id
    and public.wants_notification(post_author, 'activity')
    -- Toggling a reaction off and on again must not flood the inbox: skip the insert while the
    -- author still has an unread reaction from this person on this post.
    and not exists (
      select 1 from public.notifications n
      where n.recipient_id = post_author
        and n.kind = 'reaction'
        and n.subject_id = new.post_id
        and n.actor_id = new.user_id
        and n.read_at is null
    )
  then
    insert into public.notifications (recipient_id, kind, subject_id, actor_id)
      values (post_author, 'reaction', new.post_id, new.user_id);
  end if;
  return new;
end;
$$;

create trigger reactions_notify
  after insert on public.reactions
  for each row execute function public.notify_on_reaction();

-- A comment notifies the author of the post.
create function public.notify_on_comment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  post_author uuid;
begin
  select p.author_id into post_author from public.posts p where p.id = new.post_id;
  if post_author is not null
    and post_author <> new.author_id
    and public.wants_notification(post_author, 'activity')
  then
    insert into public.notifications (recipient_id, kind, subject_id, actor_id)
      values (post_author, 'comment', new.post_id, new.author_id);
  end if;
  return new;
end;
$$;

create trigger comments_notify
  after insert on public.comments
  for each row execute function public.notify_on_comment();

-- A new proposal notifies every current member except the proposer.
create function public.notify_on_proposal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.notifications (recipient_id, kind, subject_id, actor_id)
    select m.user_id, 'proposal', new.id, new.proposed_by
    from public.memberships m
    where m.user_id is distinct from new.proposed_by
      and public.wants_notification(m.user_id, 'activity');
  return new;
end;
$$;

create trigger membership_proposals_notify_proposal
  after insert on public.membership_proposals
  for each row execute function public.notify_on_proposal();

-- A decision (approved or rejected, from a vote or from an admission that closed the proposal)
-- notifies the proposer. The actor is left empty: the decision belongs to the group, not one person.
create function public.notify_on_decision()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status = 'pending'
    and new.status in ('approved', 'rejected')
    and new.proposed_by is not null
    and new.proposed_by is distinct from new.candidate_id
    and public.wants_notification(new.proposed_by, 'activity')
  then
    insert into public.notifications (recipient_id, kind, subject_id, actor_id)
      values (new.proposed_by, 'decision', new.id, null);
  end if;
  return new;
end;
$$;

create trigger membership_proposals_notify_decision
  after update of status on public.membership_proposals
  for each row execute function public.notify_on_decision();

-- ---------------------------------------------------------------------------------------------
-- Scheduled reminders (nudges). Each is run by pg_cron (below) and writes one notification per
-- member who is due, at most one per member per reminder window, so a second run does nothing.
-- The check-in window is the IST day; the weigh-in window is the IST week (Monday onwards).
-- They return how many were written, for the tests and for anyone running them by hand.
-- ---------------------------------------------------------------------------------------------

-- Due at 10 PM IST: members who have not saved today's daily check-in.
create function public.send_checkin_reminders()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  written integer;
begin
  insert into public.notifications (recipient_id, kind)
    select m.user_id, 'checkin_reminder'
    from public.memberships m
    where not exists (
        select 1 from public.daily_checkins d
        where d.user_id = m.user_id and d.day = public.ist_today()
      )
      and not exists (
        select 1 from public.notifications n
        where n.recipient_id = m.user_id
          and n.kind = 'checkin_reminder'
          and (n.created_at at time zone 'Asia/Kolkata')::date = public.ist_today()
      )
      and public.wants_notification(m.user_id, 'nudges');
  get diagnostics written = row_count;
  return written;
end;
$$;

-- Due at 8 AM IST on Monday: members who have not saved this week's weekly body entry (not the
-- join baseline).
create function public.send_weigh_in_reminders()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  written integer;
  this_week date := public.week_start(public.ist_today());
begin
  insert into public.notifications (recipient_id, kind)
    select m.user_id, 'weigh_in_reminder'
    from public.memberships m
    where not exists (
        select 1 from public.body_checkins b
        where b.user_id = m.user_id and not b.is_join and b.week_start = this_week
      )
      and not exists (
        select 1 from public.notifications n
        where n.recipient_id = m.user_id
          and n.kind = 'weigh_in_reminder'
          and (n.created_at at time zone 'Asia/Kolkata')::date >= this_week
      )
      and public.wants_notification(m.user_id, 'nudges');
  get diagnostics written = row_count;
  return written;
end;
$$;

-- The schedules. pg_cron runs in UTC: 16:30 UTC is 10 PM IST, and 02:30 UTC on Monday is 8 AM IST
-- on Monday. This block is skipped where pg_cron is not installed (for example the PGlite test
-- database), so the migration still runs there.
-- pg-cron:begin
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('checkin-reminders', '30 16 * * *', 'select public.send_checkin_reminders()');
    perform cron.schedule('weigh-in-reminders', '30 2 * * 1', 'select public.send_weigh_in_reminders()');
  end if;
end $$;
-- pg-cron:end

-- ---------------------------------------------------------------------------------------------
-- Functions the app calls
-- ---------------------------------------------------------------------------------------------

-- The caller's own notifications, newest first, at most 50. The actor's display name is the only
-- name shown; no email is ever returned. A signed-in person who is not a member gets an error (the
-- Ghost has no notifications).
create function public.notification_list()
returns table (
  id uuid,
  kind text,
  subject_id uuid,
  actor_id uuid,
  actor_name text,
  created_at timestamptz,
  read_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_member() then
    raise exception 'only a member can see notifications' using errcode = 'insufficient_privilege';
  end if;
  return query
    select n.id, n.kind, n.subject_id, n.actor_id, p.display_name, n.created_at, n.read_at
    from public.notifications n
    left join public.profiles p on p.id = n.actor_id
    where n.recipient_id = (select auth.uid())
    order by n.created_at desc, n.id desc
    limit 50;
end;
$$;

-- Marks every unread notification of the caller as read. Returns how many changed.
create function public.mark_notifications_read()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  changed integer;
begin
  if not public.is_member() then
    raise exception 'only a member can see notifications' using errcode = 'insufficient_privilege';
  end if;
  update public.notifications n
    set read_at = now()
    where n.recipient_id = (select auth.uid()) and n.read_at is null;
  get diagnostics changed = row_count;
  return changed;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Privileges. Start from nothing, then grant only what the app and the triggers need.
-- ---------------------------------------------------------------------------------------------

revoke all on public.notification_preferences, public.notifications from anon, authenticated;

revoke all on function
  public.wants_notification(uuid, text),
  public.notify_on_reaction(), public.notify_on_comment(), public.notify_on_proposal(),
  public.notify_on_decision(), public.send_checkin_reminders(), public.send_weigh_in_reminders(),
  public.notification_list(), public.mark_notifications_read()
  from public, anon, authenticated;

-- The app calls only these two. The triggers and the reminders run as the owner and need no grant.
grant execute on function public.notification_list(), public.mark_notifications_read()
  to authenticated;

-- Preferences: a member reads and saves their own row, and only the two booleans and the time.
-- updated_at is client-writable on purpose: the app sends it. It can only set a time on the
-- caller's own row, so it is documented in docs/features/notifications.md rather than trigger-set.
grant select on public.notification_preferences to authenticated;
grant insert (user_id, activity, nudges, updated_at) on public.notification_preferences
  to authenticated;
grant update (activity, nudges, updated_at) on public.notification_preferences to authenticated;

-- Notifications: a member reads their own rows and may set read_at only. No insert, no delete.
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------------------------

alter table public.notification_preferences enable row level security;
alter table public.notifications enable row level security;

create policy notification_preferences_select_own on public.notification_preferences
  for select to authenticated
  using (user_id = (select auth.uid()) and (select public.is_member()));

create policy notification_preferences_insert_own on public.notification_preferences
  for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.is_member()));

create policy notification_preferences_update_own on public.notification_preferences
  for update to authenticated
  using (user_id = (select auth.uid()) and (select public.is_member()))
  with check (user_id = (select auth.uid()) and (select public.is_member()));

create policy notifications_select_own on public.notifications
  for select to authenticated
  using (recipient_id = (select auth.uid()) and (select public.is_member()));

create policy notifications_update_own on public.notifications
  for update to authenticated
  using (recipient_id = (select auth.uid()) and (select public.is_member()))
  with check (recipient_id = (select auth.uid()) and (select public.is_member()));
