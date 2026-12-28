create view public.activity_details with (security_invoker = true) as
select a.owner_id, a.id, a.kind, a.wallet_id, a.destination_id, a.category_id,
       source.name as wallet_name, destination.name as destination_name, category.name as category_name,
       a.amount::text as amount, a.fee::text as fee, a.occurred_on, a.note,
       a.version::text as version, a.created_at, a.updated_at
from public.activities a
join public.wallets source on (source.owner_id, source.id) = (a.owner_id, a.wallet_id)
left join public.wallets destination on (destination.owner_id, destination.id) = (a.owner_id, a.destination_id)
left join public.categories category on (category.owner_id, category.id) = (a.owner_id, a.category_id);

revoke all on public.activity_details from public, anon, authenticated, service_role;
grant select on public.activity_details to authenticated;

create function public.arus_activity_get(activity_id uuid)
returns jsonb
language sql stable
set search_path = ''
as $$
  select to_jsonb(a) - 'owner_id'
  from public.activity_details a
  where a.owner_id = (select auth.uid()) and a.id = activity_id;
$$;

create function public.arus_activity_list(input jsonb)
returns jsonb
language plpgsql stable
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
  cursor_value text := input ->> 'cursor';
  cursor_date date;
  cursor_created timestamptz;
  cursor_id uuid;
  fee_category uuid;
