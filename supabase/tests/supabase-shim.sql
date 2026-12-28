-- A minimal stand-in for the parts of hosted Supabase that the migrations rely on, so the RLS tests
-- can run in PGlite (plain Postgres in WebAssembly) without Docker or a network.
-- It is NOT Supabase: it has no GoTrue, no PostgREST, no Storage API, no Realtime. It provides the
-- roles, the `auth` and `storage` objects the policies reference, and the default privileges that
-- the real platform gives new tables and functions. Keep it small and faithful.

create role anon nologin noinherit;
create role authenticated nologin noinherit;
create role service_role nologin noinherit bypassrls;

-- ---- auth ------------------------------------------------------------------------------------

create schema auth;

create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text,
  -- Null until the person follows the confirmation link, as in GoTrue.
  email_confirmed_at timestamptz,
  raw_user_meta_data jsonb,
  created_at timestamptz not null default now()
);

-- Same bodies as the real functions: the claims come from PostgREST's per-request settings. A claims
-- setting that was set and then reset reads as an empty string, which counts as no claims.
create function auth.uid() returns uuid language sql stable as $$
  select nullif(
    coalesce(
      current_setting('request.jwt.claim.sub', true),
      (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
    ),
    ''
  )::uuid
$$;

create function auth.role() returns text language sql stable as $$
  select nullif(
    coalesce(
      current_setting('request.jwt.claim.role', true),
      (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role')
    ),
    ''
  )::text
$$;

grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid(), auth.role() to anon, authenticated, service_role;

-- ---- storage ---------------------------------------------------------------------------------

create schema storage;

create table storage.buckets (
  id text primary key,
  name text not null unique,
  owner uuid,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  public boolean default false,
  avif_autodetection boolean default false,
  file_size_limit bigint,
  allowed_mime_types text[],
  owner_id text
);

create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets (id),
  name text,
  owner uuid,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  last_accessed_at timestamptz default now(),
  metadata jsonb,
  path_tokens text[] generated always as (string_to_array(name, '/')) stored,
  version text,
  owner_id text,
  user_metadata jsonb
);

alter table storage.objects enable row level security;

-- Same behaviour as the real function: every path segment except the file name.
create function storage.foldername(name text) returns text[] language plpgsql as $$
declare
  _parts text[];
begin
  select string_to_array(name, '/') into _parts;
  return _parts[1:array_length(_parts, 1) - 1];
end
$$;

grant usage on schema storage to anon, authenticated, service_role;
grant all on storage.buckets, storage.objects to anon, authenticated, service_role;

-- ---- public ----------------------------------------------------------------------------------

grant usage on schema public to anon, authenticated, service_role;

-- What the production project does for a table created by the `postgres` role in `public`: the API
-- roles get no read or write access at all. `anon` and `authenticated` get nothing, and `service_role`
-- gets only truncate, references and trigger (checked on production with pg_default_acl). So every
-- read and write, the Edge Functions' included, needs a grant in a migration. The shim used to grant
-- everything here, which hid a missing grant: send-push could not read notifications on production
-- while every test passed (20261228100000_push_reads_notifications.sql).
alter default privileges in schema public grant truncate, references, trigger on tables to service_role;
