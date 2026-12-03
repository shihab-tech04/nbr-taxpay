import { createClient } from 'npm:@supabase/supabase-js@2.57.0';

const allowedOrigins = new Set([
  'https://shihab-tech04.github.io',
  'http://localhost:3000', 'http://127.0.0.1:3000',
  'http://localhost:4173', 'http://127.0.0.1:4173',
  'http://localhost:4175', 'http://127.0.0.1:4175',
]);
const encoder = new TextEncoder();
const capabilityPattern = /^[A-Za-z0-9_-]{43}$/;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type RpcName =
  | 'taxpay_guest_beneficiary_open'
  | 'taxpay_guest_beneficiary_lists'
  | 'taxpay_guest_beneficiary_rows'
  | 'taxpay_guest_beneficiary_snapshot'
  | 'taxpay_guest_beneficiary_create_list'
  | 'taxpay_guest_beneficiary_add'
  | 'taxpay_guest_beneficiary_update'
  | 'taxpay_guest_beneficiary_edit_classification'
  | 'taxpay_guest_beneficiary_move'
  | 'taxpay_guest_beneficiary_remove'
  | 'taxpay_guest_beneficiary_rename_list'
  | 'taxpay_guest_beneficiary_delete_list'
  | 'taxpay_guest_beneficiary_transfer_group'
  | 'taxpay_demo_profile_login'
  | 'taxpay_demo_profile_settings'
  | 'taxpay_demo_recover_story1_session'
  | 'taxpay_demo_payment_form_drafts'
  | 'taxpay_guest_payment_form_drafts'
  | 'taxpay_demo_received_payment_notices'
  | 'taxpay_demo_received_notice_state'
  | 'taxpay_demo_received_payment_certificate';

function response(value: unknown, status: number, origin: string): Response {
  return new Response(status === 204 ? null : JSON.stringify(value), {
    status,
    headers: {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Headers': 'apikey, content-type, x-client-info, x-taxpay-guest-capability',
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Max-Age': '600',
      'Cache-Control': 'no-store',
      'Content-Type': 'application/json; charset=utf-8',
      'Vary': 'Origin',
    },
  });
}

function publicError(error: unknown): { status: number; code: string } {
  const message = error instanceof Error ? error.message : '';
  if (/INVALID_BODY|INVALID_CONTENT_TYPE|INVALID_CAPABILITY|INVALID_PAGE|INVALID_LIST_NAME|INVALID_ROWS|INVALID_BENEFICIARY/.test(message))
    return { status: 400, code: message.split(':')[0] };
  if (/INVALID_DEMO_LOGIN/.test(message)) return { status: 401, code: 'INVALID_DEMO_LOGIN' };
  if (/LEGACY_SESSION_OWNER_UNVERIFIED/.test(message))
    return { status: 403, code: 'LEGACY_SESSION_OWNER_UNVERIFIED' };
  if (/INVALID_DEMO_PROFILE|INVALID_PREFERENCE|INVALID_LIST|INVALID_LEGACY_SESSION|LEGACY_SESSION_EMPTY|LEGACY_SESSION_RESERVED/.test(message))
    return { status: 400, code: message.split(':')[0] };
  if (/LEGACY_SESSION_ALREADY_LINKED/.test(message)) return { status: 409, code: 'LEGACY_SESSION_ALREADY_LINKED' };
  if (/GUEST_SESSION_UNAVAILABLE/.test(message)) return { status: 410, code: 'GUEST_SESSION_UNAVAILABLE' };
  if (/BENEFICIARY_GROUP_LIMIT/.test(message)) return { status: 409, code: 'BENEFICIARY_GROUP_LIMIT' };
  if (/BENEFICIARY_GROUP_NOT_EMPTY/.test(message)) return { status: 409, code: 'BENEFICIARY_GROUP_NOT_EMPTY' };
  if (/BENEFICIARY_ALREADY_IN_LIST/.test(message)) return { status: 409, code: 'BENEFICIARY_ALREADY_IN_LIST' };
  if (/INVALID_DRAFT_PAYLOAD|INVALID_DRAFT_ACTION/.test(message))
    return { status: 400, code: message.split(':')[0] };
  if (/DRAFT_CONFLICT/.test(message)) return { status: 409, code: 'DRAFT_CONFLICT' };
  if (/DRAFT_NOT_FOUND/.test(message)) return { status: 404, code: 'DRAFT_NOT_FOUND' };
  if (/INVALID_NOTICE_REQUEST/.test(message)) return { status: 400, code: 'INVALID_NOTICE_REQUEST' };
  if (/NOTICE_NOT_FOUND/.test(message)) return { status: 404, code: 'NOTICE_NOT_FOUND' };
  if (/23505|duplicate key value|already exists/.test(message)) return { status: 409, code: 'LIST_NAME_TAKEN' };
  if (/NOT_FOUND/.test(message)) return { status: 404, code: 'NOT_FOUND' };
  return { status: 503, code: 'SERVICE_UNAVAILABLE' };
}

