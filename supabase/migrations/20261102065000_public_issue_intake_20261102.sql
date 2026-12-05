-- Application-owned problem reports are support records, not evidence of payment.
-- Keep anonymous table access closed. Only a server-side service-role function
-- accepts submissions; authenticated verified Office admins can read/review.
create table if not exists public.taxpay_public_issue_reports (
  id uuid primary key default gen_random_uuid(),
  reference text generated always as ('KRB-' || upper(substr(replace(id::text,'-',''),1,12))) stored unique,
  submission_key uuid not null unique,
  source_hash text not null check (source_hash ~ '^[a-f0-9]{64}$'),
  category text not null check (category in ('payment','reference','security')),
  details text not null check (char_length(btrim(details)) between 10 and 500),
  status text not null default 'received' check (status in ('received','in_review','resolved','closed')),
  review_note text,
  submitted_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  reviewed_by uuid
);
alter table public.taxpay_public_issue_reports enable row level security;
revoke all on public.taxpay_public_issue_reports from public,anon,authenticated;
grant select(id,reference,category,details,status,review_note,submitted_at,updated_at) on public.taxpay_public_issue_reports to authenticated;
-- Reviews are mediated by the verified Office bridge; no direct browser writes.
grant select,insert,update on public.taxpay_public_issue_reports to service_role;
create policy taxpay_public_issue_verified_admin_read
  on public.taxpay_public_issue_reports for select to authenticated
  using ((select public.taxpay_is_verified_portal_admin()));
-- The Office identity is verified by the existing server-side CMS bridge.
-- Narrow service-role function: server-derived source hash, atomic quota,
-- safe idempotent retries, and no public read of a ticket's private details.
create or replace function public.taxpay_record_public_issue(
  p_category text,p_details text,p_submission_key uuid,p_source_hash text
) returns jsonb language plpgsql security invoker set search_path=''
as $$
declare
 v_report public.taxpay_public_issue_reports%rowtype;
 v_details text := btrim(p_details);
begin
 if current_user <> 'service_role' then
   raise exception 'Server mediation required.' using errcode='42501';
 end if;
 if p_submission_key is null or p_category is null or p_category not in ('payment','reference','security')
    or v_details is null or char_length(v_details) not between 10 and 500
    or p_source_hash is null or p_source_hash !~ '^[a-f0-9]{64}$' then
   raise exception 'Invalid support submission.' using errcode='22023';
 end if;
 perform pg_advisory_xact_lock(hashtextextended(p_source_hash,0));
 select * into v_report from public.taxpay_public_issue_reports
   where submission_key=p_submission_key;
 if found then
   if v_report.source_hash is distinct from p_source_hash or v_report.category is distinct from p_category or v_report.details is distinct from v_details then
     raise exception 'Submission key collision.' using errcode='22023';
   end if;
   return jsonb_build_object('reference',v_report.reference,'status',v_report.status);
 end if;
 if (select count(*) from public.taxpay_public_issue_reports
     where source_hash=p_source_hash and submitted_at>now()-interval '1 hour')>=4 then
   raise exception 'Submission limit reached.' using errcode='P0001';
 end if;
 insert into public.taxpay_public_issue_reports(category,details,submission_key,source_hash)
   values(p_category,v_details,p_submission_key,p_source_hash)
   returning * into v_report;
 return jsonb_build_object('reference',v_report.reference,'status',v_report.status);
end;
$$;
revoke all on function public.taxpay_record_public_issue(text,text,uuid,text) from public,anon,authenticated;
grant execute on function public.taxpay_record_public_issue(text,text,uuid,text) to service_role;
comment on table public.taxpay_public_issue_reports is
 'Nonfinancial service report, not proof of payment, ACS settlement, Treasury credit or official NBR receipt.';

-- Immutable review history, written atomically with the report by the server.
create table public.taxpay_public_issue_review_history (
  id bigint generated always as identity primary key,
  report_id uuid not null references public.taxpay_public_issue_reports(id),
  previous_status text not null,
  next_status text not null,
  review_note text,
  reviewed_by uuid not null,
  reviewed_at timestamptz not null
);
alter table public.taxpay_public_issue_review_history enable row level security;
revoke all on public.taxpay_public_issue_review_history from public,anon,authenticated;
grant select,insert on public.taxpay_public_issue_review_history to service_role;
grant usage,select on sequence public.taxpay_public_issue_review_history_id_seq to service_role;

create function public.taxpay_review_public_issue(
  p_id uuid,p_expected_updated_at timestamptz,p_status text,p_note text,p_office_uid uuid
) returns jsonb language plpgsql security invoker set search_path=''
as $$
declare
  v_prior public.taxpay_public_issue_reports%rowtype;
  v_next public.taxpay_public_issue_reports%rowtype;
begin
  if current_user <> 'service_role' then
    raise exception 'Server mediation required.' using errcode='42501';
  end if;
  if p_id is null or p_expected_updated_at is null or p_office_uid is null
    or p_status is null or p_status not in ('received','in_review','resolved','closed')
    or char_length(coalesce(p_note,'')) > 500 then
    raise exception 'Invalid review.' using errcode='22023';
  end if;
  select * into v_prior from public.taxpay_public_issue_reports where id=p_id for update;
  if not found or v_prior.updated_at is distinct from p_expected_updated_at then
    raise exception 'Report changed in another session.' using errcode='40001';
  end if;
  update public.taxpay_public_issue_reports
    set status=p_status,review_note=nullif(btrim(p_note),''),
      reviewed_by=p_office_uid,
      updated_at=greatest(clock_timestamp(),v_prior.updated_at+interval '1 microsecond')
    where id=p_id returning * into v_next;
  insert into public.taxpay_public_issue_review_history
    (report_id,previous_status,next_status,review_note,reviewed_by,reviewed_at)
    values(v_next.id,v_prior.status,v_next.status,v_next.review_note,p_office_uid,v_next.updated_at);
  return jsonb_build_object('id',v_next.id,'category',v_next.category,'details',v_next.details,
    'status',v_next.status,'review_note',v_next.review_note,'submitted_at',v_next.submitted_at,'updated_at',v_next.updated_at);
end;
$$;
revoke all on function public.taxpay_review_public_issue(uuid,timestamptz,text,text,uuid) from public,anon,authenticated;
grant execute on function public.taxpay_review_public_issue(uuid,timestamptz,text,text,uuid) to service_role;
