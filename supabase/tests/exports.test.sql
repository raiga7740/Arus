begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
grant usage on schema extensions to anon, authenticated;
select plan(12);

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-4000-8005-000000000001', 'arus-export-one@example.test', now()),
  ('00000000-0000-4000-8005-000000000002', 'arus-export-two@example.test', now());

insert into public.wallets (id, owner_id, name, kind, opened_on, opening_balance, archived_at) values
  ('00000000-0000-4000-8005-000000000011', '00000000-0000-4000-8005-000000000001', 'Source', 'bank', '2020-01-01', 12500, null),
  ('00000000-0000-4000-8005-000000000012', '00000000-0000-4000-8005-000000000001', 'Old wallet', 'cash', '2020-01-01', 0, now()),
  ('00000000-0000-4000-8005-000000000013', '00000000-0000-4000-8005-000000000002', 'Private wallet', 'bank', '2020-01-01', 100, null);

insert into public.categories (id, owner_id, name, kind, system_code, archived_at) values
  ('00000000-0000-4000-8005-000000000021', '00000000-0000-4000-8005-000000000001', 'Transfer fee', 'expense', 'transfer_fee', null),
  ('00000000-0000-4000-8005-000000000022', '00000000-0000-4000-8005-000000000001', 'Old category', 'income', null, now()),
  ('00000000-0000-4000-8005-000000000023', '00000000-0000-4000-8005-000000000002', 'Other income', 'income', null, null);

insert into public.activities (owner_id, kind, wallet_id, destination_id, category_id, amount, fee, occurred_on, note) values
  ('00000000-0000-4000-8005-000000000001', 'transfer', '00000000-0000-4000-8005-000000000011',
    '00000000-0000-4000-8005-000000000012', null, 100, 10, '2020-02-01', E'\t=contoh,"baris"\nbaru'),
  ('00000000-0000-4000-8005-000000000002', 'income', '00000000-0000-4000-8005-000000000013',
    null, '00000000-0000-4000-8005-000000000023', 200, 0, '2020-02-01', 'other account');

create temporary table export_results (label text primary key, body jsonb);
grant select, insert on export_results to authenticated;

set local role anon;
select throws_ok($$select public.arus_export('json', '{}')$$, '42501', null, 'anonymous download is rejected');
reset role;

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8005-000000000001';
select throws_ok($$select public.arus_export('csv', '{"from":"today"}')$$,
  'P0001', 'invalid_input', 'the export RPC requires ISO dates');
insert into export_results values ('json', public.arus_export('json', '{}'));
select is((select body ->> 'version' from export_results where label = 'json'), '1', 'JSON is versioned');
select is((select body -> 'activities' -> 0 ->> 'note' from export_results where label = 'json'),
  E'\t=contoh,"baris"\nbaru', 'JSON preserves the original note');
select is((select jsonb_array_length(body -> 'activities') from export_results where label = 'json'), 1,
  'JSON activities are owner-scoped');
select ok((select body -> 'wallets' @> '[{"name":"Old wallet","opening_balance":"0"}]'
  and body -> 'categories' @> '[{"name":"Old category"}]' from export_results where label = 'json'),
  'JSON includes archived records and raw balances');

select is(jsonb_array_length(public.arus_export('csv',
  '{"wallet":"00000000-0000-4000-8005-000000000012","from":"2020-02-01","to":"2020-02-01","q":"CONTOH"}') -> 'activities'),
  1, 'CSV uses destination, inclusive date, and literal case-insensitive note filters');
select is(public.arus_export('csv', '{"category":"00000000-0000-4000-8005-000000000021"}')
  -> 'activities' -> 0 ->> 'fee', '10', 'transfer fee category selects fee-bearing transfers');
select is(public.arus_export('csv', '{"kind":"income"}') -> 'activities', '[]'::jsonb, 'no matches yields an empty array');
select is(jsonb_array_length(public.arus_export('csv', '{}') -> 'activities'), 1, 'unfiltered export omits the other account');
select is(public.arus_export('json', '{}') ->> 'version', '1', 'last allowed request succeeds');
select ok((public.arus_export('csv', '{}') ->> 'retry_after')::integer > 0, 'CSV and JSON share the same owner quota');

select * from finish();
rollback;