begin
  if actor is null or not exists (select 1 from public.profiles p where p.id = actor) then
    return null;
  end if;

  if jsonb_typeof(input) is distinct from 'object' or
     input - array['from', 'to', 'wallet', 'category', 'kind', 'q', 'cursor'] <> '{}'::jsonb or
     kind_filter not in ('income', 'expense', 'transfer') or char_length(note_filter) > 500 then
    raise exception 'invalid_input';
  end if;

  begin
    from_date := (input ->> 'from')::date;
    to_date := (input ->> 'to')::date;
    wallet_filter := (input ->> 'wallet')::uuid;
    category_filter := (input ->> 'category')::uuid;
    if cursor_value is not null then
      if cardinality(string_to_array(cursor_value, '|')) <> 3 then
        raise exception 'invalid_input';
      end if;
      cursor_date := split_part(cursor_value, '|', 1)::date;
      cursor_created := split_part(cursor_value, '|', 2)::timestamptz;
      cursor_id := split_part(cursor_value, '|', 3)::uuid;
    end if;
  exception when data_exception then
    raise exception 'invalid_input';
  end;

  if from_date > to_date then
    raise exception 'invalid_input';
  end if;

  if category_filter is not null then
    select c.id into fee_category from public.categories c
    where c.owner_id = actor and c.id = category_filter and c.system_code = 'transfer_fee';
  end if;

  return (
    with filtered as not materialized (
      select a.* from public.activity_details a
      where a.owner_id = actor
        and (from_date is null or a.occurred_on >= from_date)
        and (to_date is null or a.occurred_on <= to_date)
        and (wallet_filter is null or wallet_filter in (a.wallet_id, a.destination_id))
        and (category_filter is null or a.category_id = category_filter
          or (fee_category is not null and a.kind = 'transfer' and a.fee::bigint > 0))
        and (kind_filter is null or a.kind = kind_filter)
        and (note_filter is null or strpos(lower(a.note), lower(note_filter)) > 0)
    ), matching as (
      select f.* from filtered f
      where cursor_id is null or (f.occurred_on, f.created_at, f.id) < (cursor_date, cursor_created, cursor_id)
      order by f.occurred_on desc, f.created_at desc, f.id desc
      limit 26
    ), page as (
      select m.* from matching m order by m.occurred_on desc, m.created_at desc, m.id desc limit 25
    )
    select jsonb_build_object(
      'activities', coalesce((select jsonb_agg(to_jsonb(p) - 'owner_id'
        order by p.occurred_on desc, p.created_at desc, p.id desc) from page p), '[]'::jsonb),
      'fee_subtotal', case when fee_category is not null then
        (select coalesce(sum(f.fee::numeric), 0)::text from filtered f) end,
      'next_cursor', case when (select count(*) from matching) > 25 then (
        select to_char(p.occurred_on, 'YYYY-MM-DD') || '|' ||
          to_char(p.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') || '|' || p.id::text
        from page p order by p.occurred_on, p.created_at, p.id limit 1
      ) end
    )
  );
end;
$$;

create function public.arus_monthly_report(report_month text default null)
returns jsonb
language plpgsql stable
set search_path = ''
as $$
declare
  actor uuid := auth.uid();
  first_day date;
  next_month date;
begin
  select date_trunc('month', statement_timestamp() at time zone p.time_zone)::date into first_day
  from public.profiles p where p.id = actor;
  if not found then return null; end if;

  if report_month is not null then
    if report_month !~ '^[0-9]{4}-(0[1-9]|1[0-2])$' or left(report_month, 4) = '0000' then
      raise exception 'invalid_input';
    end if;
    first_day := (report_month || '-01')::date;
  end if;
  next_month := (first_day + interval '1 month')::date;

  return (
    with in_month as (
      select a.kind, a.category_id, a.amount, a.fee
      from public.activities a where a.owner_id = actor and a.occurred_on >= first_day and a.occurred_on < next_month
    ), parts as (
      select a.kind, a.category_id, a.amount from in_month a where a.kind in ('income', 'expense')
      union all
      select 'expense', c.id, a.fee from in_month a
      join public.categories c on c.owner_id = actor and c.system_code = 'transfer_fee'
      where a.kind = 'transfer' and a.fee > 0
    ), totals as (
      select coalesce(sum(p.amount) filter (where p.kind = 'income'), 0) as income,
             coalesce(sum(p.amount) filter (where p.kind = 'expense'), 0) as expense from parts p
    ), breakdown as (
      select c.id as category_id, c.name, sum(p.amount) as total
      from parts p join public.categories c on c.owner_id = actor and c.id = p.category_id
      where p.kind = 'expense' group by c.id, c.name
    )
    select jsonb_build_object(
      'month', to_char(first_day, 'YYYY-MM'), 'income', t.income::text,
      'expense', t.expense::text, 'net', (t.income - t.expense)::text,
      'categories', coalesce((select jsonb_agg(jsonb_build_object(
        'category_id', b.category_id, 'name', b.name, 'total', b.total::text
      ) order by b.total desc, b.name, b.category_id) from breakdown b), '[]'::jsonb)
    ) from totals t
  );
end;
$$;

create function public.arus_dashboard()
returns jsonb
language sql stable
set search_path = ''
as $$
  select jsonb_build_object(
    'today', to_char(statement_timestamp() at time zone p.time_zone, 'YYYY-MM-DD'),
    'month', r.report -> 'month', 'income', r.report -> 'income',
    'expense', r.report -> 'expense', 'net', r.report -> 'net',
    'total_balance', (select coalesce(sum(w.balance::numeric), 0)::text
      from public.wallet_balances w where w.owner_id = p.id),
    'wallets', coalesce((select jsonb_agg(to_jsonb(w) - 'owner_id' order by w.name, w.id)
      from public.wallet_balances w where w.owner_id = p.id), '[]'::jsonb),
    'recent', coalesce((select jsonb_agg(to_jsonb(a) - 'owner_id' order by a.occurred_on desc, a.created_at desc, a.id desc)
      from (select d.* from public.activity_details d where d.owner_id = p.id
        order by d.occurred_on desc, d.created_at desc, d.id desc limit 5) a), '[]'::jsonb)
  )
  from public.profiles p
  cross join lateral (select public.arus_monthly_report(null) as report) r
  where p.id = (select auth.uid());
$$;

revoke all on function public.arus_activity_get(uuid), public.arus_activity_list(jsonb),
  public.arus_monthly_report(text), public.arus_dashboard() from public, anon, authenticated, service_role;
grant execute on function public.arus_activity_get(uuid), public.arus_activity_list(jsonb),
  public.arus_monthly_report(text), public.arus_dashboard() to authenticated;
