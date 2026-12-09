-- Stand-in for the parts of a Supabase project that the migration needs, for running the SQL tests
-- on plain PostgreSQL (for example in CI). A real Supabase project already has all of this: do not run it there.
--
--   createdb fbtest
--   psql -d fbtest -v ON_ERROR_STOP=1 -f supabase/tests/auth-shim.sql
--   psql -d fbtest -v ON_ERROR_STOP=1 -f supabase/migrations/20261209000000_core_tables.sql
--   psql -d fbtest -v ON_ERROR_STOP=1 -f supabase/tests/core_tables.test.sql

create role anon nologin noinherit;
create role authenticated nologin noinherit;
create role service_role nologin noinherit bypassrls;
create schema auth;
create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$$;
grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
-- Supabase's default privileges: new public tables are open to the API roles, RLS is the gate.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
