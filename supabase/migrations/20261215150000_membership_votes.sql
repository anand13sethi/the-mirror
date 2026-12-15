-- The Mirror: membership by proposal and vote (docs/decisions.md D-35).
-- A member proposes a waiting account; members vote; more than half of the current members voting
-- yes admits the person. Clients never write these tables: every change goes through the
-- security definer functions below, which check the caller themselves. Same privilege pattern as
-- the core schema: no client privileges until granted, and every function is revoked from
-- public/anon/authenticated and granted back only where needed.

-- ---------------------------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------------------------

create table public.membership_proposals (
  id uuid primary key default gen_random_uuid(),
  candidate_id uuid not null references public.profiles (id) on delete cascade,
  -- Kept (as null) if the proposer's account is deleted, so the proposal and its votes survive.
  proposed_by uuid references public.profiles (id) on delete set null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  -- True when the person got in by another route (the admin admitting directly, or the owner's
  -- SQL) and that closed the proposal, so the vote counts do not explain the outcome.
  admitted_directly boolean not null default false,
  constraint membership_proposals_decided_check check ((status = 'pending') = (decided_at is null))
);
-- One open proposal per person at a time; a rejected one can be followed by a new one.
create unique index membership_proposals_one_pending_key
  on public.membership_proposals (candidate_id) where status = 'pending';
create index membership_proposals_proposed_by_idx on public.membership_proposals (proposed_by);

create table public.proposal_votes (
  proposal_id uuid not null references public.membership_proposals (id) on delete cascade,
  voter_id uuid not null references public.profiles (id) on delete cascade,
  vote boolean not null,
  updated_at timestamptz not null default now(),
  primary key (proposal_id, voter_id)
);
create index proposal_votes_voter_id_idx on public.proposal_votes (voter_id);

-- ---------------------------------------------------------------------------------------------
-- Functions
-- ---------------------------------------------------------------------------------------------

