alter table private.deletion_requests
  add column lease_token uuid,
  add column lease_expires_at timestamptz,
  add column data_purged_at timestamptz;

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'arus_deletion_worker') then
    create role arus_deletion_worker nologin nobypassrls;
  elsif exists (
    select 1 from pg_roles where rolname = 'arus_deletion_worker'
      and (rolcanlogin or rolsuper or rolbypassrls)
  ) then
    raise exception 'Unsafe privileges for arus_deletion_worker';
  end if;
end;
$$;

grant arus_deletion_worker to current_user;
grant usage, create on schema public, private to arus_deletion_worker;
grant select, insert, update on private.deletion_requests to arus_deletion_worker;
grant select (id, status), update (status), delete on public.profiles to arus_deletion_worker;
grant delete on public.activities, public.operations, public.categories, public.wallets to arus_deletion_worker;
grant select (owner_id) on public.activities, public.operations, public.categories, public.wallets to arus_deletion_worker;

create policy deletion_worker_queue on private.deletion_requests for all to arus_deletion_worker
  using (true) with check (true);

create policy deletion_worker_profiles_select on public.profiles for select to arus_deletion_worker
  using (true);
create policy deletion_worker_profiles_update on public.profiles for update to arus_deletion_worker
  using (true) with check (status = 'deleting');
create policy deletion_worker_profiles_delete on public.profiles for delete to arus_deletion_worker
  using (status = 'deleting');

create policy deletion_worker_activities_select on public.activities for select to arus_deletion_worker
  using (exists (select 1 from public.profiles p where p.id = owner_id and p.status = 'deleting'));
create policy deletion_worker_activities_delete on public.activities for delete to arus_deletion_worker
  using (exists (select 1 from public.profiles p where p.id = owner_id and p.status = 'deleting'));
create policy deletion_worker_operations_select on public.operations for select to arus_deletion_worker
  using (exists (select 1 from public.profiles p where p.id = owner_id and p.status = 'deleting'));
create policy deletion_worker_operations_delete on public.operations for delete to arus_deletion_worker
  using (exists (select 1 from public.profiles p where p.id = owner_id and p.status = 'deleting'));
create policy deletion_worker_categories_select on public.categories for select to arus_deletion_worker
  using (exists (select 1 from public.profiles p where p.id = owner_id and p.status = 'deleting'));
create policy deletion_worker_categories_delete on public.categories for delete to arus_deletion_worker
  using (exists (select 1 from public.profiles p where p.id = owner_id and p.status = 'deleting'));
create policy deletion_worker_wallets_select on public.wallets for select to arus_deletion_worker
  using (exists (select 1 from public.profiles p where p.id = owner_id and p.status = 'deleting'));
create policy deletion_worker_wallets_delete on public.wallets for delete to arus_deletion_worker
  using (exists (select 1 from public.profiles p where p.id = owner_id and p.status = 'deleting'));

-- Maintenance only needs to verify absence. Identity removal is owned by Supabase Auth.
create function private.arus_deletion_identity_exists(subject uuid)
returns boolean
language sql
security definer
set search_path = ''
return exists (select 1 from auth.users u where u.id = subject);

revoke all on function private.arus_deletion_identity_exists(uuid) from public, anon, authenticated, service_role;
grant execute on function private.arus_deletion_identity_exists(uuid) to arus_deletion_worker;

create function private.arus_enqueue_deletion(subject uuid, digest text, restoring boolean)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  job private.deletion_requests%rowtype;
  candidate private.deletion_requests%rowtype;
  has_profile boolean;
begin
  if subject is null or digest is null or digest !~ '^[0-9a-f]{64}$' then
    return null;
  end if;

  -- Serialize enqueue for subjects without a profile as well as subjects in the app.
  perform pg_advisory_xact_lock(hashtextextended(subject::text, 68457544));
  for candidate in
    select q.* from private.deletion_requests q
    where q.subject_id = subject or q.receipt_digest = digest
    order by q.id
    for update
  loop
    if candidate.receipt_digest <> digest
       or (candidate.subject_id is not null and candidate.subject_id <> subject) then
      return null;
    end if;
    job := candidate;
  end loop;

  if job.id is not null and (job.state <> 'done' or not restoring) then
    return jsonb_build_object('id', job.id, 'state', job.state);
  end if;

  -- Use the same profile lock as ordinary account and activity writes.
  perform p.id from public.profiles p where p.id = subject for update;
  has_profile := found;
  if not has_profile then
    if not restoring then
      return null;
    end if;
    if not private.arus_deletion_identity_exists(subject) and job.state = 'done' then
      return jsonb_build_object('id', job.id, 'state', job.state);
    end if;
  end if;

  update public.profiles p set status = 'deleting'
  where p.id = subject and p.status <> 'deleting';

  if job.id is null then
    insert into private.deletion_requests (subject_id, receipt_digest, state)
    values (subject, digest, 'queued')
    returning * into job;
  else
    update private.deletion_requests q
    set subject_id = subject, state = 'queued', attempts = 0,
        next_attempt_at = null, completed_at = null, error_code = null,
        lease_token = null, lease_expires_at = null, data_purged_at = null
    where q.id = job.id
    returning * into job;
  end if;

  return jsonb_build_object('id', job.id, 'state', job.state);
end;
$$;

revoke all on function private.arus_enqueue_deletion(uuid, text, boolean) from public, anon, authenticated, service_role;
alter function private.arus_enqueue_deletion(uuid, text, boolean) owner to arus_deletion_worker;

