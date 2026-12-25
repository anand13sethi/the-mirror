-- The Mirror: polls (docs/features/feed.md). A poll is a post of kind 'poll' whose text is the
-- question, with two to four options and one vote per member that the member can change.
-- Votes show names: members and the Ghost can read who voted for what (the owner decided this).
-- The Ghost cannot vote.
--
-- Same privilege pattern as the other migrations: nothing is granted until it is named. Clients never
-- write the two tables. A poll is made by create_poll() (the post and its options together, so a poll
-- never exists without options) and a vote by vote_in_poll(); both are security definer, with an empty
-- search_path, and check membership themselves.

create table public.poll_options (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  sort_order smallint not null check (sort_order between 1 and 4),
  label text not null
    constraint poll_options_label_check
    check (char_length(label) between 1 and 60 and label = public.clean_text(label)),
  unique (post_id, sort_order),
  -- Lets a vote name both its option and its poll, so an option can only be voted on in its own poll.
  unique (id, post_id)
);

create table public.poll_votes (
  post_id uuid not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  option_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id),
  constraint poll_votes_option_fkey
    foreign key (option_id, post_id) references public.poll_options (id, post_id) on delete cascade
);
create index poll_votes_option_idx on public.poll_votes (option_id, post_id);
create index poll_votes_user_id_idx on public.poll_votes (user_id);

alter table public.poll_options enable row level security;
alter table public.poll_votes enable row level security;

revoke all on public.poll_options, public.poll_votes from anon, authenticated;
grant select on public.poll_options, public.poll_votes to authenticated;

create policy poll_options_select on public.poll_options for select to authenticated
  using ((select public.is_member()) or (select public.is_admin()));

create policy poll_votes_select on public.poll_votes for select to authenticated
  using ((select public.is_member()) or (select public.is_admin()));

-- Makes a poll: the question (up to 200 characters) and two to four options (up to 60 characters
-- each, no two the same ignoring case). Members only. Returns the post's id.
create function public.create_poll(p_question text, p_options text[])
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  question text := public.clean_text(p_question);
  labels text[];
  new_post uuid;
begin
  if not public.is_member() then
    raise exception 'only a member can make a poll' using errcode = 'insufficient_privilege';
  end if;
  if question is null or question = '' or char_length(question) > 200 then
    raise exception 'the question must be 1 to 200 characters' using errcode = 'check_violation';
  end if;

  select array_agg(public.clean_text(t.label) order by t.ord)
    into labels
    from unnest(p_options) with ordinality as t(label, ord);
  if coalesce(array_length(labels, 1), 0) not between 2 and 4 then
    raise exception 'a poll needs 2 to 4 options' using errcode = 'check_violation';
  end if;
  if exists (
    select 1 from unnest(labels) as l(label) where l.label is null or l.label = '' or char_length(l.label) > 60
  ) then
    raise exception 'each option must be 1 to 60 characters' using errcode = 'check_violation';
  end if;
  if (select count(distinct lower(l.label)) from unnest(labels) as l(label)) <> array_length(labels, 1) then
    raise exception 'the options must differ' using errcode = 'check_violation';
  end if;

  insert into public.posts (author_id, kind, body)
    values ((select auth.uid()), 'poll', question)
    returning id into new_post;
  insert into public.poll_options (post_id, sort_order, label)
    select new_post, t.ord::smallint, t.label
    from unnest(labels) with ordinality as t(label, ord);
  return new_post;
end;
$$;

-- Gives, or changes, the caller's vote in the poll the option belongs to. One vote per member per
-- poll: a second call moves the vote. Members only (the Ghost cannot vote).
create function public.vote_in_poll(p_option uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  poll uuid;
begin
  if not public.is_member() then
    raise exception 'only a member can vote' using errcode = 'insufficient_privilege';
  end if;
  select o.post_id into poll from public.poll_options o where o.id = p_option;
  if poll is null then
    raise exception 'that option does not exist' using errcode = 'check_violation';
  end if;
  insert into public.poll_votes (post_id, user_id, option_id)
    values (poll, (select auth.uid()), p_option)
    on conflict (post_id, user_id) do update set option_id = excluded.option_id;
end;
$$;

revoke execute on function public.create_poll(text, text[]) from public, anon, authenticated;
revoke execute on function public.vote_in_poll(uuid) from public, anon, authenticated;
grant execute on function public.create_poll(text, text[]) to authenticated;
grant execute on function public.vote_in_poll(uuid) to authenticated;
