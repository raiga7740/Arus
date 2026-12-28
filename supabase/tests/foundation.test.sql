begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
grant usage on schema extensions to anon, authenticated;
select plan(29);

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-4000-8000-000000000001', 'arus-one@example.test', null),
  ('00000000-0000-4000-8000-000000000002', 'arus-two@example.test', now());

select is(
  (select count(*) from public.profiles where id = '00000000-0000-4000-8000-000000000001'),
  0::bigint, 'an unverified identity has no profile'
);
select results_eq(
  $$select locale, time_zone, theme, status, ledger_version, version
    from public.profiles where id = '00000000-0000-4000-8000-000000000002'$$,
  $$values ('id'::text, 'Asia/Jakarta'::text, 'system'::text, 'active'::text, 0::bigint, 1::bigint)$$,
  'an identity created as verified gets the default profile'
);

update auth.users set email_confirmed_at = now() where id = '00000000-0000-4000-8000-000000000001';
select is(
  (select count(*) from public.profiles where id = '00000000-0000-4000-8000-000000000001'),
  1::bigint, 'confirming an existing identity creates its profile'
);

update public.profiles set theme = 'dark' where id = '00000000-0000-4000-8000-000000000001';
update auth.users set email_confirmed_at = null where id = '00000000-0000-4000-8000-000000000001';
update auth.users set email_confirmed_at = now() where id = '00000000-0000-4000-8000-000000000001';
select is(
  (select theme from public.profiles where id = '00000000-0000-4000-8000-000000000001'),
  'dark'::text, 'another confirmation preserves the existing profile'
);

insert into public.wallets (id, owner_id, name, kind, opened_on, opening_balance) values
  ('00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000001', 'Bank', 'bank', '2026-01-01', 1000),
  ('00000000-0000-4000-8000-000000000012', '00000000-0000-4000-8000-000000000002', 'Bank', 'bank', '2026-01-01', 2000);
insert into public.categories (id, owner_id, name, kind) values
  ('00000000-0000-4000-8000-000000000021', '00000000-0000-4000-8000-000000000001', 'Food', 'expense'),
  ('00000000-0000-4000-8000-000000000022', '00000000-0000-4000-8000-000000000002', 'Food', 'expense');
insert into public.activities (id, owner_id, kind, wallet_id, category_id, amount, occurred_on) values
  ('00000000-0000-4000-8000-000000000031', '00000000-0000-4000-8000-000000000001', 'expense',
   '00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000021', 50, '2026-01-02'),
  ('00000000-0000-4000-8000-000000000032', '00000000-0000-4000-8000-000000000002', 'expense',
   '00000000-0000-4000-8000-000000000012', '00000000-0000-4000-8000-000000000022', 50, '2026-01-02');
insert into public.operations (owner_id, request_key, request_digest, result) values
  ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000041', 'synthetic', '{"status":201}');
insert into private.deletion_requests (subject_id, receipt_digest, state) values
  ('00000000-0000-4000-8000-000000000002', 'synthetic', 'queued');

select throws_ok($$
  insert into public.activities (owner_id, kind, wallet_id, category_id, amount, occurred_on) values
    ('00000000-0000-4000-8000-000000000001', 'expense', '00000000-0000-4000-8000-000000000012',
     '00000000-0000-4000-8000-000000000021', 50, '2026-01-02')
$$, '23503', null, 'the source wallet must belong to the activity owner');
select throws_ok($$
  insert into public.activities (owner_id, kind, wallet_id, destination_id, amount, occurred_on) values
    ('00000000-0000-4000-8000-000000000001', 'transfer', '00000000-0000-4000-8000-000000000011',
     '00000000-0000-4000-8000-000000000012', 50, '2026-01-02')
$$, '23503', null, 'the destination wallet must belong to the activity owner');
select throws_ok($$
  insert into public.activities (owner_id, kind, wallet_id, category_id, amount, occurred_on) values
    ('00000000-0000-4000-8000-000000000001', 'expense', '00000000-0000-4000-8000-000000000011',
     '00000000-0000-4000-8000-000000000022', 50, '2026-01-02')
$$, '23503', null, 'the category must belong to the activity owner');
select throws_ok($$
  delete from public.wallets where id = '00000000-0000-4000-8000-000000000011'
$$, '23503', null, 'a wallet referenced by history cannot be deleted');
select throws_ok($$
  update public.activities set fee = 1 where id = '00000000-0000-4000-8000-000000000031'
$$, '23514', null, 'a regular expense cannot include a transfer fee');
select throws_ok($$
  update public.activities set amount = 1000000000000 where id = '00000000-0000-4000-8000-000000000031'
$$, '23514', null, 'activity amount is bounded');

set local role anon;
select throws_ok('select * from public.profiles', '42501', null, 'anon cannot read profiles');
select throws_ok('select * from public.wallets', '42501', null, 'anon cannot read wallets');
select throws_ok('select * from public.categories', '42501', null, 'anon cannot read categories');
select throws_ok('select * from public.activities', '42501', null, 'anon cannot read activities');
select throws_ok('select * from public.operations', '42501', null, 'anon cannot read operations');
select throws_ok('select * from private.deletion_requests', '42501', null, 'anon cannot read deletion requests');
reset role;

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000001';
select results_eq('select id from public.profiles', $$values ('00000000-0000-4000-8000-000000000001'::uuid)$$,
  'account one sees only its own profile');
select results_eq('select id from public.wallets', $$values ('00000000-0000-4000-8000-000000000011'::uuid)$$,
  'account one sees only its own wallets');
select results_eq('select id from public.categories', $$values ('00000000-0000-4000-8000-000000000021'::uuid)$$,
  'account one sees only its own categories');
select results_eq('select id from public.activities', $$values ('00000000-0000-4000-8000-000000000031'::uuid)$$,
  'account one sees only its own activities');
select throws_ok('select * from public.operations', '42501', null, 'account one cannot read even its own operation records');
select throws_ok('select * from private.deletion_requests', '42501', null, 'account one cannot read deletion requests');
select throws_ok('update public.profiles set theme = ''light''', '42501', null, 'account one cannot mutate its profile directly');

set local request.jwt.claim.sub = '00000000-0000-4000-8000-000000000002';
select results_eq('select id from public.activities', $$values ('00000000-0000-4000-8000-000000000032'::uuid)$$,
  'account two sees only its own activities');
reset role;
update public.profiles set status = 'deleting' where id = '00000000-0000-4000-8000-000000000002';

set local role authenticated;
select is_empty('select id from public.profiles', 'an old session cannot read its deleting profile');
select is_empty('select id from public.wallets', 'an old session cannot read wallets of its deleting profile');
select is_empty('select id from public.categories', 'an old session cannot read categories of its deleting profile');
select is_empty('select id from public.activities', 'an old session cannot read activities of its deleting profile');
reset role;

delete from public.activities where owner_id = '00000000-0000-4000-8000-000000000002';
delete from public.categories where owner_id = '00000000-0000-4000-8000-000000000002';
delete from public.wallets where owner_id = '00000000-0000-4000-8000-000000000002';
delete from public.profiles where id = '00000000-0000-4000-8000-000000000002';
update auth.users set email_confirmed_at = null where id = '00000000-0000-4000-8000-000000000002';
update auth.users set email_confirmed_at = now() where id = '00000000-0000-4000-8000-000000000002';
select is(
  (select count(*) from public.profiles where id = '00000000-0000-4000-8000-000000000002'),
  0::bigint, 'confirmation cannot recreate a profile while deletion is pending'
);

select * from finish();
rollback;
