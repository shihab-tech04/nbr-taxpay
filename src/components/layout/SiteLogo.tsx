import { useSyncExternalStore, useState, type ImgHTMLAttributes } from 'react';
import defaultWordmark from '../../assets/korbritto-brand-locked.svg';
import { supabase } from '../../services/supabaseClient';
import { brandingReadsAllowed, noteBrandingResponse } from '../../services/brandingCmsHealth';

// One shared logo source for the public header/footer and taxpayer navigation.
// A static bundled image keeps every shell usable while the CMS is offline.
const lastPublishedLogo = `${import.meta.env.BASE_URL}branding/published/sohojkor-logo-v18.jpg`;
let logoUrl = lastPublishedLogo;
let latestVersion = -1;
let refreshSerial = 0;
let initialReadAttempted = false;
let activeRefresh: Promise<void> | null = null;
const subscribers = new Set<() => void>();

function snapshot() { return logoUrl; }

// One document-scoped initial read, shared by every logo slot. A fresh visit
// loads the current publication; ordinary remounts never initiate another read.
async function refreshLogo(): Promise<void> {
  if (activeRefresh) return activeRefresh;
  if (initialReadAttempted || !supabase) return;
  initialReadAttempted = true;
  if (!brandingReadsAllowed()) return;
  const serial = ++refreshSerial;
  const request = (async () => {
    try {
      const { data, error, status } = await supabase.from('taxpay_site_logo')
        .select('image_path,version').eq('id', 'primary').maybeSingle();
      noteBrandingResponse(status, Boolean(error));
      if (error || !data || serial < refreshSerial) return;
      const version = Number(data.version);
      if (!Number.isFinite(version) || version < latestVersion) return;
      latestVersion = version;
      // A version bump must replace an image even when an Office upload reuses
      // the same object path. Existing versioned asset paths still work.
      const url = data.image_path
        ? data.image_path === 'logos/04d6e79e-ab94-4303-97b7-0faa0d945362.jpg'
          ? lastPublishedLogo
          : supabase.storage.from('taxpay-branding').getPublicUrl(data.image_path).data.publicUrl
        : defaultWordmark;
      const next = data.image_path
        ? url + (url.includes('?') ? '&' : '?') + 'v=' + encodeURIComponent(String(version))
        : defaultWordmark;
      if (next !== logoUrl) {
        logoUrl = next;
        subscribers.forEach(subscriber => subscriber());
      }
    } catch {
      noteBrandingResponse(undefined, true);
      // Keep the last approved image on a transient CMS/network failure.
    }
  })();
  activeRefresh = request;
  try {
    await request;
  } finally {
    activeRefresh = null;
  }
}

function subscribe(subscriber: () => void) {
  subscribers.add(subscriber);
  void refreshLogo();
  return () => {
    subscribers.delete(subscriber);
  };
}

/** Preserves each existing logo slot's responsive dimensions and class names. */
export function SiteLogo(props: ImgHTMLAttributes<HTMLImageElement>) {
  const selectedUrl = useSyncExternalStore(subscribe, snapshot, snapshot);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const src = failedUrl === selectedUrl
    ? (selectedUrl === lastPublishedLogo ? defaultWordmark : lastPublishedLogo)
    : selectedUrl;
  return <img {...props} src={src} onError={event => {
    if (src !== defaultWordmark) setFailedUrl(selectedUrl);
    props.onError?.(event);
  }} />;
}
