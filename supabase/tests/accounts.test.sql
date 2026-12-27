begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
grant usage on schema extensions to anon, authenticated;
select plan(48);

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-4000-8001-000000000001', 'arus-accounts-one@example.test', now()),
  ('00000000-0000-4000-8001-000000000002', 'arus-accounts-two@example.test', now());

create temporary table write_result (label text primary key, value jsonb not null);
grant select, insert on write_result to authenticated;

set local role anon;
select throws_ok(
  $$select public.arus_write('profile.update', '{"locale":"en"}', gen_random_uuid(), 1)$$,
  '42501', null, 'anonymous sessions cannot call writes'
);
select throws_ok('select * from public.wallet_balances', '42501', null, 'anonymous sessions cannot read balances');
reset role;

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8001-000000000001';
select throws_ok($$
  select public.arus_write('wallet.create', '{"name":"Cash","kind":"cash","opened_on":"2020-01-01","opening_balance":"0"}', gen_random_uuid())
$$, 'P0001', 'onboarding_required', 'wallet writes require completed onboarding');
select throws_ok($$
  select public.arus_write('profile.update', '{"time_zone":"UTC+7"}', gen_random_uuid(), 1)
$$, 'P0001', 'invalid_input', 'profiles require an IANA time zone');
select throws_ok($$
  select public.arus_write('profile.update', '{"status":"deleting"}', gen_random_uuid(), 1)
$$, 'P0001', 'invalid_input', 'a caller cannot set profile status');

insert into write_result values ('prefs', public.arus_write('profile.update', '{"theme":"dark"}',
  '00000000-0000-4000-8001-000000000011', 1));
select is((select value ->> 'version' from write_result where label = 'prefs'), '2', 'profile update increments the version');
select is((select theme from public.profiles), 'dark', 'profile update stores the theme');
select is(
  public.arus_write('profile.update', '{"theme":"dark"}', '00000000-0000-4000-8001-000000000011', 1),
  (select value from write_result where label = 'prefs'), 'identical retry replays before checking the version'
);
select throws_ok($$
  select public.arus_write('profile.update', '{"theme":"light"}', '00000000-0000-4000-8001-000000000011', 1)
$$, 'P0001', 'key_reused', 'the same key cannot be reused for a changed payload');
select throws_ok($$
  select public.arus_write('profile.update', '{"theme":"dark"}', '00000000-0000-4000-8001-000000000011', 2)
$$, 'P0001', 'key_reused', 'version is included in the request fingerprint');
select throws_ok($$
  select public.arus_write('profile.update', '{"theme":"light"}', gen_random_uuid(), 1)
$$, 'P0001', 'stale_version', 'a fresh request must include the current version');

insert into write_result values ('onboard', public.arus_write('onboarding.complete',
  '{"locale":"id","time_zone":"Asia/Jakarta","name":"  Bank  ","kind":"bank","opened_on":"2020-01-01","opening_balance":"10000"}',
  '00000000-0000-4000-8001-000000000012'));
select is(
  public.arus_write('onboarding.complete',
    '{"locale":"en","time_zone":"Etc/UTC","name":"Unused","kind":"digital","opened_on":"2020-01-01","opening_balance":"0"}',
    gen_random_uuid()),
  (select value from write_result where label = 'onboard'), 'new onboarding key returns the same profile'
);
select results_eq('select name, opening_balance, balance, version from public.wallet_balances',
  $$values ('Bank', '10000', '10000', '1')$$, 'onboarding stores the only wallet with trimmed name and decimal strings');
select is((select count(*) from public.categories), 4::bigint, 'onboarding creates the three regular categories and one fee category');
select is((select count(*) from public.categories where system_code = 'transfer_fee' and kind = 'expense'),
  1::bigint, 'onboarding creates exactly one protected transfer fee category');
