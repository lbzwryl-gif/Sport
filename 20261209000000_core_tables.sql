-- FUTUREBODY - core tables for cloud accounts and sync.
--
-- Phase 1 runs entirely on the device (IndexedDB) and does not use this file. It is written and
-- tested now so the database design is settled before Phase 2 adds sign-in and sync.
--
-- Mirrors the device data model in src/core/db.ts and the limits in src/domain/validation.ts
-- (LIMITS). If a limit changes there, change it here in a NEW migration; never edit this one
-- after it has been applied to a project.
--
-- Rules every table follows:
--   * Every row belongs to one user (user_id, or id on profiles) and is deleted with that user.
--   * Row Level Security is on. A signed-in user can only see and change their own rows; the
--     anon role has no access at all.
--   * Ids are created on the device (UUID v4), so records can be created offline and synced later.
--   * Measurements and water entries are soft-deleted (deleted_at) so deletions can sync.
--   * Timestamps are written by the device. They are not overwritten here, because sync needs to
--     compare the device's own updated_at values.

-- ---------------------------------------------------------------------------------------------
-- profiles: one row per user, the same fields as the device profile
-- ---------------------------------------------------------------------------------------------
create table public.profiles (
  id                      uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  display_name            text not null,
  sex                     text not null,
  birth_date              date not null,
  height_cm               numeric(4, 1) not null,
  goal                    text not null,
  activity_level          text not null,
  training_days_per_week  smallint not null default 3,
  onboarding_completed_at timestamptz,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),

  constraint profiles_display_name_length check (char_length(btrim(display_name)) between 1 and 30),
  constraint profiles_sex_values check (sex in ('male', 'female')),
  constraint profiles_birth_date_floor check (birth_date >= date '1900-01-01'),
  constraint profiles_height_range check (height_cm between 120 and 230),
  constraint profiles_goal_values check (goal in ('lose_fat', 'maintain', 'gain_muscle')),
  constraint profiles_activity_values check (
    activity_level in ('sedentary', 'light', 'moderate', 'active', 'very_active')
  ),
  constraint profiles_training_days_range check (training_days_per_week between 0 and 7)
);

comment on table public.profiles is 'One row per user. Mirrors the Profile record kept on the device.';
comment on column public.profiles.sex is 'Biological sex: used only by the energy-use formula.';

-- The allowed age (14 to 100) depends on today's date, so it is checked by a trigger when the
-- birth date is written, not by a table constraint. It does not re-check unrelated updates:
-- someone who turns 101 can still change their name.
create function public.profiles_check_birth_date()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  years integer := date_part('year', age(current_date, new.birth_date));
begin
  if years < 14 or years > 100 then
    raise exception 'birth_date must give an age between 14 and 100' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke execute on function public.profiles_check_birth_date() from public, anon, authenticated;

create trigger profiles_check_birth_date
  before insert or update of birth_date on public.profiles
  for each row execute function public.profiles_check_birth_date();

-- ---------------------------------------------------------------------------------------------
-- daily_goals: calorie, macro and water targets, one row per day they start applying
-- ---------------------------------------------------------------------------------------------
create table public.daily_goals (
  id             uuid primary key,
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  effective_from date not null,
  calories       integer not null,
  protein_g      integer not null,
  carbs_g        integer not null,
  fat_g          integer not null,
  water_ml       integer not null,
  source         text not null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),

  constraint daily_goals_calories_range check (calories between 800 and 6000),
  constraint daily_goals_protein_range check (protein_g between 20 and 400),
  constraint daily_goals_carbs_range check (carbs_g between 0 and 900),
  constraint daily_goals_fat_range check (fat_g between 10 and 300),
  constraint daily_goals_water_range check (water_ml between 500 and 8000),
  constraint daily_goals_source_values check (source in ('auto', 'manual')),
  -- The device keeps one record per day: saving again on the same day replaces it.
  constraint daily_goals_one_per_day unique (user_id, effective_from)
);

comment on table public.daily_goals is 'Daily targets. The row with the latest effective_from on or before a day applies to that day.';