create function public.arus_request_deletion(subject uuid, receipt_digest text)
returns jsonb
language sql
security definer
set search_path = ''
return private.arus_enqueue_deletion(subject, receipt_digest, false);

create function public.arus_restore_deletion(subject uuid, receipt_digest text)
returns jsonb
language sql
security definer
set search_path = ''
return private.arus_enqueue_deletion(subject, receipt_digest, true);

create function public.arus_deletion_status(receipt_digest text)
returns text
language sql
stable
security definer
set search_path = ''
return (
  select q.state from private.deletion_requests q
  where q.receipt_digest = arus_deletion_status.receipt_digest
);

create function public.arus_claim_deletion(job_id uuid default null, force boolean default false)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  with candidate as (
    select q.id from private.deletion_requests q
    where q.subject_id is not null and (job_id is null or q.id = job_id)
      and (
        q.state = 'queued'
        or (q.state = 'retry' and (force or q.next_attempt_at is null or q.next_attempt_at <= statement_timestamp()))
        or (q.state = 'running' and (q.lease_expires_at is null or q.lease_expires_at <= statement_timestamp()))
      )
    order by coalesce(q.next_attempt_at, q.requested_at), q.requested_at, q.id
    limit 1
    for update skip locked
  )
  update private.deletion_requests q
  set state = 'running', attempts = q.attempts + case when q.attempts < 2147483647 then 1 else 0 end,
      lease_token = gen_random_uuid(), lease_expires_at = statement_timestamp() + interval '5 minutes',
      next_attempt_at = null, error_code = null
  from candidate c
  where q.id = c.id
  returning jsonb_build_object(
    'id', q.id, 'subject_id', q.subject_id, 'lease_token', q.lease_token, 'receipt_digest', q.receipt_digest
  );
$$;

create function public.arus_purge_deletion_data(job_id uuid, lease_token uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  job private.deletion_requests%rowtype;
begin
  select q.* into job from private.deletion_requests q
  where q.id = job_id and q.subject_id is not null and q.state = 'running'
    and q.lease_token = arus_purge_deletion_data.lease_token and q.lease_expires_at > clock_timestamp()
  for update;
  if not found then
    return false;
  end if;

  -- The worker must persist the recovery marker before invoking this transaction.
  delete from public.activities a where a.owner_id = job.subject_id;
  delete from public.operations o where o.owner_id = job.subject_id;
  delete from public.categories c where c.owner_id = job.subject_id;
  delete from public.wallets w where w.owner_id = job.subject_id;
  delete from public.profiles p where p.id = job.subject_id;

  if exists (select 1 from public.profiles p where p.id = job.subject_id) then
    raise exception 'deletion_profile_not_blocked';
  end if;

  update private.deletion_requests q
  set data_purged_at = coalesce(q.data_purged_at, clock_timestamp())
  where q.id = job.id;
  return true;
end;
$$;

create function public.arus_complete_deletion(job_id uuid, lease_token uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  job private.deletion_requests%rowtype;
begin
  select q.* into job from private.deletion_requests q
  where q.id = job_id and q.subject_id is not null and q.state = 'running'
    and q.lease_token = arus_complete_deletion.lease_token and q.lease_expires_at > clock_timestamp()
  for update;
  if not found or job.data_purged_at is null
     or exists (select 1 from public.profiles p where p.id = job.subject_id)
     or private.arus_deletion_identity_exists(job.subject_id) then
    return false;
  end if;

  update private.deletion_requests q
  set state = 'done', subject_id = null, completed_at = clock_timestamp(),
      lease_token = null, lease_expires_at = null, next_attempt_at = null, error_code = null
  where q.id = job.id;
  return true;
end;
$$;

create function public.arus_retry_deletion(job_id uuid, lease_token uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update private.deletion_requests q
  set state = 'retry', lease_token = null, lease_expires_at = null, error_code = 'worker_failure',
      next_attempt_at = clock_timestamp() + make_interval(secs => least(3600, 30 * (1 << least(greatest(q.attempts - 1, 0), 7))))
  where q.id = job_id and q.state = 'running'
    and q.lease_token = arus_retry_deletion.lease_token and q.lease_expires_at > clock_timestamp();
  return found;
end;
$$;

revoke all on function public.arus_request_deletion(uuid, text), public.arus_restore_deletion(uuid, text),
  public.arus_deletion_status(text), public.arus_claim_deletion(uuid, boolean),
  public.arus_purge_deletion_data(uuid, uuid), public.arus_complete_deletion(uuid, uuid),
  public.arus_retry_deletion(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function public.arus_request_deletion(uuid, text), public.arus_restore_deletion(uuid, text),
  public.arus_deletion_status(text), public.arus_claim_deletion(uuid, boolean),
  public.arus_purge_deletion_data(uuid, uuid), public.arus_complete_deletion(uuid, uuid),
  public.arus_retry_deletion(uuid, uuid) to service_role;

alter function public.arus_request_deletion(uuid, text) owner to arus_deletion_worker;
alter function public.arus_restore_deletion(uuid, text) owner to arus_deletion_worker;
alter function public.arus_deletion_status(text) owner to arus_deletion_worker;
alter function public.arus_claim_deletion(uuid, boolean) owner to arus_deletion_worker;
alter function public.arus_purge_deletion_data(uuid, uuid) owner to arus_deletion_worker;
alter function public.arus_complete_deletion(uuid, uuid) owner to arus_deletion_worker;
alter function public.arus_retry_deletion(uuid, uuid) owner to arus_deletion_worker;

revoke create on schema public, private from arus_deletion_worker;
revoke arus_deletion_worker from current_user;
