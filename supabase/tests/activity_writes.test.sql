begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
grant usage on schema extensions to anon, authenticated;
select plan(33);

insert into auth.users (id, email, email_confirmed_at) values
  ('a2000000-0000-4000-8000-000000000001', 'arus-write-a@example.test', now()),
  ('a2000000-0000-4000-8000-000000000002', 'arus-write-b@example.test', now());

create temporary table activity_test_data (label text primary key, value jsonb not null);
grant select, insert on activity_test_data to authenticated;

create function pg_temp.fail_activity_receipt()
returns trigger language plpgsql as $$
begin
  if new.request_key = 'a2000000-0000-4000-8000-000000000099' then
    raise exception 'simulated_receipt_failure';
  end if;
  return new;
end;
$$;
create trigger fail_activity_receipt before insert on public.operations
for each row execute function pg_temp.fail_activity_receipt();

create function pg_temp.activity_write_error(payload jsonb)
returns jsonb language plpgsql as $$
declare
  detail text;
begin
  perform public.arus_write_activity('activity.create', payload, gen_random_uuid());
  return null;
exception when sqlstate 'P0001' then
  get stacked diagnostics detail = pg_exception_detail;
  return jsonb_build_object('code', sqlerrm, 'confirmation', nullif(detail, '')::jsonb);
end;
$$;

set local role authenticated;
set local request.jwt.claim.sub = 'a2000000-0000-4000-8000-000000000002';
insert into activity_test_data values ('onboard_b', public.arus_write('onboarding.complete',
  '{"locale":"id","time_zone":"Asia/Jakarta","name":"Bank B","kind":"bank","opened_on":"2020-01-01","opening_balance":"50000"}',
  gen_random_uuid()));
insert into activity_test_data
select 'bank_b', to_jsonb(w.id) from public.wallets w where w.name = 'Bank B';

set local request.jwt.claim.sub = 'a2000000-0000-4000-8000-000000000001';
insert into activity_test_data values ('onboard_a', public.arus_write('onboarding.complete',
  '{"locale":"id","time_zone":"Asia/Jakarta","name":"Bank","kind":"bank","opened_on":"2020-01-01","opening_balance":"1000000"}',
  gen_random_uuid()));
insert into activity_test_data values ('cash', public.arus_write('wallet.create',
  '{"name":"Tunai","kind":"cash","opened_on":"2020-01-01","opening_balance":"200000"}', gen_random_uuid()));
insert into activity_test_data
select 'expense_category', to_jsonb(c.id) from public.categories c where c.name = 'Makanan';
insert into activity_test_data
select 'expense_payload', jsonb_build_object(
  'kind', 'expense', 'wallet_id', d.value ->> 'id', 'amount', '25000',
  'category_id', (select value from activity_test_data where label = 'expense_category'), 'occurred_on', '2020-12-20'
) from activity_test_data d where d.label = 'cash';
insert into activity_test_data
select 'transfer_payload', jsonb_build_object(
  'kind', 'transfer', 'wallet_id', w.id, 'destination_id', d.value ->> 'id',
  'amount', '500000', 'fee', '2500', 'occurred_on', '2020-12-21'
) from public.wallets w cross join activity_test_data d where w.name = 'Bank' and d.label = 'cash';

insert into activity_test_data
select 'income', public.arus_write_activity('activity.create', jsonb_build_object(
  'kind', 'income', 'wallet_id', w.id, 'category_id', c.id, 'amount', '3000000', 'occurred_on', '2020-12-01'
), gen_random_uuid()) from public.wallets w cross join public.categories c where w.name = 'Bank' and c.name = 'Gaji';
insert into activity_test_data
select 'expense', public.arus_write_activity('activity.create', value, gen_random_uuid())
from activity_test_data where label = 'expense_payload';
insert into activity_test_data
select 'transfer', public.arus_write_activity('activity.create', value, 'a2000000-0000-4000-8000-000000000022')
from activity_test_data where label = 'transfer_payload';

select is(public.arus_dashboard() ->> 'total_balance', '4172500', 'T01 write RPC reaches the reconciliation total');
select is(public.arus_monthly_report('2020-12') ->> 'expense', '27500', 'T01 recorded transfer contributes only its fee');
select is(public.arus_write_activity('activity.create', p.value, 'a2000000-0000-4000-8000-000000000022'), r.value,
  'T04 identical transfer retries return the original receipt')
