-- Phone push, hardened and cheaper (docs/features/notifications.md, "Phone notifications").
--
-- 1. A push address must belong to a real push service. The endpoint is the address the Edge Function
--    sends to, and a member chooses it, so without this a member could make the function call any
--    https address. Only Apple, Google, Mozilla and Microsoft push hosts are accepted. The same list is
--    in supabase/functions/send-push/web-push.ts (isAllowedPushEndpoint); change both together.
-- 2. One push request per event, not one per notification. The trigger on notifications now runs once
--    per statement, with a transition table, and sends one request that lists every new notification id.
--    A weekly report that notifies the whole group is one request, not one per member.

-- ---------------------------------------------------------------------------------------------
-- 1. Only real push services
-- ---------------------------------------------------------------------------------------------

-- A row on any other host cannot be a real browser subscription. The owner's own devices are on
-- these hosts, so they are kept and keep working.
delete from public.push_subscriptions s
  where s.endpoint !~* '^https://(web\.push\.apple\.com|fcm\.googleapis\.com|([a-z0-9-]+\.)+push\.services\.mozilla\.com|([a-z0-9-]+\.)+notify\.windows\.com)(:443)?/';

-- The host must be followed straight away by a slash (or the default port), so a trick such as
-- https://web.push.apple.com@other.example/ is refused: its host is not on the list.
alter table public.push_subscriptions
  add constraint push_subscriptions_endpoint_host_check check (
    endpoint ~* '^https://(web\.push\.apple\.com|fcm\.googleapis\.com|([a-z0-9-]+\.)+push\.services\.mozilla\.com|([a-z0-9-]+\.)+notify\.windows\.com)(:443)?/'
  );

-- ---------------------------------------------------------------------------------------------
-- 2. One request per statement
-- ---------------------------------------------------------------------------------------------

drop trigger notifications_push on public.notifications;
drop function public.notify_push_on_notification();

-- Asks the send-push Edge Function to deliver every notification this statement wrote, for the
-- recipients who have a device. The body lists the ids (a hundred at most per request); the function
-- reads the rest with the service role. Failures never stop the notifications from being written: the
-- in-app notification is the record, and push is a bonus. The timeout is the 30 seconds of
-- 20261225000000_push_timeout.sql.
create function public.notify_push_on_notifications()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  function_url text;
  push_secret text;
  ids uuid[];
  chunk integer;
begin
  -- pg_net and Vault are optional. Without them (for example in the PGlite test database) nothing is
  -- sent.
  if to_regnamespace('net') is null or to_regnamespace('vault') is null then
    return null;
  end if;

  select array_agg(n.id order by n.id) into ids
    from new_rows n
    where exists (select 1 from public.push_subscriptions s where s.user_id = n.recipient_id);
  if ids is null then
    return null;
  end if;

  begin
    select ds.decrypted_secret into function_url
      from vault.decrypted_secrets ds where ds.name = 'push_function_url';
    select ds.decrypted_secret into push_secret
      from vault.decrypted_secrets ds where ds.name = 'push_secret';
    if function_url is null or push_secret is null then
      return null;
    end if;
    for chunk in 0 .. (cardinality(ids) - 1) / 100 loop
      perform net.http_post(
        url := function_url,
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-push-secret', push_secret
        ),
        body := jsonb_build_object(
          'notification_ids', to_jsonb(ids[chunk * 100 + 1 : (chunk + 1) * 100])
        ),
        timeout_milliseconds := 30000
      );
    end loop;
  exception when others then
    raise warning 'push not queued for % notifications: %', cardinality(ids), sqlerrm;
  end;
  return null;
end;
$$;

create trigger notifications_push
  after insert on public.notifications
  referencing new table as new_rows
  for each statement execute function public.notify_push_on_notifications();

revoke all on function public.notify_push_on_notifications() from public, anon, authenticated;
