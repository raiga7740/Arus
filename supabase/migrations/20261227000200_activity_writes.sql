grant arus_account_writer to current_user;
grant create on schema public to arus_account_writer;
grant select (id, category_id, occurred_on, note, version) on public.activities to arus_account_writer;
grant insert (owner_id, kind, wallet_id, destination_id, category_id, amount, fee, occurred_on, note)
  on public.activities to arus_account_writer;
grant update (wallet_id, destination_id, category_id, amount, fee, occurred_on, note, version, updated_at)
  on public.activities to arus_account_writer;
grant delete on public.activities to arus_account_writer;

drop policy activities_account_writer on public.activities;
create policy activities_account_writer on public.activities for all to arus_account_writer
  using (
    owner_id = (select private.account_session_id())
    and exists (select 1 from public.profiles where id = activities.owner_id and status = 'active')
  )
  with check (
    owner_id = (select private.account_session_id())
    and exists (select 1 from public.profiles where id = activities.owner_id and status = 'active')
  );

create function public.arus_write_activity(
  operation text, payload jsonb, request_key uuid, expected_version bigint default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := private.account_session_id();
  profile public.profiles%rowtype;
  previous_operation public.operations%rowtype;
  previous_activity public.activities%rowtype;
  draft public.activities%rowtype;
  category public.categories%rowtype;
  request_fingerprint text;
  allowed_fields text[];
  activity_fields constant text[] := array['kind', 'wallet_id', 'destination_id', 'category_id', 'amount', 'fee', 'occurred_on', 'note'];
  confirmation_fields constant text[] := array['confirm_negative', 'ledger_version'];
  invalid_field text;
  raised_detail text;
  target_id uuid;
  target_version bigint;
  raw_input text;
  confirm_negative boolean;
  input_ledger_version bigint;
  wallet_ids uuid[];
  locked_wallets integer;
  impact record;
  projected_balance numeric;
  changed_date boolean;
  changes_ledger boolean;
  wallet_preview jsonb;
  primary_preview jsonb;
  impacted_wallets jsonb := '[]'::jsonb;
  write_time timestamptz;
  result jsonb;
begin
  if caller_id is null then
    raise exception 'not_found';
  end if;
  if request_key is null or jsonb_typeof(payload) is distinct from 'object' then
    raise exception 'invalid_input';
  end if;

  -- Use the same lock and operation namespace as wallet, category and profile writes.
  select p.* into profile from public.profiles p where p.id = caller_id for update;
  if not found then
    raise exception 'not_found';
  end if;
  write_time := clock_timestamp();

  request_fingerprint := encode(sha256(convert_to(
    jsonb_build_array(operation, expected_version, payload)::text, 'UTF8'
  )), 'hex');
  select o.* into previous_operation
  from public.operations o
  where o.owner_id = caller_id and o.request_key = arus_write_activity.request_key;
  if found then
    if previous_operation.request_digest <> request_fingerprint then
      raise exception 'key_reused';
    end if;
    return previous_operation.result;
  end if;

  allowed_fields := case operation
    when 'activity.create' then activity_fields || confirmation_fields
    when 'activity.update' then activity_fields || confirmation_fields || array['id']
    when 'activity.delete' then confirmation_fields || array['id']
    else null
  end;
  if allowed_fields is null or payload - allowed_fields <> '{}'::jsonb
     or (operation = 'activity.update' and not (payload ?| activity_fields)) then
    raise exception 'invalid_input';
  end if;
  if profile.onboarded_at is null then
    raise exception 'onboarding_required';
  end if;

  if operation = 'activity.create' then
    if expected_version is not null then
      raise exception 'invalid_input';
    end if;
  else
    if expected_version is null or expected_version <= 0 then
      raise exception 'invalid_input';
    end if;
    if not pg_input_is_valid(private.account_input_text(payload, 'id'), 'uuid') then
      raise exception 'invalid_input';
    end if;
    target_id := (payload ->> 'id')::uuid;
    select a.id, a.kind, a.wallet_id, a.destination_id, a.category_id,
           a.amount, a.fee, a.occurred_on, a.note, a.version
    into previous_activity.id, previous_activity.kind, previous_activity.wallet_id,
         previous_activity.destination_id, previous_activity.category_id, previous_activity.amount,
         previous_activity.fee, previous_activity.occurred_on, previous_activity.note, previous_activity.version
    from public.activities a
    where a.owner_id = caller_id and a.id = target_id
    for update;
    if not found then
      raise exception 'not_found';
    end if;
    if previous_activity.version <> expected_version then
      raise exception 'stale_version';
    end if;
  end if;

  invalid_field := 'confirm_negative';
  confirm_negative := private.account_input_flag(payload, invalid_field);
  invalid_field := 'ledger_version';
  if payload ? invalid_field then
    input_ledger_version := private.account_input_unsigned(payload, invalid_field, 9223372036854775807);
  end if;
  invalid_field := null;

  if operation <> 'activity.delete' then
    draft := previous_activity;
    invalid_field := 'kind';
    if operation = 'activity.create' or payload ? invalid_field then
      draft.kind := private.account_input_text(payload, invalid_field);
    end if;
    if draft.kind not in ('income', 'expense', 'transfer')
       or (operation = 'activity.update' and draft.kind <> previous_activity.kind) then
      raise exception 'invalid_input';
    end if;

    invalid_field := 'wallet_id';
    if operation = 'activity.create' or payload ? invalid_field then
      raw_input := private.account_input_text(payload, invalid_field);
      if not pg_input_is_valid(raw_input, 'uuid') then
        raise exception 'invalid_input';
      end if;
      draft.wallet_id := raw_input::uuid;
    end if;

    invalid_field := 'destination_id';
    if payload ? invalid_field then
      draft.destination_id := null;
      if payload -> invalid_field <> 'null'::jsonb then
        raw_input := private.account_input_text(payload, invalid_field);
        if not pg_input_is_valid(raw_input, 'uuid') then
          raise exception 'invalid_input';
        end if;
        draft.destination_id := raw_input::uuid;
      end if;
    end if;
    if (draft.kind = 'transfer') <> (draft.destination_id is not null)
       or draft.destination_id = draft.wallet_id then
      raise exception 'invalid_input';
    end if;

    invalid_field := 'category_id';
    if payload ? invalid_field then
      draft.category_id := null;
      if payload -> invalid_field <> 'null'::jsonb then
        raw_input := private.account_input_text(payload, invalid_field);
        if not pg_input_is_valid(raw_input, 'uuid') then
          raise exception 'invalid_input';
        end if;
        draft.category_id := raw_input::uuid;
      end if;
    end if;
    if (draft.kind <> 'transfer') <> (draft.category_id is not null) then
      raise exception 'invalid_input';
    end if;
    if draft.category_id is not null then
      select c.* into category from public.categories c
      where c.owner_id = caller_id and c.id = draft.category_id;
      if not found then
        raise exception 'not_found';
      end if;
      if category.kind <> draft.kind
         or ((category.archived_at is not null or category.system_code is not null)
             and draft.category_id is distinct from previous_activity.category_id) then
        raise exception 'invalid_input';
      end if;
    end if;

    invalid_field := 'amount';
    if operation = 'activity.create' or payload ? invalid_field then
      draft.amount := private.account_input_unsigned(payload, invalid_field, 999999999999);
      if draft.amount = 0 then
        raise exception 'invalid_input';
      end if;
    end if;

    invalid_field := 'fee';
    if payload ? invalid_field then
      draft.fee := private.account_input_unsigned(payload, invalid_field, 999999999999);
    end if;
    draft.fee := coalesce(draft.fee, 0);
    if draft.kind <> 'transfer' and draft.fee <> 0 then
      raise exception 'invalid_input';
    end if;

    invalid_field := 'occurred_on';
    if operation = 'activity.create' or payload ? invalid_field then
      raw_input := private.account_input_text(payload, invalid_field);
      if raw_input !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or not pg_input_is_valid(raw_input, 'date') then
        raise exception 'invalid_input';
      end if;
      draft.occurred_on := raw_input::date;
    end if;
    -- A timezone change can put an already-stored date ahead of the new local day.
    if draft.occurred_on is distinct from previous_activity.occurred_on
       and draft.occurred_on > timezone(profile.time_zone, write_time)::date then
      raise exception 'invalid_input';
    end if;

    invalid_field := 'note';
    if payload ? invalid_field then
      draft.note := null;
      if payload -> invalid_field <> 'null'::jsonb then
        draft.note := private.account_input_text(payload, invalid_field);
        if char_length(draft.note) > 500 then
          raise exception 'invalid_input';
        end if;
      end if;
    end if;
    invalid_field := null;
  end if;

  wallet_ids := array(
    select distinct w.id
    from unnest(array[previous_activity.wallet_id, previous_activity.destination_id,
                      draft.wallet_id, draft.destination_id]) as w(id)
    where w.id is not null
    order by w.id
  );
  perform w.id from public.wallets w
  where w.owner_id = caller_id and w.id = any(wallet_ids)
  order by w.id
  for update;
  get diagnostics locked_wallets = row_count;
  if locked_wallets <> cardinality(wallet_ids) then
    raise exception 'not_found';
  end if;

  changed_date := operation = 'activity.update' and draft.occurred_on is distinct from previous_activity.occurred_on;
  changes_ledger := changed_date;
  for impact in
    with legs(wallet_id, delta) as (
      values
        (previous_activity.wallet_id, case previous_activity.kind
          when 'income' then -previous_activity.amount
          else previous_activity.amount + previous_activity.fee end),
        (previous_activity.destination_id, -previous_activity.amount),
        (draft.wallet_id, case draft.kind
          when 'income' then draft.amount
          else -draft.amount - draft.fee end),
        (draft.destination_id, draft.amount)
    ), net as (
      select legs.wallet_id, sum(legs.delta) as delta from legs
      where legs.wallet_id is not null
      group by legs.wallet_id
    )
    select w.id, w.opened_on, w.archived_at, b.balance::numeric as current_balance, net.delta
    from net join public.wallets w on w.owner_id = caller_id and w.id = net.wallet_id
    join public.wallet_balances b on b.owner_id = w.owner_id and b.id = w.id
    order by w.id
  loop
    if (impact.id = draft.wallet_id or impact.id = draft.destination_id)
       and draft.occurred_on < impact.opened_on then
      invalid_field := 'occurred_on';
      raise exception 'invalid_input';
    end if;
    if impact.archived_at is not null and (impact.delta <> 0 or changed_date) then
      invalid_field := case when impact.id in (previous_activity.destination_id, draft.destination_id)
                            then 'destination_id' else 'wallet_id' end;
      raise exception 'invalid_input';
    end if;
    if impact.delta = 0 then
      continue;
    end if;

    changes_ledger := true;
    projected_balance := impact.current_balance + impact.delta;
    wallet_preview := jsonb_build_object(
      'wallet_id', impact.id, 'current_balance', impact.current_balance::text, 'projected_balance', projected_balance::text
    );
    impacted_wallets := impacted_wallets || jsonb_build_array(wallet_preview);
    if primary_preview is null and projected_balance < least(impact.current_balance, 0) then
      primary_preview := wallet_preview;
    end if;
  end loop;

  if primary_preview is not null
     and (confirm_negative is not true or input_ledger_version is distinct from profile.ledger_version) then
    raise exception 'confirmation_required' using detail = (primary_preview || jsonb_build_object(
      'reason', 'negative_balance',
      'ledger_version', profile.ledger_version::text,
      'wallets', impacted_wallets
    ))::text;
  end if;

  case operation
    when 'activity.create' then
      insert into public.activities as a (owner_id, kind, wallet_id, destination_id, category_id, amount, fee, occurred_on, note)
      values (caller_id, draft.kind, draft.wallet_id, draft.destination_id, draft.category_id,
              draft.amount, draft.fee, draft.occurred_on, draft.note)
      returning a.id, a.version into target_id, target_version;
    when 'activity.update' then
      update public.activities a
      set wallet_id = draft.wallet_id, destination_id = draft.destination_id, category_id = draft.category_id,
          amount = draft.amount, fee = draft.fee, occurred_on = draft.occurred_on, note = draft.note,
          version = a.version + 1, updated_at = write_time
      where a.owner_id = caller_id and a.id = target_id
      returning a.version into target_version;
    when 'activity.delete' then
      delete from public.activities a where a.owner_id = caller_id and a.id = target_id;
      target_version := previous_activity.version + 1;
  end case;

  if changes_ledger then
    update public.profiles p
    set ledger_version = p.ledger_version + 1, version = p.version + 1, updated_at = write_time
    where p.id = caller_id;
  end if;

  result := jsonb_build_object('id', target_id, 'version', target_version::text);
  insert into public.operations (owner_id, request_key, request_digest, result)
  values (caller_id, arus_write_activity.request_key, request_fingerprint, result);
  return result;
exception
  when raise_exception then
    get stacked diagnostics raised_detail = pg_exception_detail;
    if sqlerrm = 'invalid_input' and invalid_field is not null and nullif(raised_detail, '') is null then
      raise exception 'invalid_input' using detail = jsonb_build_object('field', invalid_field)::text;
    end if;
    raise;
end;
$$;

revoke all on function public.arus_write_activity(text, jsonb, uuid, bigint) from public, anon, authenticated, service_role;
grant execute on function public.arus_write_activity(text, jsonb, uuid, bigint) to authenticated;
alter function public.arus_write_activity(text, jsonb, uuid, bigint) owner to arus_account_writer;
revoke create on schema public from arus_account_writer;
revoke arus_account_writer from current_user;
