import { useEffect, useState } from 'react';
import { activePreviewSession } from '../../../services/previewAccountSession';
import { loadBeneficiaries, type Beneficiary } from '../../../services/beneficiaries';
import { getDetailedStorySessionPayments, type OwnedStoryPayment } from '../../../services/story1AccountPaymentHistory';

export function useUser1SqlAndTagData(options: {
  route: string;
  previewAccountId?: string;
  authorizedPreviewScenario: boolean;
  onResetPage: () => void;
}) {
  const { route, previewAccountId, authorizedPreviewScenario, onResetPage } = options;

  const [savedTagPeople, setSavedTagPeople] = useState<Beneficiary[]>([]);
  const [tagLoadState, setTagLoadState] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    let active = true;
    if (activePreviewSession()?.profileId !== 'user1') {
      setSavedTagPeople([]);
      setTagLoadState('ready');
      return () => {
        active = false;
      };
    }
    if (route !== 'taxpayer_home' && route !== 'dashboard' && route !== 'history') {
      setSavedTagPeople([]);
      setTagLoadState('ready');
      return () => {
        active = false;
      };
    }
    const loadTags = () => {
      setTagLoadState('loading');
      void loadBeneficiaries(null)
        .then((result) => {
          if (active) {
            setSavedTagPeople(result.people);
            setTagLoadState('ready');
          }
        })
        .catch(() => {
          if (active) {
            setSavedTagPeople([]);
            setTagLoadState('error');
          }
        });
    };
    loadTags();
    const onBeneficiariesChanged = () => {
      if (active) loadTags();
    };
    window.addEventListener('taxpay:beneficiaries-changed', onBeneficiariesChanged);
    return () => {
      active = false;
      window.removeEventListener('taxpay:beneficiaries-changed', onBeneficiariesChanged);
    };
  }, [route]);

  const [sqlPayments, setSqlPayments] = useState<OwnedStoryPayment[]>([]);
  const [sqlLoadError, setSqlLoadError] = useState(false);
  const [sqlLoading, setSqlLoading] = useState(authorizedPreviewScenario);
  const retryRecordedPayments = () => window.dispatchEvent(new Event('taxpay:story-payments-recovered'));

  useEffect(() => {
    if (
      !['history', 'taxpayer_home', 'dashboard', 'corrections', 'certificates', 'journey', 'ledger'].includes(route) ||
      previewAccountId !== 'user1' ||
      activePreviewSession()?.profileId !== 'user1'
    ) {
      setSqlPayments([]);
      setSqlLoadError(false);
      setSqlLoading(false);
      return;
    }
    let active = true;
    let revision = 0;
    const session = activePreviewSession();
    setSqlLoading(true);
    const load = () => {
      const current = ++revision;
      const isCurrent = () =>
        active &&
        current === revision &&
        activePreviewSession()?.paymentSessionId === session?.paymentSessionId &&
        activePreviewSession()?.capability === session?.capability;
      void getDetailedStorySessionPayments()
        .then((payments) => {
          if (isCurrent()) {
            setSqlPayments(payments);
            setSqlLoadError(false);
            setSqlLoading(false);
          }
        })
        .catch(() => {
          if (isCurrent()) {
            setSqlPayments([]);
            setSqlLoadError(true);
            setSqlLoading(false);
          }
        });
    };
    load();
    const refresh = () => {
      onResetPage();
      setSqlLoading(true);
      load();
    };
    window.addEventListener('taxpay:story-payments-recovered', refresh);
    window.addEventListener('taxpay:received-notices-changed', refresh);
    window.addEventListener('taxpay:preview-corrections-changed', refresh);
    window.addEventListener('taxpay:correction-notices-changed', refresh);
    window.addEventListener('online', refresh);
    return () => {
      active = false;
      window.removeEventListener('taxpay:story-payments-recovered', refresh);
      window.removeEventListener('taxpay:received-notices-changed', refresh);
      window.removeEventListener('taxpay:preview-corrections-changed', refresh);
      window.removeEventListener('taxpay:correction-notices-changed', refresh);
      window.removeEventListener('online', refresh);
    };
  }, [route, previewAccountId]);

  return {
    savedTagPeople,
    tagLoadState,
    sqlPayments,
    sqlLoadError,
    sqlLoading,
    retryRecordedPayments,
  };
}
