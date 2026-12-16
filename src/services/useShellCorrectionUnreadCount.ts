import { useEffect, useState } from 'react';

/**
 * Lightweight shell hook for unread correction badge counts.
 * Defers importing previewCorrections (and its disconnected demo repository)
 * until a preview profile is actually active, keeping public startup JS lean
 * while keeping all top-level navigation shells 100% synchronous.
 */
export function useShellCorrectionUnreadCount(profileId: string | null): { unreadCount: number | null } {
  const [state, setState] = useState<{ profileId: string | null; unreadCount: number | null }>({
    profileId: null,
    unreadCount: null,
  });

  useEffect(() => {
    if (!profileId) return;
    let active = true;
    let sequence = 0;

    const load = async () => {
      const attempt = ++sequence;
      try {
        const mod = await import('./previewCorrections');
        const unreadCount = await mod.readCorrectionNoticeUnreadCount(profileId);
        if (active && attempt === sequence) {
          setState({ profileId, unreadCount });
        }
      } catch {
        if (active && attempt === sequence) {
          setState({ profileId, unreadCount: null });
        }
      }
    };

    void load();
    const refreshVisible = () => {
      if (document.visibilityState === 'visible') void load();
    };
    const timer = window.setInterval(refreshVisible, 15000);
    document.addEventListener('visibilitychange', refreshVisible);
    window.addEventListener('focus', load);
    window.addEventListener('taxpay:correction-notices-changed', load);
    window.addEventListener('taxpay:preview-corrections-changed', load);

    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshVisible);
      window.removeEventListener('focus', load);
      window.removeEventListener('taxpay:correction-notices-changed', load);
      window.removeEventListener('taxpay:preview-corrections-changed', load);
    };
  }, [profileId]);

  return { unreadCount: profileId && state.profileId === profileId ? state.unreadCount : null };
}
