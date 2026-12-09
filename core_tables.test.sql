-- Checks for supabase/migrations/20261209000000_core_tables.sql
--
-- What it proves: the limits in the database match the app's limits, every table is closed to
-- signed-out visitors, and one user can never read or change another user's rows.
--
-- How to run (against a database where the migration has been applied, for example the local
-- one started by `supabase start`):
--
--   psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -v ON_ERROR_STOP=1 \
--        -f supabase/tests/core_tables.test.sql
--
-- Everything happens inside one transaction that is rolled back at the end, so nothing is left
-- behind. A failing check stops the run with a message that starts with the check's name.
-- Do not run this against a project that holds real data: it creates two temporary users.

\set ON_ERROR_STOP on
-- The checks below print one empty row each; hide them and show only the final summary.
-- (On Windows, change /dev/null to NUL.)
\o /dev/null
begin;

create schema tests;
grant usage on schema tests to public;
create table tests.log (label text not null);
grant insert on tests.log to public;

-- Runs a statement that must fail with the given SQLSTATE (or one of several, separated by |).
-- 42501 = permission denied or row-level security, 23514 = check constraint,
-- 23505 = duplicate key, 23502 = missing required value.
create function tests.fails_with(label text, statement text, expected_state text) returns void
language plpgsql as $$
declare
  got text;
  msg text;
begin
  begin
    execute statement;
  exception when others then
    get stacked diagnostics got = returned_sqlstate, msg = message_text;
    if not (got = any (string_to_array(expected_state, '|'))) then
      raise exception '[%] expected SQLSTATE % but got % (%)', label, expected_state, got, msg;
    end if;
    insert into tests.log values (label);
    return;
  end;
  raise exception '[%] expected SQLSTATE % but the statement succeeded', label, expected_state;
end;
$$;

-- Runs a statement that must succeed.
create function tests.succeeds(label text, statement text) returns void
language plpgsql as $$
declare
  msg text;
begin
  begin
    execute statement;
  exception when others then
    get stacked diagnostics msg = message_text;
    raise exception '[%] failed: %', label, msg;
  end;
  insert into tests.log values (label);
end;
$$;

-- Runs an update or delete and checks how many rows it changed.
create function tests.rows_affected(label text, statement text, expected bigint) returns void
language plpgsql as $$
declare
  n bigint;
begin
  execute statement;
  get diagnostics n = row_count;
  if n <> expected then
    raise exception '[%] expected % row(s) changed but % were', label, expected, n;
  end if;
  insert into tests.log values (label);
end;
$$;

create function tests.is(label text, actual anyelement, expected anyelement) returns void
language plpgsql as $$
begin
  if actual is distinct from expected then
    raise exception '[%] expected % but got %', label, expected, actual;
  end if;
  insert into tests.log values (label);
end;
$$;

