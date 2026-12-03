-- M03: independent read and dismissal state on existing recipient ACK records.
-- No new roles, recipient eligibility, payments or account scope. Retain existing
-- legacy ACK behavior and timestamps; old ACKs remain dismissed at rollout.
BEGIN;

ALTER TABLE taxpay_guest_private.demo_received_payment_notice_ack
  ADD COLUMN is_read boolean NOT NULL DEFAULT true,
  ADD COLUMN dismissed_at timestamptz,
  ALTER COLUMN acknowledged_at DROP NOT NULL;
UPDATE taxpay_guest_private.demo_received_payment_notice_ack SET dismissed_at=acknowledged_at WHERE dismissed_at IS NULL;
ALTER TABLE taxpay_guest_private.demo_received_payment_notice_ack ADD CONSTRAINT demo_notice_read_has_timestamp
  CHECK (NOT is_read OR acknowledged_at IS NOT NULL);
DO $demo_state$
DECLARE
  v_oid regprocedure := 'public.taxpay_demo_received_payment_notices(text,text,text,integer,integer)'::regprocedure;
  v_original text; v_revised text; v_before jsonb; v_after jsonb;
  v_old text[] := ARRAY[
    $old$v_ack_at timestamptz;$old$,
    $old$p_action NOT IN ('list','unread','ack')$old$,
    $old$IF p_action='ack' THEN
    IF p_event_id IS NULL OR length(p_event_id)>200 OR NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements(v_events) AS event(value)
      WHERE event.value->>'eventId'=p_event_id
    ) THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND'; END IF;
    INSERT INTO taxpay_guest_private.demo_received_payment_notice_ack
      (demo_id,event_id) VALUES (v_demo,p_event_id)
      ON CONFLICT (demo_id,event_id) DO NOTHING;
    SELECT acknowledged_at INTO v_ack_at
      FROM taxpay_guest_private.demo_received_payment_notice_ack
      WHERE demo_id=v_demo AND event_id=p_event_id;
    RETURN jsonb_build_object(
      'eventId',p_event_id,'isRead',true,'acknowledgedAt',v_ack_at
    );
  END IF;$old$,
    $old$p_action='list' OR ack.event_id IS NULL$old$,
    $old$'isRead',ack.acknowledged_at IS NOT NULL,
        'acknowledgedAt',ack.acknowledged_at)$old$
  ];
  v_new text[] := ARRAY[
    $new$v_ack_at timestamptz;
  v_state_read boolean;
  v_state_dismissed timestamptz;$new$,
    $new$p_action NOT IN ('list','unread','ack','state-list','dismiss','mark-read','mark-unread')$new$,
    $new$IF p_action IN ('ack','dismiss','mark-read','mark-unread') THEN
    IF p_event_id IS NULL OR length(p_event_id)>200 OR NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements(v_events) AS event(value)
      WHERE event.value->>'eventId'=p_event_id
    ) THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND'; END IF;
    -- Legacy ACK combined read and popup dismissal. Explicit state actions
    -- update only their own dimension. Preserve the old ACK timestamp on unread.
    INSERT INTO taxpay_guest_private.demo_received_payment_notice_ack AS state
      (demo_id,event_id,is_read,acknowledged_at,dismissed_at)
      VALUES (v_demo,p_event_id,p_action IN ('ack','mark-read'),
        CASE WHEN p_action IN ('ack','mark-read') THEN now() END,
        CASE WHEN p_action IN ('ack','dismiss') THEN now() END)
      ON CONFLICT (demo_id,event_id) DO UPDATE SET
        is_read=CASE WHEN p_action IN ('ack','mark-read') THEN true
          WHEN p_action='mark-unread' THEN false ELSE state.is_read END,
        acknowledged_at=CASE WHEN p_action IN ('ack','mark-read') AND NOT state.is_read
          THEN excluded.acknowledged_at ELSE state.acknowledged_at END,
        dismissed_at=CASE WHEN p_action IN ('ack','dismiss')
          THEN coalesce(state.dismissed_at,excluded.dismissed_at) ELSE state.dismissed_at END
      RETURNING CASE WHEN state.is_read THEN state.acknowledged_at END,
        state.is_read,state.dismissed_at INTO v_ack_at,v_state_read,v_state_dismissed;
    IF p_action='ack' THEN
      RETURN jsonb_build_object('eventId',p_event_id,'isRead',true,'acknowledgedAt',v_ack_at);
    END IF;
    RETURN jsonb_build_object('eventId',p_event_id,'isRead',v_state_read,'acknowledgedAt',v_ack_at,
      'isDismissed',v_state_dismissed IS NOT NULL,'dismissedAt',v_state_dismissed);
  END IF;$new$,
    $new$p_action IN ('list','state-list') OR NOT coalesce(ack.is_read,false)$new$,
    $new$'isRead',coalesce(ack.is_read,false),
        'acknowledgedAt',CASE WHEN ack.is_read THEN ack.acknowledged_at END)
      || CASE WHEN p_action='state-list' THEN jsonb_build_object(
        'isDismissed',ack.dismissed_at IS NOT NULL,'dismissedAt',ack.dismissed_at) ELSE '{}'::jsonb END$new$
  ];
  v_count integer; i integer;
