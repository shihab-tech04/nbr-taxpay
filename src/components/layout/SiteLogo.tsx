import { useSyncExternalStore, useState, type ImgHTMLAttributes } from 'react';
import defaultWordmark from '../../assets/korbritto-brand-locked.svg';
import { loadPublicCmsClient } from '../../services/publicCmsClient';
import { brandingReadsAllowed, noteBrandingResponse } from '../../services/brandingCmsHealth';
import { createCmsSnapshot } from '../../services/cmsSnapshot';
import { latestCmsPublication, subscribeToCmsPublications } from '../../services/cmsPublicationNotices';

// One shared logo source for the public header/footer and taxpayer navigation.
// A static bundled image keeps every shell usable while the CMS is offline.
const lastPublishedLogo = `${import.meta.env.BASE_URL}branding/published/sohojkor-logo-v18.jpg`;
let logoUrl = lastPublishedLogo;
let latestVersion = -1;
const subscribers = new Set<() => void>();
let stopLogoUpdates: (() => void) | undefined;

function snapshot() { return logoUrl; }

async function fetchPublishedLogo() {
  const supabase = await loadPublicCmsClient();
  if (!supabase) return { url: logoUrl, version: latestVersion };
  const { data, error, status } = await supabase.from('taxpay_site_logo')
    .select('image_path,version').eq('id', 'primary').maybeSingle();
  noteBrandingResponse(status, Boolean(error));
  if (error) throw error;
  const version = Number(data?.version);
  if (!data || !Number.isSafeInteger(version) || version < latestVersion) return { url: logoUrl, version: latestVersion };
  if (!data.image_path) return { url: defaultWordmark, version };
  const url = data.image_path === 'logos/04d6e79e-ab94-4303-97b7-0faa0d945362.jpg'
    ? lastPublishedLogo
    : supabase.storage.from('taxpay-branding').getPublicUrl(data.image_path).data.publicUrl;
  return { url: url + (url.includes('?') ? '&' : '?') + 'v=' + encodeURIComponent(String(version)), version };
}

const publishedLogo = createCmsSnapshot(fetchPublishedLogo, brandingReadsAllowed);

function showLogo({ url, version }: Awaited<ReturnType<typeof fetchPublishedLogo>>) {
  latestVersion = version;
  if (url === logoUrl) return;
  logoUrl = url;
  subscribers.forEach(listener => listener());
}

function subscribe(subscriber: () => void) {
  subscribers.add(subscriber);
  if (!stopLogoUpdates) {
    const stopSnapshot = publishedLogo.subscribe(showLogo);
    const stopNotices = subscribeToCmsPublications('logo', publishedLogo.invalidate);
    publishedLogo.invalidate(latestCmsPublication('logo'));
    void publishedLogo.read().then(showLogo).catch(() => { /* Keep the last approved logo. */ });
    stopLogoUpdates = () => { stopNotices(); stopSnapshot(); };
  }
  return () => {
    subscribers.delete(subscriber);
    if (!subscribers.size) {
      stopLogoUpdates?.();
      stopLogoUpdates = undefined;
    }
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
