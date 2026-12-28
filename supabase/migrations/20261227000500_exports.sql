create table private.export_windows (
  owner_id uuid primary key references public.profiles (id) on delete cascade,
  started_at timestamptz not null,
  requests integer not null check (requests between 1 and 6)
);
alter table private.export_windows enable row level security;
revoke all on private.export_windows from public, anon, authenticated, service_role;

-- This function can only consume the current verified account's export quota.
-- The download itself reads all source data with the invoker's RLS privileges.
create function public.arus_reserve_export()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  requested_at timestamptz := statement_timestamp();
  expires_at timestamptz;
begin
  if not exists (
    select 1 from public.profiles p join auth.users u on u.id = p.id
    where p.id = actor and p.status = 'active' and u.email_confirmed_at is not null
  ) then
    raise exception 'not_found';
  end if;

  insert into private.export_windows as w (owner_id, started_at, requests)
  values (actor, requested_at, 1)
  on conflict (owner_id) do update set
    started_at = case when w.started_at + interval '60 seconds' <= requested_at
      then requested_at else w.started_at end,
    requests = case when w.started_at + interval '60 seconds' <= requested_at
      then 1 else w.requests + 1 end
  where w.started_at + interval '60 seconds' <= requested_at or w.requests < 6;

  if found then return 0; end if;
  select w.started_at + interval '60 seconds' into expires_at
  from private.export_windows w where w.owner_id = actor;
  return greatest(1, ceil(extract(epoch from expires_at - clock_timestamp()))::integer);
end;
$$;

create function public.arus_export(export_format text, input jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  from_date date;
  to_date date;
  wallet_filter uuid;
  category_filter uuid;
  kind_filter text := input ->> 'kind';
  note_filter text := input ->> 'q';
  retry_after integer;
  snapshot jsonb;
begin
  if not exists (select 1 from public.profiles p where p.id = actor) then
    raise exception 'not_found';
  end if;

  if export_format is null or export_format not in ('csv', 'json') or
     jsonb_typeof(input) is distinct from 'object' or
     input - array['from', 'to', 'wallet', 'category', 'kind', 'q'] <> '{}'::jsonb or
     (export_format = 'json' and input <> '{}'::jsonb) or
     kind_filter not in ('income', 'expense', 'transfer') or char_length(note_filter) > 500 then
    raise exception 'invalid_input';
  end if;
  if exists (select 1 from jsonb_each(input) e where jsonb_typeof(e.value) <> 'string') or
     (input ->> 'from') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or
     (input ->> 'to') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
    raise exception 'invalid_input';
  end if;

  begin
    from_date := (input ->> 'from')::date;
    to_date := (input ->> 'to')::date;
    wallet_filter := (input ->> 'wallet')::uuid;
    category_filter := (input ->> 'category')::uuid;
  exception when data_exception then
    raise exception 'invalid_input';
  end;

  if from_date > to_date then raise exception 'invalid_input'; end if;

  retry_after := public.arus_reserve_export();
  if retry_after > 0 then
    return jsonb_build_object('retry_after', retry_after);
  end if;

  if export_format = 'csv' then
    -- Same filters and ordering as arus_activity_list, without the cursor or a row limit.
    select jsonb_build_object('activities', coalesce(jsonb_agg(jsonb_build_object(
      'id', a.id, 'kind', a.kind, 'occurred_on', a.occurred_on,
      'wallet_id', a.wallet_id, 'destination_id', a.destination_id, 'category_id', a.category_id,
      'amount', a.amount::text, 'fee', a.fee::text, 'note', a.note
    ) order by a.occurred_on desc, a.created_at desc, a.id desc)
      filter (where a.id is not null), '[]'::jsonb))
    into snapshot
    from public.profiles p
    left join lateral (
      select a.* from public.activities a
      where a.owner_id = p.id
        and (from_date is null or a.occurred_on >= from_date)
        and (to_date is null or a.occurred_on <= to_date)
        and (wallet_filter is null or wallet_filter in (a.wallet_id, a.destination_id))
        and (category_filter is null or a.category_id = category_filter
          or (a.kind = 'transfer' and a.fee > 0 and exists (
            select 1 from public.categories c
            where c.owner_id = p.id and c.id = category_filter and c.system_code = 'transfer_fee'
          )))
        and (kind_filter is null or a.kind = kind_filter)
        and (note_filter is null or strpos(lower(a.note), lower(note_filter)) > 0)
    ) a on true
    where p.id = actor
    group by p.id;
  else
    select jsonb_build_object(
      'version', 1,
      'profile', jsonb_build_object('id', p.id, 'locale', p.locale, 'time_zone', p.time_zone,
        'theme', p.theme, 'onboarded_at', p.onboarded_at, 'created_at', p.created_at, 'updated_at', p.updated_at),
      'wallets', coalesce((select jsonb_agg(jsonb_build_object(
        'id', w.id, 'name', w.name, 'kind', w.kind, 'opened_on', w.opened_on,
        'opening_balance', w.opening_balance::text, 'archived_at', w.archived_at,
        'created_at', w.created_at, 'updated_at', w.updated_at
      ) order by w.created_at, w.id) from public.wallets w where w.owner_id = p.id), '[]'::jsonb),
      'categories', coalesce((select jsonb_agg(jsonb_build_object(
        'id', c.id, 'name', c.name, 'kind', c.kind, 'system_code', c.system_code,
        'archived_at', c.archived_at, 'created_at', c.created_at, 'updated_at', c.updated_at
      ) order by c.created_at, c.id) from public.categories c where c.owner_id = p.id), '[]'::jsonb),
      'activities', coalesce((select jsonb_agg(jsonb_build_object(
        'id', a.id, 'kind', a.kind, 'occurred_on', a.occurred_on,
        'wallet_id', a.wallet_id, 'destination_id', a.destination_id, 'category_id', a.category_id,
        'amount', a.amount::text, 'fee', a.fee::text, 'note', a.note,
        'created_at', a.created_at, 'updated_at', a.updated_at
      ) order by a.occurred_on desc, a.created_at desc, a.id desc)
        from public.activities a where a.owner_id = p.id), '[]'::jsonb)
    ) into snapshot
    from public.profiles p where p.id = actor;
  end if;

  if snapshot is null then raise exception 'not_found'; end if;
  return snapshot;
end;
$$;

revoke all on function public.arus_reserve_export(), public.arus_export(text, jsonb)
  from public, anon, authenticated, service_role;
grant execute on function public.arus_reserve_export(), public.arus_export(text, jsonb) to authenticated;
