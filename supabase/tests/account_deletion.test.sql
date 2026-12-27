begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
grant usage on schema extensions to anon, authenticated, service_role;
select plan(35);

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-4000-9000-000000000001', 'arus-delete-one@example.test', now()),
  ('00000000-0000-4000-9000-000000000002', 'arus-delete-two@example.test', now());

create temporary table deletion_fixture (name text primary key, value jsonb not null);
grant select, insert on deletion_fixture to service_role;

set local role anon;
select throws_ok($$select public.arus_deletion_status(repeat('a', 64))$$,
  '42501', null, 'anonymous callers cannot bypass the receipt status route');
reset role;

set local role authenticated;
set local request.jwt.claim.sub = '00000000-0000-4000-9000-000000000001';
select lives_ok($$
  select public.arus_write('onboarding.complete',
    '{"locale":"id","time_zone":"Asia/Jakarta","name":"Tunai","kind":"cash","opened_on":"2020-01-01","opening_balance":"5"}',
    gen_random_uuid())
$$, 'owner has active financial data before deletion');
select lives_ok($$
  select public.arus_write_activity('activity.create', jsonb_build_object(
    'kind', 'income', 'wallet_id', (select id from public.wallets limit 1),
    'category_id', (select id from public.categories where kind = 'income' limit 1),
    'amount', '5', 'occurred_on', '2020-02-01'
  ), gen_random_uuid())
$$, 'owner has an activity and its corresponding operation');
select throws_ok($$select public.arus_request_deletion(auth.uid(), repeat('a', 64))$$,
  '42501', null, 'authenticated callers cannot enqueue directly');
reset role;

set local role service_role;
insert into deletion_fixture values ('job', public.arus_request_deletion(
  '00000000-0000-4000-9000-000000000001', repeat('a', 64)
));
select is((select value ->> 'state' from deletion_fixture where name = 'job'),
  'queued', 'request enqueues a job');
select is(public.arus_deletion_status(repeat('a', 64)), 'queued',
  'receipt digest can retrieve state');
select is(public.arus_deletion_status(repeat('c', 64)), null::text,
  'unrecognized receipt digest reveals no job');
select is(public.arus_request_deletion('00000000-0000-4000-9000-000000000001', repeat('a', 64)),
  (select value from deletion_fixture where name = 'job'), 'same request is replayed');
select is(public.arus_request_deletion('00000000-0000-4000-9000-000000000001', repeat('b', 64)),
  null::jsonb, 'a second digest cannot replace the existing receipt');
select throws_ok($$select * from private.deletion_requests$$,
  '42501', null, 'service API cannot read the private table directly');
reset role;

set local role authenticated;
select is((select count(*) from public.profiles), 0::bigint, 'existing session cannot read deleting profile');
select is((select count(*) from public.wallets), 0::bigint, 'existing session cannot read wallets');
select is((select count(*) from public.activities), 0::bigint, 'existing session cannot read transactions');
select throws_ok($$
  select public.arus_write('profile.update', '{"locale":"en"}', gen_random_uuid(), 1)
$$, 'P0001', 'not_found', 'existing session cannot mutate after deletion is requested');
reset role;

set local role service_role;
insert into deletion_fixture select 'lease1', public.arus_claim_deletion((value ->> 'id')::uuid)
  from deletion_fixture where name = 'job';
select is(public.arus_deletion_status(repeat('a', 64)), 'running', 'claim marks a job running');
select is((select (value ->> 'subject_id')::uuid from deletion_fixture where name = 'lease1'),
  '00000000-0000-4000-9000-000000000001'::uuid, 'worker receives the claimed subject');
select is((select value ->> 'receipt_digest' from deletion_fixture where name = 'lease1'),
  repeat('a', 64), 'worker can preserve the same receipt in the recovery marker');
select is((select public.arus_claim_deletion((value ->> 'id')::uuid, true) from deletion_fixture where name = 'job'),
  null::jsonb, 'force cannot take a current lease');
select ok((select public.arus_retry_deletion((value ->> 'id')::uuid, (value ->> 'lease_token')::uuid)
  from deletion_fixture where name = 'lease1'), 'worker can schedule a retry');
select is(public.arus_deletion_status(repeat('a', 64)), 'retry', 'receipt state communicates retry');
select is((select public.arus_claim_deletion((value ->> 'id')::uuid) from deletion_fixture where name = 'job'),
  null::jsonb, 'normal claim observes backoff');
insert into deletion_fixture select 'lease2', public.arus_claim_deletion((value ->> 'id')::uuid, true)
  from deletion_fixture where name = 'job';
select isnt((select value ->> 'lease_token' from deletion_fixture where name = 'lease2'),
  (select value ->> 'lease_token' from deletion_fixture where name = 'lease1'), 'a new claim changes the lease token');
select ok(not (select public.arus_purge_deletion_data((value ->> 'id')::uuid, (value ->> 'lease_token')::uuid)
  from deletion_fixture where name = 'lease1'), 'a stale worker cannot purge');
select ok((select public.arus_purge_deletion_data((value ->> 'id')::uuid, (value ->> 'lease_token')::uuid)
  from deletion_fixture where name = 'lease2'), 'current worker purges financial data');
select ok((select public.arus_purge_deletion_data((value ->> 'id')::uuid, (value ->> 'lease_token')::uuid)
  from deletion_fixture where name = 'lease2'), 'repeated purge succeeds after data is absent');
select ok(not (select public.arus_complete_deletion((value ->> 'id')::uuid, (value ->> 'lease_token')::uuid)
  from deletion_fixture where name = 'lease2'), 'completion refuses a remaining Auth identity');
reset role;

select is((
  select count(*) from public.activities where owner_id = '00000000-0000-4000-9000-000000000001'
), 0::bigint, 'purge removed activities');
select is((
  select count(*) from public.operations where owner_id = '00000000-0000-4000-9000-000000000001'
), 0::bigint, 'purge removed operations');
select is((
  select count(*) from public.profiles where id = '00000000-0000-4000-9000-000000000002'
), 1::bigint, 'another account remains unaffected');

update auth.users set email_confirmed_at = null where id = '00000000-0000-4000-9000-000000000001';
update auth.users set email_confirmed_at = now() where id = '00000000-0000-4000-9000-000000000001';
select is((
  select count(*) from public.profiles where id = '00000000-0000-4000-9000-000000000001'
), 0::bigint, 'existing unfinished job blocks profile bootstrap');

delete from auth.users where id = '00000000-0000-4000-9000-000000000001';
set local role service_role;
select ok((select public.arus_complete_deletion((value ->> 'id')::uuid, (value ->> 'lease_token')::uuid)
  from deletion_fixture where name = 'lease2'), 'worker completes after Auth removal');
select is(public.arus_deletion_status(repeat('a', 64)), 'done', 'status remains available after unlinking subject');
reset role;
select is((
  select subject_id from private.deletion_requests where receipt_digest = repeat('a', 64)
), null::uuid, 'completed job releases the subject reference');

insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-4000-9000-000000000001', 'arus-delete-one@example.test', now());
set local role service_role;
select is(public.arus_restore_deletion('00000000-0000-4000-9000-000000000001', repeat('a', 64)),
  (select value from deletion_fixture where name = 'job'), 'external marker requeues a restored identity');
reset role;
select is((
  select status from public.profiles where id = '00000000-0000-4000-9000-000000000001'
), 'deleting', 'restored profile is blocked before recovery is opened');

select * from finish();
rollback;
