-- The Mirror: the proposal list says how many yes votes are needed.
--
-- A proposal is approved when yes * 2 > n, with n the current members (20261215150000_membership_votes.sql),
-- so the votes needed are n / 2 + 1 (whole-number division). The list now returns that number, worked out
-- here, so the app never repeats the rule. The function's columns change, so it is dropped and made
-- again; the body and the grants are otherwise as before.

drop function public.membership_proposal_list();

create function public.membership_proposal_list()
returns table (
  id uuid,
  candidate_name text,
  proposer_name text,
  status text,
  yes_count integer,
  no_count integer,
  yes_needed integer,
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
declare
  needed integer;
begin
  if not (public.is_member() or public.is_admin()) then
    raise exception 'only members and admins can see proposals'
      using errcode = 'insufficient_privilege';
  end if;
  select count(*) / 2 + 1 into needed from public.memberships;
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
      needed,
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

revoke all on function public.membership_proposal_list() from public, anon, authenticated;
grant execute on function public.membership_proposal_list() to authenticated;