BEGIN
  v_original:=pg_catalog.pg_get_functiondef(v_oid);
  IF strpos(v_original,$guard$taxpay_guest_private.touch_session(p_capability_hash)$guard$)=0
    OR strpos(v_original,'NOTICE_NOT_FOUND')=0
  THEN RAISE EXCEPTION 'NOTICE_STATE_SCOPE_BASELINE_MISMATCH_demo'; END IF;
  v_revised:=v_original;
  FOR i IN 1..array_length(v_old,1) LOOP
    v_count:=(length(v_revised)-length(replace(v_revised,v_old[i],'')))/length(v_old[i]);
    IF v_count<>CASE WHEN i=4 THEN 2 ELSE 1 END
    THEN RAISE EXCEPTION 'NOTICE_STATE_BASELINE_MISMATCH_demo_%',i; END IF;
    v_revised:=replace(v_revised,v_old[i],v_new[i]);
  END LOOP;
  SELECT jsonb_build_object('owner',proowner,'acl',proacl::text,'security',prosecdef,
    'volatility',provolatile,'config',proconfig) INTO v_before FROM pg_catalog.pg_proc WHERE oid=v_oid;
  EXECUTE v_revised;
  SELECT jsonb_build_object('owner',proowner,'acl',proacl::text,'security',prosecdef,
    'volatility',provolatile,'config',proconfig) INTO v_after FROM pg_catalog.pg_proc WHERE oid=v_oid;
  IF v_before IS DISTINCT FROM v_after OR pg_catalog.pg_get_functiondef(v_oid) IS DISTINCT FROM v_revised
  THEN RAISE EXCEPTION 'NOTICE_STATE_SCOPE_DRIFT_demo'; END IF;
END
$demo_state$;

ALTER TABLE taxpay_guest_private.account_received_payment_notice_ack
  ADD COLUMN is_read boolean NOT NULL DEFAULT true,
  ADD COLUMN dismissed_at timestamptz,
  ALTER COLUMN acknowledged_at DROP NOT NULL;
UPDATE taxpay_guest_private.account_received_payment_notice_ack SET dismissed_at=acknowledged_at WHERE dismissed_at IS NULL;
ALTER TABLE taxpay_guest_private.account_received_payment_notice_ack ADD CONSTRAINT account_notice_read_has_timestamp
  CHECK (NOT is_read OR acknowledged_at IS NOT NULL);
