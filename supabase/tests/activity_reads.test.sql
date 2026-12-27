begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
grant usage on schema extensions to anon, authenticated;
select plan(24);

insert into auth.users (id, email, email_confirmed_at) values
  ('a1000000-0000-4000-8000-000000000001', 'arus-read-a@example.test', now()),
  ('a1000000-0000-4000-8000-000000000002', 'arus-read-b@example.test', now());

insert into public.wallets (id, owner_id, name, kind, opened_on, opening_balance) values
  ('a1000000-0000-4000-8000-000000000011', 'a1000000-0000-4000-8000-000000000001', 'Bank', 'bank', '2020-01-01', 1000000),
  ('a1000000-0000-4000-8000-000000000012', 'a1000000-0000-4000-8000-000000000001', 'Tunai', 'cash', '2020-01-01', 200000),
  ('a1000000-0000-4000-8000-000000000013', 'a1000000-0000-4000-8000-000000000002', 'Bank B', 'bank', '2020-01-01', 0);

insert into public.categories (id, owner_id, name, kind, system_code, archived_at) values
  ('a1000000-0000-4000-8000-000000000021', 'a1000000-0000-4000-8000-000000000001', 'Gaji', 'income', null, null),
  ('a1000000-0000-4000-8000-000000000022', 'a1000000-0000-4000-8000-000000000001', 'Makanan', 'expense', null, now()),
  ('a1000000-0000-4000-8000-000000000023', 'a1000000-0000-4000-8000-000000000001', 'Biaya transfer', 'expense', 'transfer_fee', null),
  ('a1000000-0000-4000-8000-000000000024', 'a1000000-0000-4000-8000-000000000002', 'Gaji B', 'income', null, null);

insert into public.activities (id, owner_id, kind, wallet_id, destination_id, category_id, amount, fee, occurred_on, note) values
  ('a1000000-0000-4000-8000-000000000031', 'a1000000-0000-4000-8000-000000000001', 'income',
    'a1000000-0000-4000-8000-000000000011', null, 'a1000000-0000-4000-8000-000000000021', 3000000, 0, '2020-12-01', 'Gaji Desember'),
  ('a1000000-0000-4000-8000-000000000032', 'a1000000-0000-4000-8000-000000000001', 'expense',
    'a1000000-0000-4000-8000-000000000012', null, 'a1000000-0000-4000-8000-000000000022', 25000, 0, '2020-12-31', 'Makan 100%'),
  ('a1000000-0000-4000-8000-000000000033', 'a1000000-0000-4000-8000-000000000001', 'transfer',
    'a1000000-0000-4000-8000-000000000011', 'a1000000-0000-4000-8000-000000000012', null, 500000, 2500, '2020-12-31', 'Tarik Tunai'),
  ('a1000000-0000-4000-8000-000000000034', 'a1000000-0000-4000-8000-000000000002', 'income',
    'a1000000-0000-4000-8000-000000000013', null, 'a1000000-0000-4000-8000-000000000024', 90000, 0, '2020-12-31', 'Rahasia B');

set local role anon;
select throws_ok('select public.arus_dashboard()', '42501', null, 'anonymous cannot read the dashboard');
select throws_ok($$select public.arus_activity_list('{}')$$, '42501', null, 'anonymous cannot read activity history');

set local role authenticated;
set local request.jwt.claim.sub = 'a1000000-0000-4000-8000-000000000001';
select is(public.arus_dashboard() ->> 'total_balance', '4172500', 'T01 dashboard total is exact IDR');
select results_eq('select name, balance from public.wallet_balances order by name',
  $$values ('Bank', '3497500'), ('Tunai', '675000')$$, 'T01 balances reconcile by wallet');