-- ---------------------------------------------------------------------------------------------
-- body_measurements: weight now; circumferences and custom measurements in Phase 2
-- ---------------------------------------------------------------------------------------------
create table public.body_measurements (
  id           uuid primary key,
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type         text not null,
  custom_label text,
  value        numeric(5, 1) not null,
  unit         text not null,
  measured_at  timestamptz not null,
  source       text not null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  deleted_at   timestamptz,

  constraint body_measurements_type_values check (type in ('weight', 'waist', 'chest', 'arm', 'thigh', 'custom')),
  constraint body_measurements_unit_values check (unit in ('kg', 'cm')),
  constraint body_measurements_source_values check (source in ('onboarding', 'manual')),
  constraint body_measurements_custom_label check (
    (type = 'custom' and char_length(btrim(coalesce(custom_label, ''))) between 1 and 40)
    or (type <> 'custom' and custom_label is null)
  ),
  -- Weight is always in kg and between 30 and 300. Other measurements are lengths: the exact
  -- limits per type are set in Phase 2, when the screen for them exists.
  constraint body_measurements_weight_range check (
    (type = 'weight' and unit = 'kg' and value between 30 and 300)
    or (type <> 'weight' and unit = 'cm' and value > 0 and value <= 400)
  )
);

comment on table public.body_measurements is 'Weight and body measurements. A deleted measurement keeps its row and sets deleted_at.';

create index body_measurements_user_type_time_idx
  on public.body_measurements (user_id, type, measured_at desc);

-- ---------------------------------------------------------------------------------------------
-- water_logs: one row per drink that was logged
-- ---------------------------------------------------------------------------------------------
create table public.water_logs (
  id         uuid primary key,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  day        date not null,
  amount_ml  integer not null,
  logged_at  timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,

  constraint water_logs_amount_range check (amount_ml between 50 and 2000)
);

comment on table public.water_logs is 'Entries are added or undone, never edited. An undone entry keeps its row and sets deleted_at.';
comment on column public.water_logs.day is 'The local calendar day on the device when the drink was logged.';

create index water_logs_user_day_idx on public.water_logs (user_id, day);

-- ---------------------------------------------------------------------------------------------
-- achievements: which ones a user has unlocked
-- ---------------------------------------------------------------------------------------------
create table public.achievements (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  code        text not null,
  unlocked_at timestamptz not null,

  primary key (user_id, code),
  constraint achievements_code_values check (code in ('profile_completed', 'water_goal_reached'))
);

comment on table public.achievements is 'An achievement can be taken back (for example an undone water entry), so a row can be deleted.';

-- ---------------------------------------------------------------------------------------------
-- Row Level Security: everyone sees and changes only their own rows. No policy exists for anon,
-- and the grants below give anon nothing, so signed-out visitors cannot read or write anything.
-- (select auth.uid()) is wrapped in a sub-select so the database evaluates it once per query.
-- ---------------------------------------------------------------------------------------------
alter table public.profiles          enable row level security;
alter table public.daily_goals       enable row level security;
alter table public.body_measurements enable row level security;
alter table public.water_logs        enable row level security;
alter table public.achievements      enable row level security;

revoke all on public.profiles, public.daily_goals, public.body_measurements, public.water_logs, public.achievements
  from anon;
grant select, insert, update, delete
  on public.profiles, public.daily_goals, public.body_measurements, public.water_logs, public.achievements
  to authenticated;

-- profiles (the row id is the user id)
create policy "profiles: read own"   on public.profiles for select to authenticated
  using ((select auth.uid()) = id);
create policy "profiles: insert own" on public.profiles for insert to authenticated
  with check ((select auth.uid()) = id);
create policy "profiles: update own" on public.profiles for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);
create policy "profiles: delete own" on public.profiles for delete to authenticated
  using ((select auth.uid()) = id);

-- daily_goals
create policy "daily_goals: read own"   on public.daily_goals for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "daily_goals: insert own" on public.daily_goals for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "daily_goals: update own" on public.daily_goals for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "daily_goals: delete own" on public.daily_goals for delete to authenticated
  using ((select auth.uid()) = user_id);

-- body_measurements
create policy "body_measurements: read own"   on public.body_measurements for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "body_measurements: insert own" on public.body_measurements for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "body_measurements: update own" on public.body_measurements for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "body_measurements: delete own" on public.body_measurements for delete to authenticated
  using ((select auth.uid()) = user_id);

-- water_logs
create policy "water_logs: read own"   on public.water_logs for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "water_logs: insert own" on public.water_logs for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "water_logs: update own" on public.water_logs for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "water_logs: delete own" on public.water_logs for delete to authenticated
  using ((select auth.uid()) = user_id);

-- achievements
create policy "achievements: read own"   on public.achievements for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "achievements: insert own" on public.achievements for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "achievements: update own" on public.achievements for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "achievements: delete own" on public.achievements for delete to authenticated
  using ((select auth.uid()) = user_id);