DO $account_state$
DECLARE
  v_oid regprocedure := 'public.taxpay_account_received_payment_notices(text,text,integer,integer)'::regprocedure;
  v_original text; v_revised text; v_before jsonb; v_after jsonb;
  v_old text[] := ARRAY[
    $old$v_ack timestamptz;$old$,
    $old$p_action NOT IN ('list','unread','ack')$old$,
    $old$IF p_action='ack' THEN
    IF p_event_id IS NULL OR length(p_event_id)>200 OR NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements(v_events) AS item(value)
      WHERE item.value->>'eventId'=p_event_id
    ) THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;
    INSERT INTO taxpay_guest_private.account_received_payment_notice_ack(owner_uid,event_id)
      VALUES(v_actor,p_event_id)
      ON CONFLICT(owner_uid,event_id) DO NOTHING;
    SELECT acknowledged_at INTO v_ack
      FROM taxpay_guest_private.account_received_payment_notice_ack
      WHERE owner_uid=v_actor AND event_id=p_event_id;
    RETURN jsonb_build_object('eventId',p_event_id,'isRead',true,'acknowledgedAt',v_ack);
  END IF;$old$,
    $old$p_action='list' OR ack.event_id IS NULL$old$,
    $old$'isRead',ack.acknowledged_at IS NOT NULL,
      'acknowledgedAt',ack.acknowledged_at)$old$
  ];
  v_new text[] := ARRAY[
    $new$v_ack timestamptz;
  v_state_read boolean;
  v_state_dismissed timestamptz;$new$,
    $new$p_action NOT IN ('list','unread','ack','state-list','dismiss','mark-read','mark-unread')$new$,
    $new$IF p_action IN ('ack','dismiss','mark-read','mark-unread') THEN
    IF p_event_id IS NULL OR length(p_event_id)>200 OR NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements(v_events) AS item(value)
      WHERE item.value->>'eventId'=p_event_id
    ) THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;
    -- Legacy ACK combined read and popup dismissal. Explicit state actions
    -- update only their own dimension. Preserve the old ACK timestamp on unread.
    INSERT INTO taxpay_guest_private.account_received_payment_notice_ack AS state
      (owner_uid,event_id,is_read,acknowledged_at,dismissed_at)
      VALUES (v_actor,p_event_id,p_action IN ('ack','mark-read'),
        CASE WHEN p_action IN ('ack','mark-read') THEN now() END,
        CASE WHEN p_action IN ('ack','dismiss') THEN now() END)
      ON CONFLICT (owner_uid,event_id) DO UPDATE SET
        is_read=CASE WHEN p_action IN ('ack','mark-read') THEN true
          WHEN p_action='mark-unread' THEN false ELSE state.is_read END,
        acknowledged_at=CASE WHEN p_action IN ('ack','mark-read') AND NOT state.is_read
          THEN excluded.acknowledged_at ELSE state.acknowledged_at END,
        dismissed_at=CASE WHEN p_action IN ('ack','dismiss')
          THEN coalesce(state.dismissed_at,excluded.dismissed_at) ELSE state.dismissed_at END
      RETURNING CASE WHEN state.is_read THEN state.acknowledged_at END,
        state.is_read,state.dismissed_at INTO v_ack,v_state_read,v_state_dismissed;
    IF p_action='ack' THEN
      RETURN jsonb_build_object('eventId',p_event_id,'isRead',true,'acknowledgedAt',v_ack);
    END IF;
    RETURN jsonb_build_object('eventId',p_event_id,'isRead',v_state_read,'acknowledgedAt',v_ack,
      'isDismissed',v_state_dismissed IS NOT NULL,'dismissedAt',v_state_dismissed);
  END IF;$new$,
    $new$p_action IN ('list','state-list') OR NOT coalesce(ack.is_read,false)$new$,
    $new$'isRead',coalesce(ack.is_read,false),
        'acknowledgedAt',CASE WHEN ack.is_read THEN ack.acknowledged_at END)
      || CASE WHEN p_action='state-list' THEN jsonb_build_object(
        'isDismissed',ack.dismissed_at IS NOT NULL,'dismissedAt',ack.dismissed_at) ELSE '{}'::jsonb END$new$
  ];
  v_count integer; i integer;
