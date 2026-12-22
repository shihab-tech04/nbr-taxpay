import { CMS_PUBLIC_ENDPOINT, ORIGINAL_CMS_URL } from './publicCmsClient';
import { brandingReadsAllowed, noteBrandingResponse } from './brandingCmsHealth';

export type CmsResource = 'banner' | 'logo';
type Notice = { resource: CmsResource; revision: number };
const noticeName = 'sohojkor-original-cms-publication-v1';
const pauseKey = noticeName + '-pause-until';
const targets = new Map<CmsResource, Set<(revision: number) => void>>();
const revisions: Record<CmsResource, number> = { banner: -1, logo: -1 };
const delivered: Record<CmsResource, number> = { banner: -1, logo: -1 };
let stop: (() => void) | undefined;

function parseNotice(value: unknown): Notice | undefined {
  if (!value || typeof value !== 'object') return;
  const { resource, revision } = value as Partial<Notice>;
  if ((resource === 'banner' || resource === 'logo') &&
      typeof revision === 'number' && Number.isSafeInteger(revision) && revision >= 0) {
    return { resource, revision };
  }
}

function observe(notice: Notice, fromPublication: boolean) {
  const previous = revisions[notice.resource];
  if (notice.revision <= previous) return;
  revisions[notice.resource] = notice.revision;
  if (fromPublication || previous >= 0) {
    delivered[notice.resource] = notice.revision;
    targets.get(notice.resource)?.forEach(invalidate => invalidate(notice.revision));
  }
}

function start() {
  const { url, publishableKey } = CMS_PUBLIC_ENDPOINT;
  if (stop || import.meta.env.VITE_CMS_PUBLICATION_NOTICES !== 'true' ||
      url !== ORIGINAL_CMS_URL || !publishableKey ||
      !navigator.locks || typeof BroadcastChannel !== 'function') return;

  // Web Locks elects one tab per browser profile and origin. BroadcastChannel
  // fans out verified server notices to other tabs without extra sockets.
  const tabs = new BroadcastChannel(noticeName);
  const lifetime = new AbortController();
  let releaseLeader = () => {};
  stop = () => {
    lifetime.abort();
    releaseLeader();
    tabs.close();
    stop = undefined;
  };
  tabs.onmessage = event => {
    const message = event.data;
    const notice = parseNotice(message?.notice);
    if (notice) observe(notice, message?.fromPublication === true);
  };

  void navigator.locks.request(noticeName, { signal: lifetime.signal }, async () => {
    if (lifetime.signal.aborted || !brandingReadsAllowed()) return;
    try {
      if (Date.now() < Number(localStorage.getItem(pauseKey))) return;
    } catch { /* A blocked storage API must not interfere with the lock. */ }
    // This public subscriber has no account session or auth refresh of its own.
    const { createClient } = await import('@supabase/supabase-js');
    if (lifetime.signal.aborted || !brandingReadsAllowed()) return;
    const client = createClient(url, publishableKey, {
      auth: { storageKey: noticeName, persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      realtime: { reconnectAfterMs: attempt => Math.min(30_000 * 2 ** (attempt - 1), 240_000) + Math.random() * 10_000 },
    });
    let connectedAt = 0;
    let failures = 0;
    const disconnected = new Promise<void>(resolve => { releaseLeader = resolve; });
    const pauseConnection = () => {
      try { localStorage.setItem(pauseKey, String(Date.now() + 15 * 60_000)); }
      catch { /* The current tab still stops after exhausting its attempts. */ }
      releaseLeader();
    };
    const publish = (notice: Notice, fromPublication: boolean) => {
      if (lifetime.signal.aborted || notice.revision <= revisions[notice.resource]) return;
      observe(notice, fromPublication);
      tabs.postMessage({ notice, fromPublication });
    };
    const channel = client.channel(noticeName).on('postgres_changes', {
      event: 'UPDATE', schema: 'public', table: 'taxpay_cms_publication_notices',
    }, payload => {
      const notice = parseNotice(payload.new);
      if (notice) publish(notice, true);
    }).subscribe(status => {
      if (lifetime.signal.aborted) return;
      if (status === 'SUBSCRIBED') {
        connectedAt = Date.now();
        if (!brandingReadsAllowed()) return;
        // Recover missed commits after a transport outage. Only an advanced
        // committed revision can cause a content read. No timer polls this table.
        void (async () => {
          const { data, error, status: httpStatus } = await client.from('taxpay_cms_publication_notices')
            .select('resource,revision').abortSignal(lifetime.signal);
          if (lifetime.signal.aborted) return;
          if (error) {
            noteBrandingResponse(httpStatus, true);
            if (httpStatus === 402) pauseConnection();
            return;
          }
          for (const row of data ?? []) {
            const notice = parseNotice(row);
            if (notice) publish(notice, false);
          }
        })().catch(() => { /* The established subscription can still receive notices. */ });
      } else {
        const now = Date.now();
        if (connectedAt && now - connectedAt >= 600_000) failures = 0;
        connectedAt = 0;
        if (++failures >= 3) pauseConnection();
      }
    });
    await disconnected;
    await client.removeChannel(channel);
    await client.realtime.disconnect();
  }).catch(() => { /* A tab closing or lacking lock access needs no retry. */ });
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', () => stop?.());
  window.addEventListener('pageshow', event => {
    if (event.persisted && targets.size) start();
  });
}

export function subscribeToCmsPublications(resource: CmsResource, invalidate: (revision: number) => void) {
  const listeners = targets.get(resource) ?? new Set<(revision: number) => void>();
  targets.set(resource, listeners);
  listeners.add(invalidate);
  start();
  return () => {
    listeners.delete(invalidate);
    if (!listeners.size) targets.delete(resource);
  };
}

export function latestCmsPublication(resource: CmsResource) {
  return delivered[resource];
}
