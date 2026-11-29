-- Phase 9: Complete Admin Account/Assignment RPC sync, non-destructive admin_assign_issue,
-- notification_settings configuration, and automatic new-issue notification trigger.

-- 1. Seed notification_settings idempotently
insert into public.settings (key, value, description)
values (
  'notification_settings',
  '{"notify_admins_on_new_issue": true, "notify_citizens_on_status": true, "notify_citizens_on_progress_note": true}'::jsonb,
  'Controls automatic in-app notifications for new citizen submissions, status transitions, and field progress notes'
)
on conflict (key) do nothing;

-- 2. Trigger notifying active administrators on new issue creation
create or replace function public.notify_admins_on_new_issue()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_enabled boolean := true;
begin
  select coalesce((s.value ->> 'notify_admins_on_new_issue')::boolean, true)
  into v_enabled
  from public.settings s
  where s.key = 'notification_settings';

  if coalesce(v_enabled, true) then
    insert into public.notifications (user_id, issue_id, type)
    select p.id, new.id, 'submitted'
    from public.profiles p
    where p.role = 'admin'::public.user_role
      and p.is_active = true
      and p.id <> new.created_by;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_issues_notify_admins on public.issues;
create trigger trg_issues_notify_admins
  after insert on public.issues
  for each row
  execute function public.notify_admins_on_new_issue();

-- 3. Synchronize admin_update_account parameter name (p_target_user_id) while preserving positional signature
drop function if exists public.admin_update_account(uuid, public.user_role, boolean, text, text);