select throws_ok($$
  select public.arus_write('category.update', jsonb_build_object('id', c.id, 'archived', true), gen_random_uuid(), c.version)
  from public.categories c where c.system_code = 'transfer_fee'
$$, 'P0001', 'system_category', 'a caller cannot archive the system category');
select throws_ok($$
  select public.arus_write('category.create', '{"name":"Fake","kind":"expense","system_code":"transfer_fee"}', gen_random_uuid())
$$, 'P0001', 'invalid_input', 'a caller cannot create a system category');
select throws_ok($$
  select public.arus_write('wallet.create', '{"name":" bank ","kind":"bank","opened_on":"2020-01-01","opening_balance":"0"}', gen_random_uuid())
$$, 'P0001', 'name_taken', 'active wallet names are unique after trimming and case folding');
select throws_ok($$
  select public.arus_write('wallet.create', '{"name":"Cash","kind":"cash","opened_on":"2020-01-01","opening_balance":"1.5"}', gen_random_uuid())
$$, 'P0001', 'invalid_input', 'wallet opening balance rejects a decimal fraction');
select throws_ok($$
  select public.arus_write('wallet.create', '{"name":"Cash","kind":"cash","opened_on":"9999-01-01","opening_balance":"0"}', gen_random_uuid())
$$, 'P0001', 'invalid_input', 'wallet opening date cannot be in the future');

insert into write_result values ('cash', public.arus_write('wallet.create',
  '{"name":"Cash","kind":"cash","opened_on":"2020-01-01","opening_balance":"0"}', gen_random_uuid()));
insert into write_result values ('cat', public.arus_write('category.create', '{"name":"Books","kind":"expense"}', gen_random_uuid()));
select throws_ok($$
  select public.arus_write('category.create', '{"name":" books ","kind":"expense"}', gen_random_uuid())
$$, 'P0001', 'name_taken', 'active category names are unique within type');
select lives_ok($$
  select public.arus_write('category.create', '{"name":"Books","kind":"income"}', gen_random_uuid())
$$, 'the same category name is available for another type');
select lives_ok($$
  select public.arus_write('category.update', jsonb_build_object('id', value ->> 'id', 'name', 'Reading', 'archived', true), gen_random_uuid(), 1)
  from write_result where label = 'cat'
$$, 'regular categories can be renamed and archived');
select is((select count(*) from public.categories where name = 'Reading' and archived_at is not null),
  1::bigint, 'archived categories remain readable');
select lives_ok($$
  select public.arus_write('category.create', '{"name":"Reading","kind":"expense"}', gen_random_uuid())
$$, 'archived categories release their active name');
select throws_ok($$
  select public.arus_write('category.update', jsonb_build_object('id', value ->> 'id', 'archived', false), gen_random_uuid(), 2)
  from write_result where label = 'cat'
$$, 'P0001', 'name_taken', 'reactivating a category checks for an active name conflict');

reset role;
-- Synthetic activities exercise the conditions that wallet writes must preserve later.
insert into public.activities (owner_id, kind, wallet_id, destination_id, amount, fee, occurred_on)
select w.owner_id, 'transfer', w.id, (select (value ->> 'id')::uuid from write_result where label = 'cash'), 5000, 500, '2020-01-02'
from public.wallets w where w.owner_id = '00000000-0000-4000-8001-000000000001' and w.name = 'Bank';
insert into public.categories (owner_id, name, kind)
values ('00000000-0000-4000-8001-000000000002', 'Food', 'expense');

set local role authenticated;
select is((select balance from public.wallet_balances where name = 'Bank'), '4500', 'outgoing transfer and fee are subtracted once');
select is((select balance from public.wallet_balances where name = 'Cash'), '5000', 'incoming transfer adds only principal');
select throws_ok($$
  select public.arus_write('wallet.update', jsonb_build_object('id', id, 'archived', true), gen_random_uuid(), 1)
  from public.wallet_balances where name = 'Cash'
$$, 'P0001', 'wallet_not_empty', 'wallet cannot be archived when its actual balance is nonzero');
select throws_ok($$
  select public.arus_write('wallet.update', jsonb_build_object('id', id, 'opening_balance', '5000'), gen_random_uuid(), 1)
  from public.wallet_balances where name = 'Bank'
$$, 'P0001', 'confirmation_required', 'an opening balance correction requires explicit confirmation');
select throws_ok($$
  select public.arus_write('wallet.update', jsonb_build_object('id', id, 'opening_balance', '5000',
    'confirm_opening_balance', true, 'confirm_negative', true, 'ledger_version', '0'), gen_random_uuid(), 1)
  from public.wallet_balances where name = 'Bank'
$$, 'P0001', 'confirmation_required', 'negative balance confirmation requires the current ledger version');
select lives_ok($$
  select public.arus_write('wallet.update', jsonb_build_object('id', b.id, 'opening_balance', '5000',
    'confirm_opening_balance', true, 'confirm_negative', true, 'ledger_version', p.ledger_version::text), gen_random_uuid(), 1)
  from public.wallet_balances b join public.profiles p on p.id = b.owner_id where b.name = 'Bank'
$$, 'a negative correction is accepted with the current ledger version');
select results_eq($$select opening_balance, balance, version from public.wallet_balances where name = 'Bank'$$,
  $$values ('5000', '-500', '2')$$, 'correction updates the opening balance and derived balance');