from activity_test_data p cross join activity_test_data r where p.label = 'transfer_payload' and r.label = 'transfer';
select is((select count(*) from public.activities where kind = 'transfer'), 1::bigint, 'T04 retry leaves one transfer');
select throws_ok($$
  select public.arus_write_activity('activity.create', value || '{"amount":"499999"}',
    'a2000000-0000-4000-8000-000000000022') from activity_test_data where label = 'transfer_payload'
$$, 'P0001', 'key_reused', 'T04 changed contents cannot reuse the transfer key');

insert into activity_test_data
select 'before_failed_transfer', jsonb_build_object(
  'wallets', public.arus_dashboard() -> 'wallets', 'report', public.arus_monthly_report('2020-12'),
  'version', p.ledger_version, 'count', (select count(*) from public.activities)
) from public.profiles p;
select throws_ok($$
  select public.arus_write_activity('activity.create', value || '{"amount":"123","fee":"7"}',
    'a2000000-0000-4000-8000-000000000099') from activity_test_data where label = 'transfer_payload'
$$, 'P0001', 'simulated_receipt_failure', 'T05 fails receipt insertion after activity and ledger changes');
select is(jsonb_build_object(
  'wallets', public.arus_dashboard() -> 'wallets', 'report', public.arus_monthly_report('2020-12'),
  'version', p.ledger_version, 'count', (select count(*) from public.activities)
), (select value from activity_test_data where label = 'before_failed_transfer'),
  'T05 reload confirms balances, fee, ledger version and activity count rolled back')
from public.profiles p;
reset role;
select is((select count(*) from public.operations where request_key = 'a2000000-0000-4000-8000-000000000099'),
  0::bigint, 'T05 failed request retains no receipt');

set local role authenticated;
select throws_ok($$
  select public.arus_write_activity('activity.create', value || '{"amount":"0"}', gen_random_uuid())
  from activity_test_data where label = 'expense_payload'
$$, 'P0001', 'invalid_input', 'T07 zero amount is rejected');
select throws_ok($$
  select public.arus_write_activity('activity.create', value || '{"amount":"1.50"}', gen_random_uuid())
  from activity_test_data where label = 'expense_payload'
$$, 'P0001', 'invalid_input', 'T07 fractional amount is rejected');
select throws_ok($$
  select public.arus_write_activity('activity.create', value || '{"amount":"1000000000000"}', gen_random_uuid())
  from activity_test_data where label = 'expense_payload'
$$, 'P0001', 'invalid_input', 'T07 amount above the decimal limit is rejected');
select throws_ok($$
  select public.arus_write_activity('activity.create', value || jsonb_build_object('destination_id', value -> 'wallet_id'), gen_random_uuid())
  from activity_test_data where label = 'transfer_payload'
$$, 'P0001', 'invalid_input', 'T07 same-wallet transfer is rejected');
select is(public.arus_dashboard() ->> 'total_balance', '4172500', 'T07 rejected requests preserve balances');

set local request.jwt.claim.sub = 'a2000000-0000-4000-8000-000000000002';
select throws_ok($$
  select public.arus_write_activity('activity.update', jsonb_build_object('id', value -> 'id', 'amount', '5'), gen_random_uuid(), 1)
  from activity_test_data where label = 'transfer'
$$, 'P0001', 'not_found', 'T08 foreign activity cannot be edited');
select throws_ok($$
  select public.arus_write_activity('activity.delete', jsonb_build_object('id', value -> 'id'), gen_random_uuid(), 1)
  from activity_test_data where label = 'transfer'
$$, 'P0001', 'not_found', 'T08 foreign activity cannot be deleted');
select throws_ok($$
  select public.arus_write_activity('activity.create', p.value || jsonb_build_object(
    'wallet_id', b.value, 'destination_id', p.value -> 'wallet_id', 'amount', '100'
  ), gen_random_uuid()) from activity_test_data p cross join activity_test_data b
  where p.label = 'transfer_payload' and b.label = 'bank_b'
$$, 'P0001', 'not_found', 'T08 foreign destination cannot be selected');

set local request.jwt.claim.sub = 'a2000000-0000-4000-8000-000000000001';
insert into activity_test_data
select 'updated_expense', public.arus_write_activity('activity.update', jsonb_build_object(
  'id', value -> 'id', 'amount', '30000'
), gen_random_uuid(), 1) from activity_test_data where label = 'expense';
select is((select balance from public.wallet_balances where name = 'Tunai'), '670000', 'T02 edited expense recalculates cash');
select is(public.arus_dashboard() ->> 'total_balance', '4167500', 'T02 edited expense recalculates total');
select is(public.arus_monthly_report('2020-12') ->> 'expense', '32500', 'T02 edited expense recalculates report');
select throws_ok($$
  select public.arus_write_activity('activity.update', jsonb_build_object('id', value -> 'id', 'amount', '31000'), gen_random_uuid(), 1)
  from activity_test_data where label = 'expense'
$$, 'P0001', 'stale_version', 'T09 second write using the old version is rejected');
insert into activity_test_data
select 'restored_expense', public.arus_write_activity('activity.update', jsonb_build_object('id', value -> 'id', 'amount', '25000'),
  gen_random_uuid(), 2) from activity_test_data where label = 'updated_expense';

