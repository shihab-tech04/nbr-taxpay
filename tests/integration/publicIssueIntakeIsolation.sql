-- Disposable Supabase only: every write is rolled back.
begin;
do $$
begin
  if to_regclass('public.taxpay_public_issue_reports') is null then
    raise exception 'Public issue table is missing';
  end if;
  if has_table_privilege('anon','public.taxpay_public_issue_reports','SELECT')
    or has_table_privilege('anon','public.taxpay_public_issue_reports','INSERT')
    or has_table_privilege('authenticated','public.taxpay_public_issue_reports','INSERT')
    or has_table_privilege('authenticated','public.taxpay_public_issue_reports','DELETE') then
    raise exception 'Public issue grants are unsafe';
  end if;
  if has_function_privilege('anon','public.taxpay_record_public_issue(text,text,uuid,text)','EXECUTE')
    or has_function_privilege('authenticated','public.taxpay_record_public_issue(text,text,uuid,text)','EXECUTE') then
    raise exception 'RPC must be server-only';
  end if;
end;
$$;

set local role service_role;
select public.taxpay_record_public_issue('payment',
  'A support report which has no financial ledger effect.',
  '11111111-1111-4111-8111-111111111111'::uuid,repeat('a',64));
select public.taxpay_record_public_issue('payment',
  'A support report which has no financial ledger effect.',
  '11111111-1111-4111-8111-111111111111'::uuid,repeat('a',64));
reset role;

do $$
declare
  v_count integer;
  v_ref text;
  v_status text;
begin
  select count(*),max(reference),max(status)
  into v_count,v_ref,v_status
  from public.taxpay_public_issue_reports;
  if v_count <> 1 then
    raise exception 'Idempotent retry produced % records',v_count;
  end if;
  if v_status <> 'received' then
    raise exception 'Unexpected issue status: %',v_status;
  end if;
  if v_ref !~ '^KRB-[A-F0-9]{12}$' then
    raise exception 'Invalid issue reference: %',v_ref;
  end if;
end;
$$;
-- Check private columns, server-only review and durable optimistic history.
do $$
begin
  if has_column_privilege('authenticated','public.taxpay_public_issue_reports','source_hash','SELECT')
    or has_column_privilege('authenticated','public.taxpay_public_issue_reports','submission_key','SELECT')
    or has_column_privilege('authenticated','public.taxpay_public_issue_reports','status','UPDATE')
    or has_table_privilege('authenticated','public.taxpay_public_issue_review_history','SELECT')
    or has_function_privilege('authenticated','public.taxpay_review_public_issue(uuid,timestamptz,text,text,uuid)','EXECUTE')
    or has_function_privilege('anon','public.taxpay_review_public_issue(uuid,timestamptz,text,text,uuid)','EXECUTE') then
    raise exception 'Review access unsafe';
  end if;
end;
$$;
set local role service_role;
do $$
declare v_id uuid; v_old timestamptz; v_result jsonb;
begin
  select id,updated_at into v_id,v_old from public.taxpay_public_issue_reports;
  v_result:=public.taxpay_review_public_issue(v_id,v_old,'in_review','Checking',
    '22222222-2222-4222-8222-222222222222'::uuid);
  if v_result->>'status'<>'in_review' or v_result ? 'source_hash' or v_result ? 'submission_key' then
    raise exception 'Review response invalid';
  end if;
  begin
    perform public.taxpay_review_public_issue(v_id,v_old,'closed','Stale',
      '22222222-2222-4222-8222-222222222222'::uuid);
    raise exception 'Stale review accepted';
  exception when serialization_failure then null;
  end;
  if (select count(*) from public.taxpay_public_issue_review_history where report_id=v_id
      and previous_status='received' and next_status='in_review')<>1 then
    raise exception 'Review history not persisted exactly once';
  end if;
end;
$$;
reset role;
rollback;
