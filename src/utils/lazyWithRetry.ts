import React from 'react';

const TRANSIENT_DYNAMIC_IMPORT_PATTERNS = [
  /Failed to fetch dynamically imported module/i,
  /Importing a module script failed/i,
  /error loading dynamically imported module/i,
  /Loading chunk [\w-]+ failed/i,
  /ChunkLoadError/i,
  /Outdated Optimize Dep/i,
  /Unable to preload CSS/i,
];

export function isTransientDynamicImportError(error: unknown): boolean {
  if (!error) return false;
  const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
  return TRANSIENT_DYNAMIC_IMPORT_PATTERNS.some(pattern => pattern.test(message));
}

export async function retryDynamicImport<T>(
  loader: () => Promise<T>,
  options: {
    retries?: number;
    delaysMs?: readonly number[];
    sleep?: (ms: number) => Promise<void>;
  } = {},
): Promise<T> {
  const retries = options.retries ?? 2;
  const delaysMs = options.delaysMs ?? [200, 500];
  const sleep = options.sleep ?? (ms => new Promise<void>(resolve => {
    window.setTimeout(resolve, ms);
  }));

  let attempt = 0;
  for (;;) {
    try {
      return await loader();
    } catch (error) {
      if (attempt >= retries || !isTransientDynamicImportError(error)) {
        throw error;
      }
      const delay = delaysMs[Math.min(attempt, delaysMs.length - 1)] ?? 250;
      attempt += 1;
      await sleep(delay);
    }
  }
}

export function lazyWithRetry<T extends React.ComponentType<any>>(
  loader: () => Promise<{ default: T }>,
): React.LazyExoticComponent<T> {
  return React.lazy(() => retryDynamicImport(loader));
}

export function isPreviewOfflineMode(env: {
  supabaseDisabled?: string;
  supabaseUrl?: string;
  supabasePublishableKey?: string;
}): boolean {
  if (env.supabaseDisabled?.trim().toLowerCase() === 'true') return true;
  const hasUrl = Boolean(env.supabaseUrl?.trim());
  const hasKey = Boolean(env.supabasePublishableKey?.trim());
  return !hasUrl && !hasKey;
}