insert into activity_test_data
select 'archived_category', public.arus_write('category.update', jsonb_build_object('id', value, 'archived', true), gen_random_uuid(), 1)
from activity_test_data where label = 'expense_category';
select is(public.arus_monthly_report('2020-12') ->> 'expense', '27500', 'T10 archiving a used category preserves the report');
select throws_ok($$
  select public.arus_write_activity('activity.create', value, gen_random_uuid())
  from activity_test_data where label = 'expense_payload'
$$, 'P0001', 'invalid_input', 'T10 archived category cannot be assigned to a new activity');

insert into activity_test_data
select 'deleted_transfer', public.arus_write_activity('activity.delete', jsonb_build_object('id', value -> 'id'),
  'a2000000-0000-4000-8000-000000000023', 1) from activity_test_data where label = 'transfer';
select results_eq('select name, balance from public.wallet_balances order by name',
  $$values ('Bank', '4000000'), ('Tunai', '175000')$$, 'T03 deletion reverses both legs and restores the source fee');
select is(public.arus_monthly_report('2020-12') ->> 'expense', '25000', 'T03 transfer fee no longer appears in the report');
select is(public.arus_write_activity('activity.delete', jsonb_build_object('id', p.value -> 'id'),
  'a2000000-0000-4000-8000-000000000023', 1), r.value, 'deleted transfers retain their replay receipt')
from activity_test_data p cross join activity_test_data r where p.label = 'transfer' and r.label = 'deleted_transfer';

insert into activity_test_data
select 'negative_transfer', value || '{"amount":"4100000"}'
from activity_test_data where label = 'transfer_payload';
insert into activity_test_data
select 'negative_preview', pg_temp.activity_write_error(value)
from activity_test_data where label = 'negative_transfer';

select is(value ->> 'code', 'confirmation_required', 'negative transfer needs explicit confirmation')
from activity_test_data where label = 'negative_preview';
select is(value #>> '{confirmation,projected_balance}', '-102500', 'negative preview charges the source fee')
from activity_test_data where label = 'negative_preview';
select is(jsonb_array_length(value #> '{confirmation,wallets}'), 2, 'negative preview includes both transfer wallets')
from activity_test_data where label = 'negative_preview';

insert into activity_test_data
select 'interrupting_income', public.arus_write_activity('activity.create', jsonb_build_object(
  'kind', 'income', 'wallet_id', w.id, 'category_id', c.id, 'amount', '100', 'occurred_on', '2020-12-21'
), gen_random_uuid()) from public.wallets w cross join public.categories c where w.name = 'Bank' and c.name = 'Gaji';
insert into activity_test_data
select 'refreshed_preview', pg_temp.activity_write_error(p.value || jsonb_build_object(
  'confirm_negative', true, 'ledger_version', c.value #> '{confirmation,ledger_version}'
)) from activity_test_data p cross join activity_test_data c where p.label = 'negative_transfer' and c.label = 'negative_preview';

select is(value ->> 'code', 'confirmation_required', 'ledger changes invalidate a stale confirmation')
from activity_test_data where label = 'refreshed_preview';
select is(value #>> '{confirmation,projected_balance}', '-102400', 'renewed preview uses the updated balance')
from activity_test_data where label = 'refreshed_preview';
select is((select count(*) from public.activities where kind = 'transfer'), 0::bigint,
  'unconfirmed and stale requests do not add an activity');

insert into activity_test_data
select 'negative_confirmed', public.arus_write_activity('activity.create', p.value || jsonb_build_object(
  'confirm_negative', true, 'ledger_version', c.value #> '{confirmation,ledger_version}'
), gen_random_uuid()) from activity_test_data p cross join activity_test_data c
where p.label = 'negative_transfer' and c.label = 'refreshed_preview';
select is((select balance from public.wallet_balances where name = 'Bank'), '-102400', 'fresh confirmation commits a negative source balance');
select is((select balance from public.wallet_balances where name = 'Tunai'), '4275000', 'fresh confirmation commits the destination leg');

select * from finish();
rollback;