-- Switch who the following statements run as. Supabase reads the user id from the JWT claims.
create function tests.as_user(uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', uid::text, true);
  execute 'set local role authenticated';
end;
$$;

create function tests.as_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
  execute 'set local role anon';
end;
$$;

create function tests.as_admin() returns void language plpgsql as $$
begin
  execute 'reset role';
end;
$$;

-- Two users. Ids are fixed so the statements below can refer to them.
insert into auth.users (id) values
  ('a0000000-0000-4000-8000-00000000000a'),
  ('b0000000-0000-4000-8000-00000000000b');

-- =============================================================================================
-- Structure: row level security is on everywhere, with four policies per table, all for signed-in users
-- =============================================================================================
select tests.is(
  'row level security is enabled on all five tables',
  (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relrowsecurity
      and c.relname in ('profiles', 'daily_goals', 'body_measurements', 'water_logs', 'achievements')),
  5::bigint);

select tests.is(
  'every table has exactly four policies',
  (select count(*) from (
     select tablename from pg_policies
      where schemaname = 'public'
        and tablename in ('profiles', 'daily_goals', 'body_measurements', 'water_logs', 'achievements')
      group by tablename having count(*) = 4) t),
  5::bigint);

select tests.is(
  'every policy is for the authenticated role only',
  (select count(*) from pg_policies
    where schemaname = 'public'
      and tablename in ('profiles', 'daily_goals', 'body_measurements', 'water_logs', 'achievements')
      and roles <> '{authenticated}'::name[]),
  0::bigint);

-- =============================================================================================
-- User A: a complete, valid set of data
-- =============================================================================================
select tests.as_user('a0000000-0000-4000-8000-00000000000a');

select tests.succeeds('A can create a profile (id defaults to the signed-in user)', $q$
  insert into public.profiles (display_name, sex, birth_date, height_cm, goal, activity_level, training_days_per_week, onboarding_completed_at)
  values ('דני', 'male', '1996-06-15', 180, 'lose_fat', 'moderate', 4, now())$q$);

select tests.succeeds('A can save daily targets', $q$
  insert into public.daily_goals (id, effective_from, calories, protein_g, carbs_g, fat_g, water_ml, source)
  values (gen_random_uuid(), current_date, 2350, 160, 280, 65, 2800, 'auto')$q$);

select tests.succeeds('A can save a weight', $q$
  insert into public.body_measurements (id, type, value, unit, measured_at, source)
  values (gen_random_uuid(), 'weight', 80.5, 'kg', now(), 'onboarding')$q$);

select tests.succeeds('A can log water', $q$
  insert into public.water_logs (id, day, amount_ml, logged_at)
  values (gen_random_uuid(), current_date, 250, now())$q$);

select tests.succeeds('A can unlock an achievement', $q$
  insert into public.achievements (code, unlocked_at) values ('profile_completed', now())$q$);

select tests.is('A sees the rows just created', (select count(*) from public.profiles), 1::bigint);
select tests.is('defaults: created_at and updated_at are filled in',
  (select created_at is not null and updated_at is not null from public.profiles), true);

-- =============================================================================================
-- Limits: the same ranges as src/domain/validation.ts (LIMITS)
-- =============================================================================================
-- profiles
select tests.fails_with('name cannot be empty',   $q$update public.profiles set display_name = ''$q$, '23514');
select tests.fails_with('name cannot be blank',   $q$update public.profiles set display_name = '   '$q$, '23514');
select tests.fails_with('name is limited to 30 characters', format('update public.profiles set display_name = %L', repeat('א', 31)), '23514');
select tests.succeeds('a 30 character name is fine', format('update public.profiles set display_name = %L', repeat('א', 30)));
select tests.fails_with('height below 120',  $q$update public.profiles set height_cm = 119.9$q$, '23514');
select tests.fails_with('height above 230',  $q$update public.profiles set height_cm = 230.1$q$, '23514');
select tests.succeeds('height 120 and 230 are fine', $q$update public.profiles set height_cm = 120$q$);
select tests.succeeds('height 230 is fine',          $q$update public.profiles set height_cm = 230$q$);
select tests.fails_with('unknown sex',       $q$update public.profiles set sex = 'other'$q$, '23514');
select tests.fails_with('unknown goal',      $q$update public.profiles set goal = 'bulk'$q$, '23514');
select tests.fails_with('unknown activity',  $q$update public.profiles set activity_level = 'extreme'$q$, '23514');
select tests.fails_with('training days above 7', $q$update public.profiles set training_days_per_week = 8$q$, '23514');
select tests.fails_with('training days below 0', $q$update public.profiles set training_days_per_week = -1$q$, '23514');
select tests.succeeds('training days 0 and 7 are fine', $q$update public.profiles set training_days_per_week = 7$q$);
select tests.fails_with('birth date before 1900', $q$update public.profiles set birth_date = '1899-12-31'$q$, '23514');

-- age limits are checked by a trigger because they depend on today's date
select tests.fails_with('13 years old is too young',
  $q$update public.profiles set birth_date = (current_date - interval '14 years' + interval '1 day')::date$q$, '23514');
select tests.succeeds('exactly 14 years old is fine',
  $q$update public.profiles set birth_date = (current_date - interval '14 years')::date$q$);
select tests.succeeds('exactly 100 years old is fine',
  $q$update public.profiles set birth_date = (current_date - interval '100 years')::date$q$);
select tests.fails_with('101 years old is too old',
  $q$update public.profiles set birth_date = (current_date - interval '101 years')::date$q$, '23514');
select tests.succeeds('back to a normal birth date', $q$update public.profiles set birth_date = '1996-06-15'$q$);

-- daily_goals
select tests.fails_with('one targets row per day', $q$
  insert into public.daily_goals (id, effective_from, calories, protein_g, carbs_g, fat_g, water_ml, source)
  values (gen_random_uuid(), current_date, 2000, 150, 200, 60, 2500, 'manual')$q$, '23505');
select tests.fails_with('calories below 800',   $q$update public.daily_goals set calories = 799$q$, '23514');
select tests.fails_with('calories above 6000',  $q$update public.daily_goals set calories = 6001$q$, '23514');
select tests.fails_with('protein below 20',     $q$update public.daily_goals set protein_g = 19$q$, '23514');
select tests.fails_with('protein above 400',    $q$update public.daily_goals set protein_g = 401$q$, '23514');
select tests.fails_with('carbs below 0',        $q$update public.daily_goals set carbs_g = -1$q$, '23514');
select tests.succeeds('carbs may be 0',         $q$update public.daily_goals set carbs_g = 0$q$);
select tests.fails_with('carbs above 900',      $q$update public.daily_goals set carbs_g = 901$q$, '23514');
select tests.fails_with('fat below 10',         $q$update public.daily_goals set fat_g = 9$q$, '23514');
select tests.fails_with('fat above 300',        $q$update public.daily_goals set fat_g = 301$q$, '23514');
select tests.fails_with('water below 500',      $q$update public.daily_goals set water_ml = 499$q$, '23514');
select tests.fails_with('water above 8000',     $q$update public.daily_goals set water_ml = 8001$q$, '23514');
select tests.fails_with('unknown targets source', $q$update public.daily_goals set source = 'ai'$q$, '23514');
select tests.succeeds('limits themselves are accepted',
  $q$update public.daily_goals set calories = 800, protein_g = 400, carbs_g = 900, fat_g = 10, water_ml = 8000$q$);
select tests.succeeds('restore the targets', $q$update public.daily_goals set calories = 2350, protein_g = 160, carbs_g = 280, fat_g = 65, water_ml = 2800$q$);

-- body_measurements
select tests.fails_with('weight below 30 kg',  $q$update public.body_measurements set value = 29.9$q$, '23514');
select tests.fails_with('weight above 300 kg', $q$update public.body_measurements set value = 300.1$q$, '23514');
select tests.fails_with('weight must be in kg', $q$update public.body_measurements set unit = 'cm'$q$, '23514');
select tests.succeeds('weight limits are accepted', $q$update public.body_measurements set value = 30$q$);
select tests.succeeds('300 kg is accepted',         $q$update public.body_measurements set value = 300$q$);
select tests.succeeds('restore the weight',          $q$update public.body_measurements set value = 80.5$q$);
select tests.succeeds('a waist measurement in cm is fine', $q$
  insert into public.body_measurements (id, type, value, unit, measured_at, source)
  values (gen_random_uuid(), 'waist', 85, 'cm', now(), 'manual')$q$);
select tests.fails_with('a waist cannot be in kg', $q$
  insert into public.body_measurements (id, type, value, unit, measured_at, source)
  values (gen_random_uuid(), 'waist', 85, 'kg', now(), 'manual')$q$, '23514');
select tests.fails_with('a length cannot be zero', $q$
  insert into public.body_measurements (id, type, value, unit, measured_at, source)
  values (gen_random_uuid(), 'chest', 0, 'cm', now(), 'manual')$q$, '23514');
select tests.fails_with('unknown measurement type', $q$
  insert into public.body_measurements (id, type, value, unit, measured_at, source)
  values (gen_random_uuid(), 'height', 180, 'cm', now(), 'manual')$q$, '23514');
select tests.fails_with('unknown measurement source', $q$
  insert into public.body_measurements (id, type, value, unit, measured_at, source)
  values (gen_random_uuid(), 'waist', 85, 'cm', now(), 'import')$q$, '23514');
select tests.fails_with('a custom measurement needs a label', $q$
  insert into public.body_measurements (id, type, value, unit, measured_at, source)
  values (gen_random_uuid(), 'custom', 30, 'cm', now(), 'manual')$q$, '23514');
select tests.succeeds('a custom measurement with a label is fine', $q$
  insert into public.body_measurements (id, type, custom_label, value, unit, measured_at, source)
  values (gen_random_uuid(), 'custom', 'צוואר', 38, 'cm', now(), 'manual')$q$);
select tests.fails_with('only custom measurements have a label', $q$
  insert into public.body_measurements (id, type, custom_label, value, unit, measured_at, source)
  values (gen_random_uuid(), 'arm', 'x', 35, 'cm', now(), 'manual')$q$, '23514');
select tests.fails_with('a measurement needs a time', $q$
  insert into public.body_measurements (id, type, value, unit, source) values (gen_random_uuid(), 'waist', 85, 'cm', 'manual')$q$, '23502');

-- soft delete keeps the row
select tests.rows_affected('A can mark a measurement as deleted',
  $q$update public.body_measurements set deleted_at = now() where type = 'waist'$q$, 1);
select tests.is('a soft-deleted measurement is still stored',
  (select count(*) from public.body_measurements where type = 'waist' and deleted_at is not null), 1::bigint);

-- water_logs
select tests.fails_with('a drink below 50 ml',  $q$update public.water_logs set amount_ml = 49$q$, '23514');
select tests.fails_with('a drink above 2000 ml', $q$update public.water_logs set amount_ml = 2001$q$, '23514');
select tests.succeeds('50 and 2000 ml are accepted', $q$update public.water_logs set amount_ml = 2000$q$);
select tests.succeeds('restore the drink', $q$update public.water_logs set amount_ml = 250$q$);
select tests.fails_with('a drink needs a day', $q$
  insert into public.water_logs (id, amount_ml, logged_at) values (gen_random_uuid(), 250, now())$q$, '23502');

-- achievements
select tests.fails_with('an achievement can only be unlocked once', $q$
  insert into public.achievements (code, unlocked_at) values ('profile_completed', now())$q$, '23505');
select tests.fails_with('unknown achievement', $q$
  insert into public.achievements (code, unlocked_at) values ('marathon', now())$q$, '23514');
select tests.rows_affected('an achievement can be taken back', $q$delete from public.achievements where code = 'profile_completed'$q$, 1);
select tests.succeeds('and unlocked again', $q$insert into public.achievements (code, unlocked_at) values ('profile_completed', now())$q$);

-- =============================================================================================
-- User B: sees nothing of A, and cannot reach A's data in any way
-- =============================================================================================
select tests.as_admin();
select tests.as_user('b0000000-0000-4000-8000-00000000000b');

select tests.is('B sees no profiles of A',     (select count(*) from public.profiles), 0::bigint);
select tests.is('B sees no targets of A',      (select count(*) from public.daily_goals), 0::bigint);
select tests.is('B sees no measurements of A', (select count(*) from public.body_measurements), 0::bigint);
select tests.is('B sees no water logs of A',   (select count(*) from public.water_logs), 0::bigint);
select tests.is('B sees no achievements of A', (select count(*) from public.achievements), 0::bigint);

select tests.rows_affected('B cannot update the profile of A',      $q$update public.profiles set display_name = 'hacked'$q$, 0);
select tests.rows_affected('B cannot update measurements of A',     $q$update public.body_measurements set value = 31$q$, 0);
select tests.rows_affected('B cannot delete targets of A',          $q$delete from public.daily_goals$q$, 0);
select tests.rows_affected('B cannot delete water logs of A',       $q$delete from public.water_logs$q$, 0);
select tests.rows_affected('B cannot delete achievements of A',     $q$delete from public.achievements$q$, 0);

select tests.fails_with('B cannot create a profile for A', $q$
  insert into public.profiles (id, display_name, sex, birth_date, height_cm, goal, activity_level)
  values ('a0000000-0000-4000-8000-00000000000a', 'x', 'male', '1996-06-15', 180, 'maintain', 'light')$q$, '42501');
select tests.fails_with('B cannot save targets for A', $q$
  insert into public.daily_goals (id, user_id, effective_from, calories, protein_g, carbs_g, fat_g, water_ml, source)
  values (gen_random_uuid(), 'a0000000-0000-4000-8000-00000000000a', current_date + 1, 2000, 150, 200, 60, 2500, 'manual')$q$, '42501');
select tests.fails_with('B cannot add a measurement for A', $q$
  insert into public.body_measurements (id, user_id, type, value, unit, measured_at, source)
  values (gen_random_uuid(), 'a0000000-0000-4000-8000-00000000000a', 'weight', 70, 'kg', now(), 'manual')$q$, '42501');
select tests.fails_with('B cannot log water for A', $q$
  insert into public.water_logs (id, user_id, day, amount_ml, logged_at)
  values (gen_random_uuid(), 'a0000000-0000-4000-8000-00000000000a', current_date, 250, now())$q$, '42501');
select tests.fails_with('B cannot unlock an achievement for A', $q$
  insert into public.achievements (user_id, code, unlocked_at)
  values ('a0000000-0000-4000-8000-00000000000a', 'water_goal_reached', now())$q$, '42501');

-- B's own data works the same way
select tests.succeeds('B can create a profile', $q$
  insert into public.profiles (display_name, sex, birth_date, height_cm, goal, activity_level)
  values ('נועה', 'female', '1999-03-02', 165, 'maintain', 'light')$q$);
select tests.succeeds('B can log water', $q$
  insert into public.water_logs (id, day, amount_ml, logged_at) values (gen_random_uuid(), current_date, 500, now())$q$);
select tests.succeeds('B can add a weight', $q$
  insert into public.body_measurements (id, type, value, unit, measured_at, source)
  values (gen_random_uuid(), 'weight', 62.3, 'kg', now(), 'manual')$q$);

-- a row cannot be handed over to someone else
select tests.fails_with('B cannot move a water log to A', $q$update public.water_logs set user_id = 'a0000000-0000-4000-8000-00000000000a'$q$, '42501');
select tests.fails_with('B cannot move a measurement to A', $q$update public.body_measurements set user_id = 'a0000000-0000-4000-8000-00000000000a'$q$, '42501');
select tests.fails_with('B cannot change the id of their profile to A', $q$update public.profiles set id = 'a0000000-0000-4000-8000-00000000000a'$q$, '42501');

select tests.is('B sees exactly their own profile', (select count(*) from public.profiles), 1::bigint);
select tests.is('B sees exactly their own water log', (select count(*) from public.water_logs), 1::bigint);

-- =============================================================================================
-- Signed-out visitors (anon) and signed-in sessions without a user id
-- =============================================================================================
select tests.as_admin();
select tests.as_anon();

select tests.fails_with('anon cannot read profiles',     $q$select * from public.profiles$q$, '42501');
select tests.fails_with('anon cannot read targets',      $q$select * from public.daily_goals$q$, '42501');
select tests.fails_with('anon cannot read measurements', $q$select * from public.body_measurements$q$, '42501');
select tests.fails_with('anon cannot read water logs',   $q$select * from public.water_logs$q$, '42501');
select tests.fails_with('anon cannot read achievements', $q$select * from public.achievements$q$, '42501');
select tests.fails_with('anon cannot write', $q$
  insert into public.water_logs (id, user_id, day, amount_ml, logged_at)
  values (gen_random_uuid(), 'a0000000-0000-4000-8000-00000000000a', current_date, 250, now())$q$, '42501');

select tests.as_admin();
select set_config('request.jwt.claims', '', true);
select set_config('request.jwt.claim.sub', '', true);
set local role authenticated;
select tests.is('a signed-in session without a user id sees nothing', (select count(*) from public.water_logs), 0::bigint);
select tests.fails_with('and cannot write without a user id', $q$
  insert into public.water_logs (id, day, amount_ml, logged_at) values (gen_random_uuid(), current_date, 250, now())$q$, '42501|23502');
select tests.as_admin();

-- =============================================================================================
-- Birth date trigger only reacts to the birth date
-- =============================================================================================
alter table public.profiles disable trigger profiles_check_birth_date;
update public.profiles set birth_date = (current_date - interval '120 years')::date
  where id = 'a0000000-0000-4000-8000-00000000000a';
alter table public.profiles enable trigger profiles_check_birth_date;

select tests.as_user('a0000000-0000-4000-8000-00000000000a');
select tests.succeeds('changing the name still works when the stored age is out of range',
  $q$update public.profiles set display_name = 'דני כהן'$q$);
select tests.as_admin();

-- =============================================================================================
-- Deleting a user deletes all of their data, and nobody else's
-- =============================================================================================
delete from auth.users where id = 'b0000000-0000-4000-8000-00000000000b';
select tests.is('B''s profile is gone', (select count(*) from public.profiles where id = 'b0000000-0000-4000-8000-00000000000b'), 0::bigint);
select tests.is('B''s water logs are gone', (select count(*) from public.water_logs where user_id = 'b0000000-0000-4000-8000-00000000000b'), 0::bigint);
select tests.is('B''s measurements are gone', (select count(*) from public.body_measurements where user_id = 'b0000000-0000-4000-8000-00000000000b'), 0::bigint);
select tests.is('A''s data is untouched', (select count(*) from public.water_logs where user_id = 'a0000000-0000-4000-8000-00000000000a'), 1::bigint);

delete from auth.users where id = 'a0000000-0000-4000-8000-00000000000a';
select tests.is('deleting A leaves no rows behind',
  (select (select count(*) from public.profiles) + (select count(*) from public.daily_goals)
        + (select count(*) from public.body_measurements) + (select count(*) from public.water_logs)
        + (select count(*) from public.achievements)), 0::bigint);

\o
select format('%s checks passed', count(*)) as result from tests.log;

rollback;