BEGIN
  v_original:=pg_catalog.pg_get_functiondef(v_oid);
  IF strpos(v_original,$guard$binding.owner_uid=v_actor$guard$)=0
    OR strpos(v_original,'NOTICE_NOT_FOUND')=0
  THEN RAISE EXCEPTION 'NOTICE_STATE_SCOPE_BASELINE_MISMATCH_account'; END IF;
  v_revised:=v_original;
  FOR i IN 1..array_length(v_old,1) LOOP
    v_count:=(length(v_revised)-length(replace(v_revised,v_old[i],'')))/length(v_old[i]);
    IF v_count<>CASE WHEN i=4 THEN 2 ELSE 1 END
    THEN RAISE EXCEPTION 'NOTICE_STATE_BASELINE_MISMATCH_account_%',i; END IF;
    v_revised:=replace(v_revised,v_old[i],v_new[i]);
  END LOOP;
  SELECT jsonb_build_object('owner',proowner,'acl',proacl::text,'security',prosecdef,
    'volatility',provolatile,'config',proconfig) INTO v_before FROM pg_catalog.pg_proc WHERE oid=v_oid;
  EXECUTE v_revised;
  SELECT jsonb_build_object('owner',proowner,'acl',proacl::text,'security',prosecdef,
    'volatility',provolatile,'config',proconfig) INTO v_after FROM pg_catalog.pg_proc WHERE oid=v_oid;
  IF v_before IS DISTINCT FROM v_after OR pg_catalog.pg_get_functiondef(v_oid) IS DISTINCT FROM v_revised
  THEN RAISE EXCEPTION 'NOTICE_STATE_SCOPE_DRIFT_account'; END IF;
END
$account_state$;

-- The existing frontend state API names are thin invoker wrappers over the
-- existing owner/capability-scoped notice RPC. No additional trust path.
CREATE FUNCTION public.taxpay_demo_received_notice_state(
  p_capability_hash text,p_action text,p_event_id text DEFAULT NULL,p_offset integer DEFAULT 0,p_limit integer DEFAULT 100
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path TO '' AS $demo_rpc$
BEGIN
  IF p_action IS NULL OR p_action NOT IN ('list','dismiss','mark-read','mark-unread')
  THEN RAISE EXCEPTION 'INVALID_NOTICE_REQUEST'; END IF;
  RETURN public.taxpay_demo_received_payment_notices(p_capability_hash,
    CASE WHEN p_action='list' THEN 'state-list' ELSE p_action END,p_event_id,p_offset,p_limit);
END;
$demo_rpc$;
REVOKE ALL ON FUNCTION public.taxpay_demo_received_notice_state(text,text,text,integer,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.taxpay_demo_received_notice_state(text,text,text,integer,integer) TO service_role;
CREATE FUNCTION public.taxpay_account_received_notice_state(
  p_action text,p_event_id text DEFAULT NULL,p_offset integer DEFAULT 0,p_limit integer DEFAULT 100
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path TO '' AS $account_rpc$
BEGIN
  IF p_action IS NULL OR p_action NOT IN ('list','dismiss','mark-read','mark-unread')
  THEN RAISE EXCEPTION 'INVALID_NOTICE_REQUEST'; END IF;
  RETURN public.taxpay_account_received_payment_notices(
    CASE WHEN p_action='list' THEN 'state-list' ELSE p_action END,p_event_id,p_offset,p_limit);
END;
$account_rpc$;
REVOKE ALL ON FUNCTION public.taxpay_account_received_notice_state(text,text,integer,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.taxpay_account_received_notice_state(text,text,integer,integer) TO authenticated;
COMMIT;
