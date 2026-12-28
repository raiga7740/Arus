create view public.wallet_balances with (security_invoker = true) as
select w.id, w.owner_id, w.name, w.kind, w.opened_on,
       w.opening_balance::text as opening_balance, w.archived_at, w.version::text as version,
       (w.opening_balance + coalesce(m.total, 0))::text as balance
from public.wallets w
cross join lateral (
  select sum(delta) as total
  from (
    select case a.kind
             when 'income' then a.amount
             when 'expense' then -a.amount
             else -a.amount - a.fee
           end as delta
    from public.activities a
    where a.owner_id = w.owner_id and a.wallet_id = w.id
    union all
    select a.amount
    from public.activities a
    where a.owner_id = w.owner_id and a.destination_id = w.id and a.kind = 'transfer'
  ) movement
) m;
revoke all on public.wallet_balances from public, anon, authenticated, service_role;
grant select on public.wallet_balances to authenticated;

-- Database resets can leave cluster-wide roles in place.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'arus_account_writer') then
    create role arus_account_writer nologin nobypassrls;
  elsif exists (
    select 1 from pg_roles
    where rolname = 'arus_account_writer' and (rolcanlogin or rolsuper or rolbypassrls)
  ) then
    raise exception 'Unsafe privileges for arus_account_writer';
  end if;
end;
$$;
grant arus_account_writer to current_user;
grant usage on schema public, private to arus_account_writer;
grant create on schema public to arus_account_writer;
grant execute on function auth.uid(), private.is_iana_time_zone(text) to arus_account_writer;

grant select on public.profiles, public.wallets, public.categories, public.operations,
  public.wallet_balances to arus_account_writer;
grant select (owner_id, wallet_id, destination_id, kind, amount, fee)
  on public.activities to arus_account_writer;
grant update (locale, time_zone, theme, onboarded_at, version, ledger_version, updated_at)
  on public.profiles to arus_account_writer;
grant insert (owner_id, name, kind, opened_on, opening_balance)
  on public.wallets to arus_account_writer;
grant update (name, opening_balance, archived_at, version, updated_at)
  on public.wallets to arus_account_writer;
grant insert (owner_id, name, kind, system_code)
  on public.categories to arus_account_writer;
grant update (name, archived_at, version, updated_at)
  on public.categories to arus_account_writer;
grant insert (owner_id, request_key, request_digest, result)
  on public.operations to arus_account_writer;

-- Resolve the authenticated subject without giving the writer access to the Auth schema.
create function private.account_session_id()
returns uuid
language sql
stable
set search_path = ''
return auth.uid();
revoke all on function private.account_session_id() from public, anon, authenticated, service_role;
grant execute on function private.account_session_id() to arus_account_writer;

create policy profiles_account_writer on public.profiles for all to arus_account_writer
  using (id = (select private.account_session_id()) and status = 'active')
  with check (id = (select private.account_session_id()) and status = 'active');
create policy wallets_account_writer on public.wallets for all to arus_account_writer
  using (
    owner_id = (select private.account_session_id())
    and exists (select 1 from public.profiles where id = wallets.owner_id and status = 'active')
  )
  with check (
    owner_id = (select private.account_session_id())
    and exists (select 1 from public.profiles where id = wallets.owner_id and status = 'active')
  );
create policy categories_account_writer on public.categories for all to arus_account_writer
  using (
    owner_id = (select private.account_session_id())
    and exists (select 1 from public.profiles where id = categories.owner_id and status = 'active')
  )
  with check (
    owner_id = (select private.account_session_id())
    and exists (select 1 from public.profiles where id = categories.owner_id and status = 'active')
  );
create policy activities_account_writer on public.activities for select to arus_account_writer
  using (
    owner_id = (select private.account_session_id())
    and exists (select 1 from public.profiles where id = activities.owner_id and status = 'active')
  );
create policy operations_account_writer on public.operations for all to arus_account_writer
  using (
    owner_id = (select private.account_session_id())
    and exists (select 1 from public.profiles where id = operations.owner_id and status = 'active')
  )
  with check (
    owner_id = (select private.account_session_id())
    and exists (select 1 from public.profiles where id = operations.owner_id and status = 'active')
  );

