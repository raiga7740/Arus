create schema private;
revoke all on schema private from public, anon, authenticated, service_role;

create function private.is_iana_time_zone(zone_name text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1 from pg_catalog.pg_timezone_names where name = zone_name
  );
$$;
revoke all on function private.is_iana_time_zone(text) from public, anon, authenticated, service_role;

create table public.profiles (
  id uuid primary key references auth.users (id),
  locale text not null default 'id' check (locale in ('id', 'en')),
  time_zone text not null default 'Asia/Jakarta' check (private.is_iana_time_zone(time_zone)),
  theme text not null default 'system' check (theme in ('system', 'light', 'dark')),
  status text not null default 'active' check (status in ('active', 'deleting')),
  onboarded_at timestamptz,
  ledger_version bigint not null default 0 check (ledger_version >= 0),
  version bigint not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
revoke all on public.profiles from public, anon, authenticated, service_role;

create table public.wallets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  kind text not null check (kind in ('cash', 'bank', 'digital')),
  opened_on date not null check (isfinite(opened_on)),
  opening_balance bigint not null check (opening_balance between 0 and 999999999999),
  archived_at timestamptz,
  version bigint not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, id)
);
alter table public.wallets enable row level security;
revoke all on public.wallets from public, anon, authenticated, service_role;

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  kind text not null check (kind in ('income', 'expense')),
  system_code text,
  archived_at timestamptz,
  version bigint not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, id),
  constraint categories_system_code_valid check (
    system_code is null or (system_code = 'transfer_fee' and kind = 'expense' and archived_at is null)
  )
);
alter table public.categories enable row level security;
revoke all on public.categories from public, anon, authenticated, service_role;

create table public.activities (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id),
  kind text not null check (kind in ('income', 'expense', 'transfer')),
  wallet_id uuid not null,
  destination_id uuid,
  category_id uuid,
  amount bigint not null check (amount between 1 and 999999999999),
  fee bigint not null default 0 check (fee between 0 and 999999999999),
  occurred_on date not null check (isfinite(occurred_on)),
  note text check (char_length(note) <= 500),
  version bigint not null default 1 check (version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint activities_wallet_fkey foreign key (owner_id, wallet_id)
    references public.wallets (owner_id, id),
  constraint activities_destination_fkey foreign key (owner_id, destination_id)
    references public.wallets (owner_id, id),
  constraint activities_category_fkey foreign key (owner_id, category_id)
    references public.categories (owner_id, id),
  constraint activities_kind_shape check (
    (kind = 'transfer' and destination_id is not null and destination_id <> wallet_id and category_id is null)
    or (kind in ('income', 'expense') and destination_id is null and category_id is not null and fee = 0)
  )
);
alter table public.activities enable row level security;
revoke all on public.activities from public, anon, authenticated, service_role;

create table public.operations (
  owner_id uuid not null references public.profiles (id),
  request_key uuid not null,
  request_digest text not null,
  result jsonb not null check (
    jsonb_typeof(result) = 'object'
    and result - array['status', 'id', 'version'] = '{}'::jsonb
  ),
  created_at timestamptz not null default now(),
  primary key (owner_id, request_key)
);
alter table public.operations enable row level security;
revoke all on public.operations from public, anon, authenticated, service_role;

create table private.deletion_requests (
  id uuid primary key default gen_random_uuid(),
  subject_id uuid,
  receipt_digest text not null unique,
  state text not null check (state in ('queued', 'running', 'retry', 'done')),
  attempts integer not null default 0 check (attempts >= 0),
  next_attempt_at timestamptz,
  requested_at timestamptz not null default now(),
  completed_at timestamptz,
  error_code text,
  constraint deletion_requests_done_releases_subject check (state <> 'done' or subject_id is null)
);
alter table private.deletion_requests enable row level security;
revoke all on private.deletion_requests from public, anon, authenticated, service_role;

create unique index wallets_active_name_key on public.wallets (owner_id, lower(btrim(name)))
  where archived_at is null;
create unique index categories_active_name_key on public.categories (owner_id, kind, lower(btrim(name)))
  where archived_at is null;
create unique index categories_system_code_key on public.categories (owner_id, system_code)
  where system_code is not null;
create index activities_history_idx on public.activities (owner_id, occurred_on desc, created_at desc, id desc);
create index activities_wallet_idx on public.activities (owner_id, wallet_id, occurred_on);
create index activities_destination_idx on public.activities (owner_id, destination_id, occurred_on);
create index activities_category_idx on public.activities (owner_id, category_id, occurred_on);
create index deletion_requests_schedule_idx on private.deletion_requests (state, next_attempt_at);
create unique index deletion_requests_pending_subject_key on private.deletion_requests (subject_id)
  where state <> 'done';

create policy profiles_select_owner on public.profiles for select to authenticated
  using (id = (select auth.uid()) and status = 'active');
create policy wallets_select_owner on public.wallets for select to authenticated
  using (
    owner_id = (select auth.uid())
    and exists (select 1 from public.profiles where id = wallets.owner_id and status = 'active')
  );
create policy categories_select_owner on public.categories for select to authenticated
  using (
    owner_id = (select auth.uid())
    and exists (select 1 from public.profiles where id = categories.owner_id and status = 'active')
  );
create policy activities_select_owner on public.activities for select to authenticated
  using (
    owner_id = (select auth.uid())
    and exists (select 1 from public.profiles where id = activities.owner_id and status = 'active')
  );
grant select on public.profiles, public.wallets, public.categories, public.activities to authenticated;

-- Database resets can leave cluster-wide roles in place.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'arus_profile_bootstrap') then
    create role arus_profile_bootstrap nologin nobypassrls;
  elsif exists (
    select 1 from pg_roles
    where rolname = 'arus_profile_bootstrap' and (rolcanlogin or rolsuper or rolbypassrls)
  ) then
    raise exception 'Unsafe privileges for arus_profile_bootstrap';
  end if;
end;
$$;
-- Temporarily allow the migration owner to assign function ownership.
grant arus_profile_bootstrap to current_user;
grant usage on schema public, private to arus_profile_bootstrap;
grant create on schema private to arus_profile_bootstrap;
grant execute on function private.is_iana_time_zone(text) to arus_profile_bootstrap;
grant insert (id) on public.profiles to arus_profile_bootstrap;
grant select (subject_id, state) on private.deletion_requests to arus_profile_bootstrap;

create policy profiles_insert_bootstrap on public.profiles for insert to arus_profile_bootstrap
  with check (status = 'active' and onboarded_at is null and ledger_version = 0 and version = 1);
create policy deletion_requests_select_bootstrap on private.deletion_requests for select to arus_profile_bootstrap
  using (state <> 'done');

create function private.bootstrap_verified_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from private.deletion_requests
    where subject_id = new.id and state <> 'done'
  ) then
    insert into public.profiles (id) values (new.id) on conflict do nothing;
  end if;

  return new;
end;
$$;
revoke all on function private.bootstrap_verified_profile() from public, anon, authenticated, service_role;

create trigger arus_bootstrap_profile_after_insert
  after insert on auth.users
  for each row when (new.email_confirmed_at is not null)
  execute function private.bootstrap_verified_profile();
create trigger arus_bootstrap_profile_after_email_confirmation
  after update of email_confirmed_at on auth.users
  for each row when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
  execute function private.bootstrap_verified_profile();

alter function private.bootstrap_verified_profile() owner to arus_profile_bootstrap;
revoke create on schema private from arus_profile_bootstrap;
revoke arus_profile_bootstrap from current_user;