create function public.admin_update_account(
  p_target_user_id uuid,
  p_role public.user_role default null,
  p_is_active boolean default null,
  p_full_name text default null,
  p_phone text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid;
  v_target public.profiles;
begin
  v_admin_id := auth.uid();
  if v_admin_id is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'ERR_UNAUTHENTICATED';
  end if;
  if not public.is_admin() then
    raise exception 'ERR_FORBIDDEN';
  end if;

  select * into v_target
  from public.profiles p
  where p.id = p_target_user_id
  for update;

  if not found then
    raise exception 'ERR_USER_NOT_FOUND';
  end if;

  if p_target_user_id = v_admin_id and (
    (p_is_active is not null and p_is_active = false)
    or (p_role is not null and p_role <> 'admin'::public.user_role)
  ) then
    raise exception 'ERR_CANNOT_MODIFY_SELF';
  end if;

  update public.profiles
  set
    role = coalesce(p_role, role),
    is_active = coalesce(p_is_active, is_active),
    full_name = case when p_full_name is not null then nullif(btrim(p_full_name), '') else full_name end,
    phone = case when p_phone is not null then nullif(btrim(p_phone), '') else phone end
  where id = p_target_user_id;

  insert into public.audit_logs (actor_id, actor_role, action, target_type, target_id, details)
  values (
    v_admin_id,
    'admin'::public.user_role,
    'admin_update_account',
    'profile',
    p_target_user_id,
    jsonb_build_object(
      'role', coalesce(p_role, v_target.role)::text,
      'is_active', coalesce(p_is_active, v_target.is_active)
    )
  );
end;
$$;

revoke all on function public.admin_update_account(uuid, public.user_role, boolean, text, text) from public, anon;
grant execute on function public.admin_update_account(uuid, public.user_role, boolean, text, text) to authenticated;

-- 4. Synchronize admin_upsert_authority_assignment with can_assign & optional NULL city_id
drop function if exists public.admin_upsert_authority_assignment(uuid, uuid, uuid, boolean, boolean, boolean, boolean, boolean);

create function public.admin_upsert_authority_assignment(
  p_user_id uuid,
  p_department_id uuid,
  p_city_id uuid default null,
  p_can_verify boolean default true,
  p_can_assign boolean default true,
  p_can_resolve boolean default true,
  p_can_reject boolean default false,
  p_is_active boolean default true,
  p_promote_if_citizen boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid;
  v_role public.user_role;
  v_assignment_id uuid;
begin
  v_admin_id := auth.uid();
  if v_admin_id is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'ERR_UNAUTHENTICATED';
  end if;
  if not public.is_admin() then
    raise exception 'ERR_FORBIDDEN';
  end if;

  select p.role into v_role
  from public.profiles p
  where p.id = p_user_id
  for update;

  if not found then
    raise exception 'ERR_USER_NOT_FOUND';
  end if;

  if v_role = 'admin'::public.user_role then
    raise exception 'ERR_CANNOT_DEMOTE_ADMIN';
  end if;

  if v_role = 'citizen'::public.user_role then
    if not p_promote_if_citizen then
      raise exception 'ERR_NOT_AUTHORITY_ROLE';
    end if;
    update public.profiles
    set role = 'authority'::public.user_role
    where id = p_user_id;
  end if;

  if not exists (select 1 from public.departments d where d.id = p_department_id) then
    raise exception 'ERR_INVALID_DEPARTMENT';
  end if;
  if p_city_id is not null and not exists (select 1 from public.cities c where c.id = p_city_id) then
    raise exception 'ERR_INVALID_CITY';
  end if;

  if p_city_id is null then
    update public.authority_assignments
    set
      can_verify = coalesce(p_can_verify, true),
      can_assign = coalesce(p_can_assign, true),
      can_resolve = coalesce(p_can_resolve, true),
      can_reject = coalesce(p_can_reject, false),
      is_active = coalesce(p_is_active, true),
      updated_at = now()
    where user_id = p_user_id
      and department_id = p_department_id
      and city_id is null
    returning id into v_assignment_id;

    if v_assignment_id is null then
      insert into public.authority_assignments (
        user_id, department_id, city_id,
        can_verify, can_assign, can_resolve, can_reject,
        is_active, created_by, updated_at
      )
      values (
        p_user_id, p_department_id, null,
        coalesce(p_can_verify, true),
        coalesce(p_can_assign, true),
        coalesce(p_can_resolve, true),
        coalesce(p_can_reject, false),
        coalesce(p_is_active, true),
        v_admin_id, now()
      )
      returning id into v_assignment_id;
    end if;
  else
    insert into public.authority_assignments (
      user_id, department_id, city_id,
      can_verify, can_assign, can_resolve, can_reject,
      is_active, created_by, updated_at
    )
    values (
      p_user_id, p_department_id, p_city_id,
      coalesce(p_can_verify, true),
      coalesce(p_can_assign, true),
      coalesce(p_can_resolve, true),
      coalesce(p_can_reject, false),
      coalesce(p_is_active, true),
      v_admin_id, now()
    )
    on conflict (user_id, department_id, city_id) do update set
      can_verify = excluded.can_verify,
      can_assign = excluded.can_assign,
      can_resolve = excluded.can_resolve,
      can_reject = excluded.can_reject,
      is_active = excluded.is_active,
      updated_at = now()
    returning id into v_assignment_id;
  end if;

  insert into public.audit_logs (actor_id, actor_role, action, target_type, target_id, details)
  values (
    v_admin_id,
    'admin'::public.user_role,
    'admin_upsert_authority_assignment',
    'authority_assignment',
    v_assignment_id,
    jsonb_build_object(
      'user_id', p_user_id,
      'department_id', p_department_id,
      'city_id', p_city_id,
      'can_assign', coalesce(p_can_assign, true),
      'is_active', coalesce(p_is_active, true)
    )
  );

  return v_assignment_id;
end;
$$;

revoke all on function public.admin_upsert_authority_assignment(uuid, uuid, uuid, boolean, boolean, boolean, boolean, boolean, boolean) from public, anon;
grant execute on function public.admin_upsert_authority_assignment(uuid, uuid, uuid, boolean, boolean, boolean, boolean, boolean, boolean) to authenticated;

-- 5. Add 3-argument frontend overload for admin_provision_authority_by_email returning user_id
create or replace function public.admin_provision_authority_by_email(
  p_email text,
  p_full_name text default null,
  p_phone text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid;
  v_user_id uuid;
  v_role public.user_role;
begin
  v_admin_id := auth.uid();
  if v_admin_id is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'ERR_UNAUTHENTICATED';
  end if;
  if not public.is_admin() then
    raise exception 'ERR_FORBIDDEN';
  end if;

  select u.id into v_user_id
  from auth.users u
  where lower(u.email) = lower(btrim(coalesce(p_email, '')))
  limit 1;

  if v_user_id is null then
    raise exception 'ERR_USER_NOT_FOUND';
  end if;

  select p.role into v_role
  from public.profiles p
  where p.id = v_user_id
  for update;

  if not found then
    raise exception 'ERR_USER_NOT_FOUND';
  end if;

  if v_role = 'admin'::public.user_role then
    raise exception 'ERR_CANNOT_DEMOTE_ADMIN';
  end if;

  update public.profiles
  set
    role = 'authority'::public.user_role,
    is_active = true,
    full_name = case when p_full_name is not null and btrim(p_full_name) <> '' then btrim(p_full_name) else full_name end,
    phone = case when p_phone is not null and btrim(p_phone) <> '' then btrim(p_phone) else phone end
  where id = v_user_id;

  insert into public.audit_logs (actor_id, actor_role, action, target_type, target_id, details)
  values (
    v_admin_id,
    'admin'::public.user_role,
    'admin_provision_authority_by_email',
    'profile',
    v_user_id,
    jsonb_build_object('email', lower(btrim(p_email)))
  );

  return v_user_id;
end;
$$;

revoke all on function public.admin_provision_authority_by_email(text, text, text) from public, anon;
grant execute on function public.admin_provision_authority_by_email(text, text, text) to authenticated;

-- 6. Make admin_assign_issue preserve severity_override when omitted and allow All-Cities authority scope
create or replace function public.admin_assign_issue(
  p_issue_id uuid,
  p_department_id uuid default null,
  p_assigned_to uuid default null,
  p_severity_override smallint default null,
  p_due_at timestamptz default null,
  p_advance_to_assigned boolean default false,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin_id uuid;
  v_issue public.issues;
  v_target_dept uuid;
  v_next_status public.issue_status;
  v_note text;
begin
  v_admin_id := auth.uid();
  if v_admin_id is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then
    raise exception 'ERR_UNAUTHENTICATED';
  end if;
  if not public.is_admin() then
    raise exception 'ERR_FORBIDDEN';
  end if;

  select * into v_issue
  from public.issues i
  where i.id = p_issue_id
  for update;

  if not found then
    raise exception 'ERR_ISSUE_NOT_FOUND';
  end if;

  v_target_dept := coalesce(p_department_id, v_issue.department_id);

  if p_department_id is not null and not exists (
    select 1 from public.departments d where d.id = p_department_id and d.is_active = true
  ) then
    raise exception 'ERR_INVALID_DEPARTMENT';
  end if;

  if p_assigned_to is not null then
    if v_target_dept is null then
      raise exception 'ERR_DEPARTMENT_REQUIRED';
    end if;
    if not exists (
      select 1
      from public.profiles p
      join public.authority_assignments aa on aa.user_id = p.id
      where p.id = p_assigned_to
        and p.role = 'authority'::public.user_role
        and p.is_active = true
        and aa.is_active = true
        and (aa.city_id is null or aa.city_id = v_issue.city_id)
        and aa.department_id = v_target_dept
    ) then
      raise exception 'ERR_INVALID_AUTHORITY_ASSIGNEE';
    end if;
  end if;

  if p_severity_override is not null and p_severity_override not between 1 and 5 then
    raise exception 'ERR_INVALID_SEVERITY';
  end if;

  v_next_status := v_issue.status;
  if p_advance_to_assigned and v_target_dept is not null and v_issue.status in ('reported'::public.issue_status, 'verified'::public.issue_status) then
    v_next_status := 'assigned'::public.issue_status;
  end if;

  v_note := nullif(btrim(coalesce(p_note, '')), '');

  update public.issues
  set
    department_id = v_target_dept,
    assigned_to = p_assigned_to,
    assigned_at = case when p_department_id is not null or p_assigned_to is not null then coalesce(assigned_at, now()) else assigned_at end,
    severity_override = coalesce(p_severity_override, severity_override),
    due_at = coalesce(p_due_at, due_at),
    status = v_next_status,
    verified_at = case when v_next_status = 'assigned'::public.issue_status then coalesce(verified_at, now()) else verified_at end,
    updated_at = now()
  where id = p_issue_id;

  if v_next_status <> v_issue.status then
    insert into public.status_history (issue_id, from_status, to_status, changed_by, note)
    values (p_issue_id, v_issue.status, v_next_status, v_admin_id, v_note);

    insert into public.notifications (user_id, issue_id, type)
    select distinct r.user_id, p_issue_id, v_next_status::text
    from public.reports r
    where r.issue_id = p_issue_id;
  end if;

  insert into public.audit_logs (actor_id, actor_role, action, target_type, target_id, details)
  values (
    v_admin_id,
    'admin'::public.user_role,
    'admin_assign_issue',
    'issue',
    p_issue_id,
    jsonb_build_object(
      'department_id', v_target_dept,
      'assigned_to', p_assigned_to,
      'severity_override', coalesce(p_severity_override, v_issue.severity_override),
      'status', v_next_status::text
    )
  );
end;
$$;

revoke all on function public.admin_assign_issue(uuid, uuid, uuid, smallint, timestamptz, boolean, text) from public, anon;
grant execute on function public.admin_assign_issue(uuid, uuid, uuid, smallint, timestamptz, boolean, text) to authenticated;