select is(public.arus_monthly_report('2020-12') ->> 'income', '3000000', 'T01 income excludes opening balances and transfers');
select is(public.arus_monthly_report('2020-12') ->> 'expense', '27500', 'T01 expense counts the transfer fee once');
select is(public.arus_monthly_report('2020-12') ->> 'net', '2972500', 'T01 net excludes transfer principal');
select is((select sum((item ->> 'total')::numeric)::text
  from jsonb_array_elements(public.arus_monthly_report('2020-12') -> 'categories') as item),
  '27500', 'breakdown fully reconciles with total expense');
select is(public.arus_monthly_report('2020-12') #>> '{categories,0,name}', 'Makanan', 'T10 archived category remains in report');
select is(public.arus_monthly_report('2021-01') ->> 'expense', '0', 'T06 a date at the end of December never counts in January');
select is(jsonb_array_length(public.arus_activity_list('{"wallet":"a1000000-0000-4000-8000-000000000011","kind":"transfer"}') -> 'activities'),
  1, 'transfer matches source without duplication');
select is(jsonb_array_length(public.arus_activity_list('{"wallet":"a1000000-0000-4000-8000-000000000012","kind":"transfer"}') -> 'activities'),
  1, 'transfer matches destination without duplication');
select is(public.arus_activity_list('{"category":"a1000000-0000-4000-8000-000000000023"}') ->> 'fee_subtotal',
  '2500', 'system category filter exposes the matched fee subtotal');
select is(jsonb_array_length(public.arus_activity_list('{"from":"2020-12-31","to":"2020-12-31","q":"tarik"}') -> 'activities'),
  1, 'inclusive dates combine with case-insensitive note search');
select is(jsonb_array_length(public.arus_activity_list('{"q":"%"}') -> 'activities'), 1, 'percent is a literal in search');
select is(public.arus_activity_get('a1000000-0000-4000-8000-000000000034'), null::jsonb, 'T08 foreign detail is absent');
select is(jsonb_array_length(public.arus_activity_list('{"q":"Rahasia B"}') -> 'activities'), 0, 'T08 foreign history is absent');

reset role;
insert into public.activities (owner_id, kind, wallet_id, category_id, amount, occurred_on, note, created_at)
select 'a1000000-0000-4000-8000-000000000001', 'income', 'a1000000-0000-4000-8000-000000000011',
       'a1000000-0000-4000-8000-000000000021', 20, '2021-01-01', 'Terbaru', '2021-01-01 00:00:00.123456+00'
from generate_series(1, 26);
update public.profiles set time_zone = 'Pacific/Honolulu' where id = 'a1000000-0000-4000-8000-000000000001';

set local role authenticated;
select is(public.arus_monthly_report('2021-01') ->> 'income', '520', 'T06 new year income stays in January after timezone change');
select is(public.arus_monthly_report('2020-12') ->> 'income', '3000000', 'T06 December remains unchanged after timezone change');
select is(jsonb_array_length(public.arus_dashboard() -> 'recent'), 5, 'dashboard returns five recent activities');

create temporary table read_page (response jsonb);
insert into read_page values (public.arus_activity_list('{"q":"terbaru"}'));
select is(jsonb_array_length(response -> 'activities'), 25, 'history limits the first page to 25 rows') from read_page;
select is(jsonb_array_length(public.arus_activity_list(jsonb_build_object('q', 'terbaru', 'cursor', response ->> 'next_cursor')) -> 'activities'),
  1, 'cursor advances correctly with equal dates and subsecond timestamps') from read_page;
select ok(not exists (
  select 1 from jsonb_array_elements(response -> 'activities') first_activity
  where first_activity ->> 'id' = public.arus_activity_list(jsonb_build_object('q', 'terbaru', 'cursor', response ->> 'next_cursor')) #>> '{activities,0,id}'
), 'cursor never repeats a previously returned activity') from read_page;
select throws_ok($$select public.arus_activity_list('{"cursor":"invalid"}')$$, 'P0001', 'invalid_input', 'invalid cursor is rejected');

select * from finish();
rollback;
