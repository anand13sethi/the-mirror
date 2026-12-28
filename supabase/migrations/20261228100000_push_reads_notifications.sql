-- Phone push never left the database's side on production: the send-push Edge Function could not read
-- the notifications it was asked to deliver.
--
-- The function runs as service_role. It reads public.notifications (which notification, for whom) and
-- public.push_subscriptions (that person's devices). The web push migration granted the second and
-- forgot the first. On production a table gets no read access for service_role unless a migration
-- grants it, so every call ended with "permission denied for table notifications" and the function
-- answered 500 send_failed. The in-app notifications were not affected.
--
-- The tests did not see it: the test database granted everything to service_role by default. It now
-- gives what production gives (supabase/tests/supabase-shim.sql), and web-push-db.test.mjs runs the
-- function's own reads as service_role.

-- Same pattern as push_subscriptions and photo_removals: nothing, then only what the function needs.
-- The function never writes a notification, so it gets read access only.
revoke all on public.notifications from service_role;
grant select on public.notifications to service_role;