-- Whoever gets into the group by any route (a vote, the admin, the owner's SQL) closes that
-- person's open proposal, so it cannot linger and block a later proposal if they are removed.
create function public.close_proposals_on_admission()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.membership_proposals
    set status = 'approved', decided_at = now(), admitted_directly = true
    where candidate_id = new.user_id and status = 'pending';
  return new;
end;
$$;

create trigger memberships_close_proposals
  after insert on public.memberships
  for each row execute function public.close_proposals_on_admission();

-- The accounts waiting for approval: no membership, not an admin. Names only, never emails.
create function public.waiting_accounts()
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
    where not exists (select 1 from public.memberships m where m.user_id = p.id)
      and not exists (select 1 from public.app_admins a where a.user_id = p.id)
    order by p.created_at, p.id;
end;
$$;

-- A member proposes a waiting account. Returns the proposal id.
create function public.propose_member(candidate uuid)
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
  if candidate is null
    or not exists (select 1 from public.profiles p where p.id = candidate)
    or exists (select 1 from public.memberships m where m.user_id = candidate)
    or exists (select 1 from public.app_admins a where a.user_id = candidate)
  then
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

-- A member votes (or changes their vote) on a pending proposal, and the result is worked out in
-- the same transaction. Rule, with n current members and counting only current members' votes:
--   approved when yes * 2 > n (the person is admitted), rejected when no * 2 >= n.
-- The proposal row is locked first, so two votes at once cannot both admit. Returns the status.
create function public.vote_on_proposal(proposal uuid, yes boolean)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  prop public.membership_proposals;
  member_count integer;
  yes_count integer;
  no_count integer;
  result text := 'pending';
begin
  if not public.is_member() then
    raise exception 'only a member can vote' using errcode = 'insufficient_privilege';
  end if;
  if yes is null then
    raise exception 'a vote is required' using errcode = 'check_violation';
  end if;

  select * into prop from public.membership_proposals mp where mp.id = proposal for update;
  if not found then
    raise exception 'proposal not found' using errcode = 'no_data_found';
  end if;
  if prop.status <> 'pending' then
    raise exception 'this proposal is already decided' using errcode = 'check_violation';
  end if;
  -- The candidate became an admin while the proposal was open (admins are never members). Close
  -- the proposal as rejected instead of failing, so it cannot stay stuck as pending.
  if exists (select 1 from public.app_admins a where a.user_id = prop.candidate_id) then
    update public.membership_proposals set status = 'rejected', decided_at = now()
      where id = proposal;
    return 'rejected';
  end if;

  insert into public.proposal_votes (proposal_id, voter_id, vote)
    values (proposal, (select auth.uid()), yes)
    on conflict (proposal_id, voter_id) do update set vote = excluded.vote, updated_at = now();

  select count(*) into member_count from public.memberships;
  select count(*) filter (where v.vote), count(*) filter (where not v.vote)
    into yes_count, no_count
    from public.proposal_votes v
    join public.memberships m on m.user_id = v.voter_id
    where v.proposal_id = proposal;

  if yes_count * 2 > member_count then
    result := 'approved';
    update public.membership_proposals set status = 'approved', decided_at = now()
      where id = proposal;
    insert into public.memberships (user_id, admitted_by)
      values (prop.candidate_id, prop.proposed_by)
      on conflict (user_id) do nothing;
  elsif no_count * 2 >= member_count then
    result := 'rejected';
    update public.membership_proposals set status = 'rejected', decided_at = now()
      where id = proposal;
  end if;
  return result;
end;
$$;

-- Pending proposals first (oldest first), then the last 10 decided ones (newest first).
-- Names and counts only; my_vote is the caller's own vote (null for the admin or no vote yet).
create function public.membership_proposal_list()
returns table (
  id uuid,
  candidate_name text,
  proposer_name text,
  status text,
  yes_count integer,
  no_count integer,
  my_vote boolean,
  created_at timestamptz,
  decided_at timestamptz,
  admitted_directly boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (public.is_member() or public.is_admin()) then
    raise exception 'only members and admins can see proposals'
      using errcode = 'insufficient_privilege';
  end if;
  return query
    select
      mp.id,
      cp.display_name,
      pp.display_name,
      mp.status,
      (select count(*) from public.proposal_votes v
        join public.memberships m on m.user_id = v.voter_id
        where v.proposal_id = mp.id and v.vote)::integer,
      (select count(*) from public.proposal_votes v
        join public.memberships m on m.user_id = v.voter_id
        where v.proposal_id = mp.id and not v.vote)::integer,
      (select v.vote from public.proposal_votes v
        where v.proposal_id = mp.id and v.voter_id = (select auth.uid())),
      mp.created_at,
      mp.decided_at,
      mp.admitted_directly
    from (
      (select o.* from public.membership_proposals o where o.status = 'pending')
      union all
      (select d.* from public.membership_proposals d
        where d.status <> 'pending' order by d.decided_at desc, d.id limit 10)
    ) mp
    join public.profiles cp on cp.id = mp.candidate_id
    left join public.profiles pp on pp.id = mp.proposed_by
    order by
      (mp.status <> 'pending'),
      case when mp.status = 'pending' then mp.created_at end,
      mp.decided_at desc nulls last,
      mp.id;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Privileges and row level security
-- ---------------------------------------------------------------------------------------------

revoke all on function
  public.close_proposals_on_admission(), public.waiting_accounts(), public.propose_member(uuid),
  public.vote_on_proposal(uuid, boolean), public.membership_proposal_list()
  from public, anon, authenticated;

grant execute on function
  public.waiting_accounts(), public.propose_member(uuid), public.vote_on_proposal(uuid, boolean),
  public.membership_proposal_list()
  to authenticated;

-- Individual votes are secret (D-35): proposal_votes has no client privilege and no policy, so no
-- client can read who voted how. Clients see only counts and their own vote, through the functions
-- above (security definer, which run as the owner and are not blocked by row level security).
revoke all on public.membership_proposals, public.proposal_votes from anon, authenticated;
grant select on public.membership_proposals to authenticated;

alter table public.membership_proposals enable row level security;
alter table public.proposal_votes enable row level security;

create policy membership_proposals_select on public.membership_proposals for select to authenticated
  using ((select public.is_member()) or (select public.is_admin()));