create function private.account_input_text(body jsonb, field text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
begin
  if jsonb_typeof(body -> field) is distinct from 'string' then
    raise exception 'invalid_input';
  end if;
  return body ->> field;
end;
$$;
revoke all on function private.account_input_text(jsonb, text) from public, anon, authenticated, service_role;
grant execute on function private.account_input_text(jsonb, text) to arus_account_writer;

create function private.account_input_unsigned(body jsonb, field text, maximum bigint)
returns bigint
language plpgsql
immutable
set search_path = ''
as $$
declare
  raw_value text := private.account_input_text(body, field);
  digits text := coalesce(nullif(ltrim(raw_value, '0'), ''), '0');
  value bigint;
begin
  if raw_value !~ '^[0-9]+$' or not pg_input_is_valid(digits, 'bigint') then
    raise exception 'invalid_input';
  end if;
  value := digits::bigint;
  if value > maximum then
    raise exception 'invalid_input';
  end if;
  return value;
end;
$$;
revoke all on function private.account_input_unsigned(jsonb, text, bigint) from public, anon, authenticated, service_role;
grant execute on function private.account_input_unsigned(jsonb, text, bigint) to arus_account_writer;

create function private.account_input_flag(body jsonb, field text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
begin
  if not body ? field then
    return null;
  end if;
  if jsonb_typeof(body -> field) is distinct from 'boolean' then
    raise exception 'invalid_input';
  end if;
  return (body ->> field)::boolean;
end;
$$;
revoke all on function private.account_input_flag(jsonb, text) from public, anon, authenticated, service_role;
grant execute on function private.account_input_flag(jsonb, text) to arus_account_writer;

create function public.arus_write(operation text, payload jsonb, request_key uuid, expected_version bigint default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id uuid := private.account_session_id();
  profile public.profiles%rowtype;
  wallet public.wallets%rowtype;
  category public.categories%rowtype;
  previous_operation public.operations%rowtype;
  request_fingerprint text;
  allowed_fields text[];
  input_locale text;
  input_zone text;
  input_theme text;
  input_name text;
  input_kind text;
  input_date text;
  input_balance bigint;
  input_archive boolean;
  confirm_opening boolean;
  confirm_negative boolean;
  input_ledger_version bigint;
  confirmation_reason text;
  target_id uuid;
  target_version bigint;
  current_balance numeric;
  projected_balance numeric;
  write_time timestamptz;
  result jsonb;
  violated_constraint text;
begin
  if caller_id is null then
    raise exception 'not_found';
  end if;
  if request_key is null or jsonb_typeof(payload) is distinct from 'object' then
    raise exception 'invalid_input';
  end if;

  -- Serialize all writes per account before replay, version checks, or balance reads.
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
  where o.owner_id = caller_id and o.request_key = arus_write.request_key;
  if found then
    if previous_operation.request_digest <> request_fingerprint then
      raise exception 'key_reused';
    end if;
    return previous_operation.result;
  end if;

  allowed_fields := case operation
    when 'profile.update' then array['locale', 'time_zone', 'theme']
    when 'onboarding.complete' then array['locale', 'time_zone', 'theme', 'name', 'kind', 'opened_on', 'opening_balance']
    when 'wallet.create' then array['name', 'kind', 'opened_on', 'opening_balance']
    when 'wallet.update' then array['id', 'name', 'opening_balance', 'archived', 'confirm_opening_balance', 'confirm_negative', 'ledger_version']
    when 'category.create' then array['name', 'kind']
    when 'category.update' then array['id', 'name', 'archived']
    else null
  end;
  if allowed_fields is null or payload - allowed_fields <> '{}'::jsonb then
    raise exception 'invalid_input';
  end if;
  if operation like '%.update' then
    if expected_version is null or expected_version <= 0 or payload in ('{}'::jsonb, jsonb_build_object('id', payload -> 'id')) then
      raise exception 'invalid_input';
    end if;
  elsif expected_version is not null then
    raise exception 'invalid_input';
  end if;
  if operation not in ('profile.update', 'onboarding.complete') and profile.onboarded_at is null then
    raise exception 'onboarding_required';
  end if;

  if operation in ('profile.update', 'onboarding.complete') then
    input_locale := profile.locale;
    input_zone := profile.time_zone;
    input_theme := profile.theme;
    if operation = 'onboarding.complete' or payload ? 'locale' then
      input_locale := private.account_input_text(payload, 'locale');
    end if;
    if operation = 'onboarding.complete' or payload ? 'time_zone' then
      input_zone := private.account_input_text(payload, 'time_zone');
    end if;
    if payload ? 'theme' then
      input_theme := private.account_input_text(payload, 'theme');
    end if;
    if input_locale not in ('id', 'en') or not private.is_iana_time_zone(input_zone)
       or input_theme not in ('system', 'light', 'dark') then
      raise exception 'invalid_input';
    end if;
  end if;

  if operation in ('onboarding.complete', 'wallet.create', 'category.create') or payload ? 'name' then
    input_name := regexp_replace(private.account_input_text(payload, 'name'), '^[[:space:]]+|[[:space:]]+$', '', 'g');
    if char_length(input_name) not between 1 and 80 then
      raise exception 'invalid_input';
    end if;
  end if;
  if operation in ('onboarding.complete', 'wallet.create') then
    input_kind := private.account_input_text(payload, 'kind');
    input_date := private.account_input_text(payload, 'opened_on');
    input_balance := private.account_input_unsigned(payload, 'opening_balance', 999999999999);
    if input_kind not in ('cash', 'bank', 'digital') or input_date !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
       or not pg_input_is_valid(input_date, 'date') then
      raise exception 'invalid_input';
    end if;
    if input_date::date > timezone(coalesce(input_zone, profile.time_zone), write_time)::date then
      raise exception 'invalid_input';
    end if;
  end if;
  if operation in ('wallet.update', 'category.update') then
    if not pg_input_is_valid(private.account_input_text(payload, 'id'), 'uuid') then
      raise exception 'invalid_input';
    end if;
    target_id := (payload ->> 'id')::uuid;
    input_archive := private.account_input_flag(payload, 'archived');
  end if;

  case operation
    when 'profile.update' then
      if profile.version <> expected_version then
        raise exception 'stale_version';
      end if;
      update public.profiles p
      set locale = input_locale, time_zone = input_zone, theme = input_theme,
          version = p.version + 1, updated_at = write_time
      where p.id = caller_id
      returning p.id, p.version into target_id, target_version;

    when 'onboarding.complete' then
      target_id := profile.id;
      target_version := profile.version;
      if profile.onboarded_at is null then
        insert into public.wallets (owner_id, name, kind, opened_on, opening_balance)
        values (caller_id, input_name, input_kind, input_date::date, input_balance);
        insert into public.categories (owner_id, name, kind, system_code) values
          (caller_id, case input_locale when 'en' then 'Salary' else 'Gaji' end, 'income', null),
          (caller_id, case input_locale when 'en' then 'Food' else 'Makanan' end, 'expense', null),
          (caller_id, case input_locale when 'en' then 'Transport' else 'Transportasi' end, 'expense', null),
          (caller_id, case input_locale when 'en' then 'Transfer fee' else 'Biaya transfer' end, 'expense', 'transfer_fee');
        update public.profiles p
        set locale = input_locale, time_zone = input_zone, theme = input_theme,
            onboarded_at = write_time, version = p.version + 1,
            ledger_version = p.ledger_version + 1, updated_at = write_time
        where p.id = caller_id
        returning p.version into target_version;
      end if;

    when 'wallet.create' then
      insert into public.wallets as w (owner_id, name, kind, opened_on, opening_balance)
      values (caller_id, input_name, input_kind, input_date::date, input_balance)
      returning w.id, w.version into target_id, target_version;
      update public.profiles p
      set ledger_version = p.ledger_version + 1, version = p.version + 1, updated_at = write_time
      where p.id = caller_id;

    when 'wallet.update' then
      select w.* into wallet from public.wallets w where w.owner_id = caller_id and w.id = target_id for update;
      if not found then
        raise exception 'not_found';
      end if;
      if wallet.version <> expected_version then
        raise exception 'stale_version';
      end if;
      if not (payload ?| array['name', 'opening_balance', 'archived']) then
        raise exception 'invalid_input';
      end if;
      if payload ? 'opening_balance' then
        input_balance := private.account_input_unsigned(payload, 'opening_balance', 999999999999);
      end if;
      confirm_opening := private.account_input_flag(payload, 'confirm_opening_balance');
      confirm_negative := private.account_input_flag(payload, 'confirm_negative');
      if payload ? 'ledger_version' then
        input_ledger_version := private.account_input_unsigned(payload, 'ledger_version', 9223372036854775807);
      end if;
      input_balance := coalesce(input_balance, wallet.opening_balance);
      if input_balance <> wallet.opening_balance or input_archive then
        select b.balance::numeric into strict current_balance
        from public.wallet_balances b where b.owner_id = caller_id and b.id = target_id;
        projected_balance := current_balance + input_balance - wallet.opening_balance;
      end if;
      if input_balance <> wallet.opening_balance then
        if wallet.archived_at is not null then
          raise exception 'invalid_input';
        end if;
        if confirm_opening is not true then
          confirmation_reason := 'opening_balance';
        elsif projected_balance < least(current_balance, 0)
              and (confirm_negative is not true or input_ledger_version is distinct from profile.ledger_version) then
          confirmation_reason := 'negative_balance';
        elsif input_ledger_version is distinct from profile.ledger_version then
          confirmation_reason := 'opening_balance';
        end if;
        if confirmation_reason is not null then
          raise exception 'confirmation_required' using detail = jsonb_build_object(
            'reason', confirmation_reason,
            'ledger_version', profile.ledger_version::text,
            'current_balance', current_balance::text,
            'projected_balance', projected_balance::text
          )::text;
        end if;
        update public.profiles p
        set ledger_version = p.ledger_version + 1, version = p.version + 1, updated_at = write_time
        where p.id = caller_id;
      end if;
      if input_archive and wallet.archived_at is null and projected_balance <> 0 then
        raise exception 'wallet_not_empty';
      end if;
      update public.wallets w
      set name = coalesce(input_name, wallet.name), opening_balance = input_balance,
          archived_at = case input_archive when true then coalesce(wallet.archived_at, write_time)
                            when false then null else wallet.archived_at end,
          version = w.version + 1, updated_at = write_time
      where w.owner_id = caller_id and w.id = target_id
      returning w.version into target_version;

    when 'category.create' then
      input_kind := private.account_input_text(payload, 'kind');
      if input_kind not in ('income', 'expense') then
        raise exception 'invalid_input';
      end if;
      insert into public.categories as c (owner_id, name, kind)
      values (caller_id, input_name, input_kind)
      returning c.id, c.version into target_id, target_version;

    when 'category.update' then
      select c.* into category from public.categories c where c.owner_id = caller_id and c.id = target_id for update;
      if not found then
        raise exception 'not_found';
      end if;
      if category.version <> expected_version then
        raise exception 'stale_version';
      end if;
      if category.system_code is not null then
        raise exception 'system_category';
      end if;
      update public.categories c
      set name = coalesce(input_name, category.name),
          archived_at = case input_archive when true then coalesce(category.archived_at, write_time)
                            when false then null else category.archived_at end,
          version = c.version + 1, updated_at = write_time
      where c.owner_id = caller_id and c.id = target_id
      returning c.version into target_version;
  end case;

  result := jsonb_build_object('id', target_id, 'version', target_version::text);
  insert into public.operations (owner_id, request_key, request_digest, result)
  values (caller_id, arus_write.request_key, request_fingerprint, result);
  return result;
exception
  when unique_violation then
    get stacked diagnostics violated_constraint = constraint_name;
    if violated_constraint in ('wallets_active_name_key', 'categories_active_name_key') then
      raise exception 'name_taken';
    end if;
    raise;
end;
$$;
revoke all on function public.arus_write(text, jsonb, uuid, bigint) from public, anon, authenticated, service_role;
grant execute on function public.arus_write(text, jsonb, uuid, bigint) to authenticated;
alter function public.arus_write(text, jsonb, uuid, bigint) owner to arus_account_writer;
revoke create on schema public from arus_account_writer;
revoke arus_account_writer from current_user;
