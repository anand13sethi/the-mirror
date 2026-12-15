-- The Mirror: web push (phone notifications). See docs/features/notifications.md, "Phone notifications".
--
-- A member turns phone notifications on in the browser; the browser's push subscription (its endpoint
-- and two keys) is saved here, one row per device. When a notification is written for a member who
-- has a device, a trigger asks the `send-push` Edge Function to deliver it. The trigger only does that
-- when pg_net and two Vault secrets are configured (see docs/database.md, "Web push"); without them
-- nothing is sent and the in-app notification still works.
--
-- Same privilege pattern as the other migrations: nothing is granted until it is named, and every
-- function is revoked from public, anon and authenticated before any grant back.

-- ---------------------------------------------------------------------------------------------
-- Table: one row per device subscription. Clients never read it; they use the two functions below.
-- ---------------------------------------------------------------------------------------------

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  -- The push service's address for this browser. Unique: one browser, one row.
  endpoint text not null unique,
  -- The browser's public key and auth secret (base64url), used to encrypt each message.
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  constraint push_subscriptions_endpoint_check check (
    endpoint like 'https://%' and char_length(endpoint) <= 2048
  ),
  constraint push_subscriptions_keys_check check (
    char_length(p256dh) between 1 and 200 and char_length(auth) between 1 and 100
  )
);

create index push_subscriptions_user_id_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;
-- No policy: no client can read or write this table. The service role (the Edge Function) reads it
-- to deliver, and deletes a row when its push service says the device is gone.
revoke all on public.push_subscriptions from public, anon, authenticated, service_role;
grant select, delete on public.push_subscriptions to service_role;

-- ---------------------------------------------------------------------------------------------
-- Functions the app calls
-- ---------------------------------------------------------------------------------------------

-- Saves this browser for the caller. A browser that was used by someone else before is moved to the
-- caller (the endpoint belongs to the browser, not to the person who last signed in on it).
create function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_member() then
    raise exception 'only a member can turn on phone notifications' using errcode = 'insufficient_privilege';
  end if;
  -- Ten browsers per member at most. Saving one of the caller's own browsers again is always allowed.
  if (select count(*) from public.push_subscriptions s where s.user_id = (select auth.uid())) >= 10
    and not exists (
      select 1 from public.push_subscriptions s
        where s.endpoint = p_endpoint and s.user_id = (select auth.uid())
    ) then
    raise exception 'too many devices for one account (ten at most)' using errcode = 'check_violation';
  end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth)
    values ((select auth.uid()), p_endpoint, p_p256dh, p_auth)
  on conflict (endpoint) do update
    set user_id = excluded.user_id,
        p256dh = excluded.p256dh,
        auth = excluded.auth;
end;
$$;

-- Removes this browser, but only the caller's own row. Allowed even after leaving the group, so a
-- former member can turn the phone notifications off.
create function public.remove_push_subscription(p_endpoint text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.push_subscriptions s
    where s.endpoint = p_endpoint and s.user_id = (select auth.uid());
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Trigger: ask the Edge Function to deliver a new notification. Only the notification id is sent;
-- the function reads the rest with the service role. Failures never stop the notification from being
-- written: the in-app notification is the record, and push is a bonus.
-- ---------------------------------------------------------------------------------------------

create function public.notify_push_on_notification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  function_url text;
  push_secret text;
begin
  -- pg_net and Vault are optional. Without them (for example in the PGlite test database) nothing is
  -- sent.
  if to_regnamespace('net') is null or to_regnamespace('vault') is null then
    return new;
  end if;
  if not exists (select 1 from public.push_subscriptions s where s.user_id = new.recipient_id) then
    return new;
  end if;

  begin
    select ds.decrypted_secret into function_url
      from vault.decrypted_secrets ds where ds.name = 'push_function_url';
    select ds.decrypted_secret into push_secret
      from vault.decrypted_secrets ds where ds.name = 'push_secret';
    if function_url is null or push_secret is null then
      return new;
    end if;
    perform net.http_post(
      url := function_url,
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-push-secret', push_secret
      ),
      body := jsonb_build_object('notification_id', new.id),
      timeout_milliseconds := 5000
    );
  exception when others then
    raise warning 'push not queued for notification %: %', new.id, sqlerrm;
  end;
  return new;
end;
$$;

create trigger notifications_push
  after insert on public.notifications
  for each row execute function public.notify_push_on_notification();

-- pg_net is what makes the HTTP call. It is installed where the platform offers it; the block is
-- skipped where it does not (the PGlite test database), like the pg_cron block in the notifications
-- migration.
-- pg-net:begin
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net;
  end if;
end $$;
-- pg-net:end

-- ---------------------------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------------------------

revoke all on function
  public.save_push_subscription(text, text, text),
  public.remove_push_subscription(text),
  public.notify_push_on_notification()
  from public, anon, authenticated;

grant execute on function public.save_push_subscription(text, text, text),
  public.remove_push_subscription(text)
  to authenticated;