async function parseBody(request: Request): Promise<Record<string, unknown>> {
  const declaredSize = Number(request.headers.get('content-length') ?? '0');
  if (declaredSize > 512_000) throw new Error('INVALID_BODY');
  const raw = await request.text();
  if (raw.length > 512_000) throw new Error('INVALID_BODY');
  let body: unknown;
  try { body = JSON.parse(raw); } catch { throw new Error('INVALID_BODY'); }
  if (!body || Array.isArray(body) || typeof body !== 'object') throw new Error('INVALID_BODY');
  return body as Record<string, unknown>;
}

function validateName(value: unknown, limit: number, code: string): string {
  if (typeof value !== 'string') throw new Error(code);
  const name = value.trim();
  if (!name || name.length > limit) throw new Error(code);
  return name;
}

async function capabilityHash(value: string): Promise<string> {
  if (!capabilityPattern.test(value)) throw new Error('INVALID_CAPABILITY');
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(value));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function adminClient() {
  const url = Deno.env.get('SUPABASE_URL');
  const raw = Deno.env.get('SUPABASE_SECRET_KEYS');
  const serviceKey = (raw && (JSON.parse(raw) as Record<string, string>).default) ||
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceKey) throw new Error('SERVICE_UNAVAILABLE');
  return createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
}

async function rpc(client: ReturnType<typeof adminClient>, name: RpcName, args: Record<string, unknown> = {}) {
  const { data, error } = await client.rpc(name, args);
  if (error) throw new Error(error.message);
  return data;
}

