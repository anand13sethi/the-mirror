-- Phone pushes wait long enough to finish.
--
-- The trigger asks the send-push Edge Function over HTTP and waited 5 seconds. A cold start of the
-- function takes about 2.5 seconds, and the push services add more, so the call was often cut off
-- before the function answered: pg_net then records only a timeout, and the push is lost. The wait
-- is now 30 seconds. Nothing else changes: the same body, the same secret, the same failure rule
-- (a push that cannot be queued never stops the notification from being written).
--
-- create or replace keeps the trigger and the function's privileges as they were.

create or replace function public.notify_push_on_notification()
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
      timeout_milliseconds := 30000
    );
  exception when others then
    raise warning 'push not queued for notification %: %', new.id, sqlerrm;
  end;
  return new;
end;
$$;
