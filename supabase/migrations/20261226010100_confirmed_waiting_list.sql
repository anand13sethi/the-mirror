-- The Mirror: only accounts with a confirmed email can be on the waiting list, proposed or admitted.
--
-- Until now anyone who signed up appeared on the waiting list, so a typo'd or made-up address could be
-- proposed and admitted. The rule lives in ONE place, `waiting_account_ids()`, and every function that
-- lists, proposes or admits calls it, so they cannot disagree. A later count of waiting accounts must
-- call it too. The function reads auth.users to check `email_confirmed_at`, and returns only ids: no
-- email ever leaves it. It is not callable by clients; the functions below call it as the owner.

create function public.waiting_account_ids()
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select u.id
  from auth.users u
  join public.profiles p on p.id = u.id
  where u.email_confirmed_at is not null
    and not exists (select 1 from public.memberships m where m.user_id = u.id)
    and not exists (select 1 from public.app_admins a where a.user_id = u.id)
$$;

revoke all on function public.waiting_account_ids() from public, anon, authenticated;

create or replace function public.waiting_accounts()
returns table (id uuid, display_name text, created_at timestamptz, has_pending_proposal boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (public.is_member() or public.is_admin()) then
    raise exception 'only members and admins can see waiting accounts'
      using errcode = 'insufficient_privilege';
  end if;
  return query
    select
      p.id,
      p.display_name,
      p.created_at,
      exists (
        select 1 from public.membership_proposals mp
        where mp.candidate_id = p.id and mp.status = 'pending'
      )
    from public.profiles p
    where p.id in (select public.waiting_account_ids())
    order by p.created_at, p.id;
end;
$$;

create or replace function public.propose_member(candidate uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_id uuid;
begin
  if not public.is_member() then
    raise exception 'only a member can propose someone' using errcode = 'insufficient_privilege';
  end if;
  if candidate is null or candidate not in (select public.waiting_account_ids()) then
    raise exception 'that account is not waiting for approval' using errcode = 'check_violation';
  end if;
  if exists (
    select 1 from public.membership_proposals mp
    where mp.candidate_id = candidate and mp.status = 'pending'
  ) then
    raise exception 'that account already has an open proposal' using errcode = 'unique_violation';
  end if;
  insert into public.membership_proposals (candidate_id, proposed_by)
    values (candidate, (select auth.uid()))
    returning id into new_id;
  return new_id;
end;
$$;

-- Admitting someone who is already a member stays harmless. An admin target falls through to the
-- insert, where the memberships trigger refuses it.
create or replace function public.admin_admit_member(target uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'only an admin can admit members' using errcode = 'insufficient_privilege';
  end if;
  if exists (select 1 from public.memberships m where m.user_id = target) then
    return;
  end if;
  if not exists (select 1 from public.app_admins a where a.user_id = target)
    and (target is null or target not in (select public.waiting_account_ids()))
  then
    raise exception 'that account is not waiting for approval' using errcode = 'check_violation';
  end if;
  insert into public.memberships (user_id, admitted_by)
    values (target, (select auth.uid()))
    on conflict (user_id) do nothing;
end;
$$;

-- A proposal opened before this rule for an account that has not confirmed its email can no longer be
-- decided in its favour, so it is closed instead of lingering.
update public.membership_proposals
  set status = 'rejected', decided_at = now()
  where status = 'pending'
    and candidate_id not in (select public.waiting_account_ids());