Deno.serve(async (request: Request) => {
  const origin = request.headers.get('origin') ?? '';
  if (!allowedOrigins.has(origin)) return new Response(null, { status: 403, headers: { 'Cache-Control': 'no-store' } });
  if (request.method === 'OPTIONS') return response({}, 204, origin);
  if (request.method !== 'POST') return response({ success: false, code: 'METHOD_NOT_ALLOWED' }, 405, origin);
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json'))
    return response({ success: false, code: 'INVALID_CONTENT_TYPE' }, 415, origin);

  try {
    const body = await parseBody(request);
    const client = adminClient();
    const action = body.action;
    // user1-user55 are intentionally fictional/public demo accounts only.
    // The login returns a stable opaque demo capability, not Supabase Auth,
    // taxpayer ownership, SQL admin access or a payment entitlement.
    if (action === 'demo-login') {
      if (typeof body.userId !== 'string' || typeof body.password !== 'string' ||
          !/^user(?:[1-9]|[1-4][0-9]|5[0-5])$/.test(body.userId) || body.password.length > 80)
        throw new Error('INVALID_DEMO_LOGIN');
      const data = await rpc(client, 'taxpay_demo_profile_login', {
        p_demo_id: body.userId, p_password: body.password,
      });
      return response({ success: true, data }, 200, origin);
    }
    const token = request.headers.get('x-taxpay-guest-capability') ?? '';
    const p_capability_hash = await capabilityHash(token);
    let data: unknown;

    if (action === 'open') {
      data = await rpc(client, 'taxpay_guest_beneficiary_open', { p_capability_hash });
    } else if (action === 'lists') {
      data = await rpc(client, 'taxpay_guest_beneficiary_lists', { p_capability_hash });
    } else if (action === 'demo-registration') {
      const id=body.profileId;
      // The same 55 fictional, capability-backed IDs are allowed for this
      // read-only registration view; no eTIN or Auth ownership is inferred.
      if(typeof id!=='string'||!/^user(?:[1-9]|[1-4][0-9]|5[0-5])$/.test(id))
        throw new Error('INVALID_DEMO_PROFILE');
      // Reuse the existing verified demo account login RPC instead of adding
      // a new privileged database function. It returns that exact account's
      // stable capability; compare without exposing it in this response.
      const verified=await rpc(client,'taxpay_demo_profile_login',{
        p_demo_id:id,p_password:id,
      }) as {capability?:string}|null;
      if(!verified||verified.capability!==token)throw new Error('INVALID_DEMO_PROFILE');
      const {data:stored,error:readError}=await client
        .from('taxpay_taxpayer_registration_profiles')
        .select('account_id,tin,profile,revision,updated_at')
        .eq('account_id',id).maybeSingle();
      if(readError)throw new Error('SERVICE_UNAVAILABLE');
      data=stored?{accountId:stored.account_id,tin:stored.tin,
        profile:stored.profile,revision:stored.revision,updatedAt:stored.updated_at}:null;
    } else if (action === 'demo-settings') {
      const key = body.key ?? null;
      const value = body.value ?? null;
      if ((key !== null && key !== 'language' && key !== 'selected-list') ||
          (value !== null && typeof value !== 'string'))
        throw new Error('INVALID_PREFERENCE');
      data = await rpc(client, 'taxpay_demo_profile_settings', {
        p_capability_hash, p_key: key, p_value: value,
      });
    } else if (action === 'received-payment-certificate') {
      const paymentId=body.paymentId;
      const eventId=body.eventId??null;
      if(typeof paymentId!=='string'||!uuidPattern.test(paymentId)||
         (eventId!==null&&(typeof eventId!=='string'||eventId.length>200||!eventId.startsWith(paymentId+':'))))
        throw new Error('INVALID_NOTICE_REQUEST');
      data=await rpc(client,'taxpay_demo_received_payment_certificate',{
        p_capability_hash,p_payment_id:paymentId,p_event_id:eventId,
      });
    } else if (typeof action === 'string' && action.startsWith('received-notice-state-')) {
      const noticeAction = action.slice('received-notice-state-'.length);
      const eventId = body.eventId ?? null;
      const offset = body.offset ?? 0;
      const limit = body.limit ?? 100;
      if (!['list','dismiss','mark-read','mark-unread'].includes(noticeAction) ||
          (eventId !== null && (typeof eventId !== 'string' || !eventId || eventId.length > 200)) ||
          typeof offset !== 'number' || !Number.isSafeInteger(offset) || offset < 0 || offset > 100000 ||
          typeof limit !== 'number' || !Number.isSafeInteger(limit) || limit < 1 || limit > 100 ||
          (noticeAction !== 'list' && !eventId))
        throw new Error('INVALID_NOTICE_REQUEST');
      data = await rpc(client, 'taxpay_demo_received_notice_state', {
        p_capability_hash, p_action:noticeAction, p_event_id:eventId, p_offset:offset, p_limit:limit,
      });
    } else if (typeof action === 'string' && action.startsWith('received-notices-')) {
      const noticeAction = action.slice('received-notices-'.length);
      if (!['list', 'unread', 'ack'].includes(noticeAction))
        throw new Error('INVALID_NOTICE_REQUEST');
      const eventId = body.eventId ?? null;
      const offset = body.offset ?? 0;
      const limit = body.limit ?? 100;
      if ((eventId !== null && (typeof eventId !== 'string' || eventId.length > 200)) ||
          !Number.isSafeInteger(offset) || offset < 0 || offset > 100000 ||
          !Number.isSafeInteger(limit) || limit < 1 || limit > 100 ||
          (noticeAction === 'ack' && !eventId))
        throw new Error('INVALID_NOTICE_REQUEST');
      data = await rpc(client, 'taxpay_demo_received_payment_notices', {
        p_capability_hash, p_action: noticeAction, p_event_id: eventId,
        p_offset: offset, p_limit: limit,
      });
    } else if (typeof action === 'string' &&
      (action.startsWith('payment-draft-') || action.startsWith('guest-payment-draft-'))) {
      // Keep the existing demo-profile draft action unchanged. Unsigned guests
      // use their same opaque capability but a different session-scoped SQL RPC.
      const isUnsignedGuestDraft = action.startsWith('guest-payment-draft-');
      const draftAction = action.slice((isUnsignedGuestDraft ? 'guest-payment-draft-' : 'payment-draft-').length);
      if (!['list', 'get', 'create', 'update', 'delete'].includes(draftAction))
        throw new Error('INVALID_DRAFT_ACTION');
      const id = body.id ?? null;
      const revision = body.revision ?? null;
      const service = body.service ?? null;
      const payload = body.payload ?? null;
      const services = [
        'TAX_WITH_RETURN','ADVANCE_TAX','ASSESSED_DEMAND','PENALTY',
        'SOURCE_TAX_DEPOSIT','APPELLATE_TRIBUNAL','OTHER_TAX_PAYMENT','TRAVEL_TAX',
      ];
      if (id !== null && (typeof id !== 'string' || !uuidPattern.test(id)))
        throw new Error('INVALID_DRAFT_PAYLOAD');
      if (revision !== null && (!Number.isSafeInteger(revision) || Number(revision) < 1))
        throw new Error('INVALID_DRAFT_PAYLOAD');
      if (service !== null && (typeof service !== 'string' || !services.includes(service)))
        throw new Error('INVALID_DRAFT_PAYLOAD');
      if (payload !== null && (typeof payload !== 'object' || Array.isArray(payload) ||
          JSON.stringify(payload).length > 64_000))
        throw new Error('INVALID_DRAFT_PAYLOAD');
      if (draftAction === 'create' && (id !== null || revision !== null)) throw new Error('INVALID_DRAFT_PAYLOAD');
      if (draftAction === 'update' && (!id || revision === null)) throw new Error('INVALID_DRAFT_PAYLOAD');
      if (draftAction === 'delete' && (!id || revision === null)) throw new Error('INVALID_DRAFT_PAYLOAD');
      data = await rpc(client,
        isUnsignedGuestDraft ? 'taxpay_guest_payment_form_drafts' : 'taxpay_demo_payment_form_drafts', {
        p_capability_hash, p_action: draftAction, p_draft_id: id,
        p_service: service, p_payload: payload, p_revision: revision,
      });
    } else if (action === 'demo-recover-payments') {
      if (typeof body.legacySessionId !== 'string' || !uuidPattern.test(body.legacySessionId))
        throw new Error('INVALID_LEGACY_SESSION');
      data = await rpc(client, 'taxpay_demo_recover_story1_session', {
        p_capability_hash, p_legacy_session_id: body.legacySessionId,
      });
    } else if (action === 'snapshot') {
      // One SQL call verifies the capability, touches the session once and
      // returns the bounded first page plus all named lists atomically.
      data = await rpc(client, 'taxpay_guest_beneficiary_snapshot', { p_capability_hash });
    } else if (action === 'people') {
      const offset = body.offset ?? 0;
      const limit = body.limit ?? 500;
      if (!Number.isSafeInteger(Number(offset)) || Number(offset) < 0 ||
          !Number.isSafeInteger(Number(limit)) || Number(limit) < 1 || Number(limit) > 500)
        throw new Error('INVALID_PAGE');
      data = await rpc(client, 'taxpay_guest_beneficiary_rows', {
        p_capability_hash, p_offset: offset, p_limit: limit,
      });
    } else if (action === 'create-list') {
      data = await rpc(client, 'taxpay_guest_beneficiary_create_list', {
        p_capability_hash, p_name: validateName(body.name, 80, 'INVALID_LIST_NAME'),
      });
    } else if (action === 'rename-list') {
      if (!uuidPattern.test(String(body.id ?? ''))) throw new Error('NOT_FOUND');
      data = await rpc(client, 'taxpay_guest_beneficiary_rename_list', {
        p_capability_hash, p_list_id: body.id,
        p_name: validateName(body.name, 80, 'INVALID_LIST_NAME'),
      });
    } else if (action === 'transfer-group') {
      if (!uuidPattern.test(String(body.id ?? '')) || !uuidPattern.test(String(body.targetListId ?? ''))) throw new Error('NOT_FOUND');
      data = await rpc(client, 'taxpay_guest_beneficiary_transfer_group', {
        p_capability_hash, p_source_id: body.id, p_target_id: body.targetListId,
      });
    } else if (action === 'delete-list') {
      if (!uuidPattern.test(String(body.id ?? ''))) throw new Error('NOT_FOUND');
      data = await rpc(client, 'taxpay_guest_beneficiary_delete_list', {
        p_capability_hash, p_list_id: body.id,
      });
    } else if (action === 'add' || action === 'restore-legacy-add') {
      const legacyRecovery = action === 'restore-legacy-add';
      if (!uuidPattern.test(String(body.listId ?? '')) || !Array.isArray(body.rows) || body.rows.length > 1000)
        throw new Error('INVALID_ROWS');
      const rows = body.rows.map((row) => {
        if (!row || Array.isArray(row) || typeof row !== 'object') throw new Error('INVALID_BENEFICIARY');
        const value = row as Record<string, unknown>;
        const tin = value.tin;
        const display_name = validateName(value.display_name, 160, 'INVALID_BENEFICIARY');
        if (typeof tin !== 'string' || !/^\d{12}$/.test(tin)) throw new Error('INVALID_BENEFICIARY');
        const tag = value.tag ?? null;
        const relationship = value.relationship ?? null;
        if (!legacyRecovery && tag === null) throw new Error('INVALID_BENEFICIARY');
        const other_label = tag === 'others'
          ? validateName(value.other_label, 80, 'INVALID_BENEFICIARY')
          : null;
        if (tag !== 'others' && value.other_label != null) throw new Error('INVALID_BENEFICIARY');
        if (!((legacyRecovery && tag === null && relationship === null) ||
          ((tag === 'clients' || tag === 'others') && relationship === null) ||
          (tag === 'friends_family' && typeof relationship === 'string' &&
            ['father','mother','siblings','son','daughter','spouse','friends'].includes(relationship))))
          throw new Error('INVALID_BENEFICIARY');
        return { tin, display_name, tag, relationship, other_label };
      });
      data = await rpc(client, 'taxpay_guest_beneficiary_add', {
        p_capability_hash, p_list_id: body.listId, p_rows: rows,
      });
    } else if (action === 'update') {
      if (!uuidPattern.test(String(body.id ?? ''))) throw new Error('NOT_FOUND');
      data = await rpc(client, 'taxpay_guest_beneficiary_update', {
        p_capability_hash, p_beneficiary_id: body.id,
        p_name: validateName(body.name, 160, 'INVALID_BENEFICIARY_NAME'),
      });
    } else if (action === 'edit-classification') {
      if (!uuidPattern.test(String(body.id ?? '')) ||
          !uuidPattern.test(String(body.sourceListId ?? '')) ||
          !uuidPattern.test(String(body.listId ?? ''))) throw new Error('NOT_FOUND');
      const tag = body.tag;
      const relationship = body.relationship ?? null;
      const other_label = tag === 'others'
        ? validateName(body.other_label, 80, 'INVALID_BENEFICIARY') : null;
      if (tag !== 'others' && body.other_label != null) throw new Error('INVALID_BENEFICIARY');
      if (!(tag === 'clients' && relationship === null ||
            tag === 'others' && relationship === null ||
            tag === 'friends_family' && typeof relationship === 'string' &&
              ['father','mother','siblings','son','daughter','spouse','friends'].includes(relationship)))
        throw new Error('INVALID_BENEFICIARY');
      data = await rpc(client, 'taxpay_guest_beneficiary_edit_classification', {
        p_capability_hash, p_beneficiary_id: body.id, p_source_list_id: body.sourceListId,
        p_target_list_id: body.listId, p_tag: tag, p_relationship: relationship,
        p_other_label: other_label,
      });
    } else if (action === 'move') {
      if (!uuidPattern.test(String(body.id ?? '')) ||
          !uuidPattern.test(String(body.sourceListId ?? '')) ||
          !uuidPattern.test(String(body.listId ?? ''))) throw new Error('NOT_FOUND');
      if (body.sourceListId === body.listId) throw new Error('INVALID_BENEFICIARY');
      data = await rpc(client, 'taxpay_guest_beneficiary_move', {
        p_capability_hash, p_beneficiary_id: body.id,
        p_source_list_id: body.sourceListId, p_target_list_id: body.listId,
      });
    } else if (action === 'remove') {
      if (!uuidPattern.test(String(body.id ?? ''))) throw new Error('NOT_FOUND');
      data = await rpc(client, 'taxpay_guest_beneficiary_remove', {
        p_capability_hash, p_beneficiary_id: body.id,
      });
    } else {
      return response({ success: false, code: 'NOT_FOUND' }, 404, origin);
    }
    return response({ success: true, data }, 200, origin);
  } catch (error) {
    const failure = publicError(error);
    return response({ success: false, code: failure.code }, failure.status, origin);
  }
});
