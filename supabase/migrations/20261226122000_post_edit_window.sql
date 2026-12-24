-- The Mirror: an author can edit the text of their own post for 10 minutes (D-34 said posts are
-- never edited; this reverses it for posts only, see docs/decisions.md).
--
-- Three layers, so the rule holds whoever calls:
--   1. The privilege: clients may update only the `body` column.
--   2. The policy: only the author, a current member, on an update, Showing Off or poll post, and
--      only while the post is under 10 minutes old. The Ghost has no update policy.
--   3. The trigger: nothing but `body` may change, the window is checked again, and `edited_at` is
--      set by the database (a client cannot set or clear it).
-- Check-in posts and recaps are never editable. Check-ins still cannot be edited at all, and
-- neither can comments or reactions.

grant update (body) on public.posts to authenticated;

create policy posts_update_own on public.posts for update to authenticated
  using (
    author_id = (select auth.uid())
    and kind in ('update', 'showing_off', 'poll')
    and created_at > now() - interval '10 minutes'
    and (select public.is_member())
  )
  with check (
    author_id = (select auth.uid())
    and kind in ('update', 'showing_off', 'poll')
    and (select public.is_member())
  );

-- Holds the two API roles to the rule. The owner and the service role, working in SQL, are not.
create function public.guard_post_edit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  if old.kind not in ('update', 'showing_off', 'poll') then
    raise exception 'this post cannot be edited' using errcode = 'insufficient_privilege';
  end if;
  if (to_jsonb(new) - 'body' - 'edited_at') is distinct from (to_jsonb(old) - 'body' - 'edited_at') then
    raise exception 'only the text of a post can be edited' using errcode = 'insufficient_privilege';
  end if;
  if now() >= old.created_at + interval '10 minutes' then
    raise exception 'a post can be edited for 10 minutes only' using errcode = 'insufficient_privilege';
  end if;
  new.edited_at := case when new.body is distinct from old.body then now() else old.edited_at end;
  return new;
end;
$$;

revoke all on function public.guard_post_edit() from public, anon, authenticated;

create trigger posts_guard_edit
  before update on public.posts
  for each row execute function public.guard_post_edit();