select is((select count(*) from public.activities), 1::bigint, 'opening balance correction writes no activity');
select throws_ok($$
  select public.arus_write('wallet.update', jsonb_build_object('id', id, 'opening_balance', '5500',
    'confirm_opening_balance', true, 'ledger_version', '0'), gen_random_uuid(), 2)
  from public.wallet_balances where name = 'Bank'
$$, 'P0001', 'confirmation_required', 'an ordinary correction also requires the current ledger version');
select lives_ok($$
  select public.arus_write('wallet.update', jsonb_build_object('id', b.id, 'opening_balance', '5500',
    'confirm_opening_balance', true, 'ledger_version', p.ledger_version::text, 'archived', true), gen_random_uuid(), 2)
  from public.wallet_balances b join public.profiles p on p.id = b.owner_id where b.name = 'Bank'
$$, 'wallet can be archived at actual zero while retaining history');
select results_eq($$select balance, archived_at is not null from public.wallet_balances where name = 'Bank'$$,
  $$values ('0', true)$$, 'archived wallet remains readable with zero balance');
select throws_ok($$
  select public.arus_write('wallet.update', jsonb_build_object('id', id, 'opening_balance', '6000',
    'confirm_opening_balance', true), gen_random_uuid(), 3)
  from public.wallet_balances where name = 'Bank'
$$, 'P0001', 'invalid_input', 'an archived wallet rejects opening balance changes');
select lives_ok($$
  select public.arus_write('wallet.create', '{"name":" bank ","kind":"bank","opened_on":"2020-01-01","opening_balance":"0"}', gen_random_uuid())
$$, 'an archived wallet releases its active name');
select throws_ok($$
  select public.arus_write('wallet.update', jsonb_build_object('id', id, 'archived', false), gen_random_uuid(), 3)
  from public.wallet_balances where archived_at is not null
$$, 'P0001', 'name_taken', 'wallet reactivation checks for an active name conflict');

set local request.jwt.claim.sub = '00000000-0000-4000-8001-000000000002';
select throws_ok($$
  select public.arus_write('onboarding.complete',
    '{"locale":"en","time_zone":"Etc/UTC","name":"Bank","kind":"bank","opened_on":"2020-01-01","opening_balance":"250"}',
    '00000000-0000-4000-8001-000000000012')
$$, 'P0001', 'name_taken', 'onboarding aborts when its category write fails');
select is_empty('select id from public.wallet_balances', 'onboarding failure rolls back the wallet and another account remains invisible');
select is((select onboarded_at is null from public.profiles), true, 'onboarding failure leaves the profile unfinished');

reset role;
delete from public.categories where owner_id = '00000000-0000-4000-8001-000000000002';
set local role authenticated;
select lives_ok($$
  select public.arus_write('onboarding.complete',
    '{"locale":"en","time_zone":"Etc/UTC","name":"Bank","kind":"bank","opened_on":"2020-01-01","opening_balance":"250"}',
    '00000000-0000-4000-8001-000000000012')
$$, 'another account may use the same key and name after its failed write');
select results_eq('select name, balance from public.wallet_balances', $$values ('Bank', '250')$$,
  'second account sees only its own balance');
select throws_ok($$
  select public.arus_write('wallet.update', jsonb_build_object('id', value ->> 'id', 'name', 'Cross account'), gen_random_uuid(), 1)
  from write_result where label = 'cash'
$$, 'P0001', 'not_found', 'another account cannot mutate a wallet by ID');
select throws_ok($$
  select public.arus_write('category.update', jsonb_build_object('id', value ->> 'id', 'name', 'Cross account'), gen_random_uuid(), 2)
  from write_result where label = 'cat'
$$, 'P0001', 'not_found', 'another account cannot mutate a category by ID');

reset role;
update public.profiles set status = 'deleting' where id = '00000000-0000-4000-8001-000000000002';
set local role authenticated;
select throws_ok($$
  select public.arus_write('profile.update', '{"theme":"dark"}', gen_random_uuid(), 2)
$$, 'P0001', 'not_found', 'the old session of a deleting account cannot write');
reset role;

select * from finish();
rollback;
