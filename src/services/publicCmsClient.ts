import type { SupabaseClient } from '@supabase/supabase-js';
import { TAXPAY_PUBLIC_ENDPOINT } from '../config/publicBackend';

export const ORIGINAL_CMS_URL = 'https://eyqhoavnitkrajvyqvxn.supabase.co';
const configuredUrl = import.meta.env.VITE_TAXPAY_CMS_SUPABASE_URL?.trim();
const configuredKey = import.meta.env.VITE_TAXPAY_CMS_SUPABASE_PUBLISHABLE_KEY?.trim();
const business = TAXPAY_PUBLIC_ENDPOINT;
// Production CMS never falls through to the business database.
// Isolated dev fixtures may reuse their explicitly configured non-hosted test endpoint.
const isolatedFixture = import.meta.env.DEV && /^(https?:\/\/)([^/]+\.invalid|localhost(?::\d+)?|127\.0\.0\.1(?::\d+)?)$/.test(business.url);
const enabled = !!business.url && !!business.publishableKey;
export const CMS_PUBLIC_ENDPOINT = Object.freeze(
  enabled && configuredUrl === ORIGINAL_CMS_URL && /^sb_publishable_[A-Za-z0-9_-]+$/.test(configuredKey || '')
    ? { url: configuredUrl, publishableKey: configuredKey! }
    : enabled && !configuredUrl && !configuredKey && isolatedFixture
      ? { url: business.url, publishableKey: business.publishableKey }
      : { url: '', publishableKey: '' },
);
export const cmsClientConfigured = Boolean(CMS_PUBLIC_ENDPOINT.url && CMS_PUBLIC_ENDPOINT.publishableKey);

let cachedClientPromise: Promise<SupabaseClient | null> | null = null;
// This client does not persist, refresh, or accept a Taxpayer account session.
export function loadPublicCmsClient(): Promise<SupabaseClient | null> {
  if (!cmsClientConfigured) return Promise.resolve(null);
  if (!cachedClientPromise) {
    cachedClientPromise = import('@supabase/supabase-js').then(({ createClient }) =>
      createClient(CMS_PUBLIC_ENDPOINT.url, CMS_PUBLIC_ENDPOINT.publishableKey, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false,
          storageKey: 'sohojkor-original-public-cms' },
      }),
    );
  }
  return cachedClientPromise;
}
