import '../../styles/taxpay-unified-table.css';
import '../../styles/taxpay-service-choice.css';
import React, { useEffect, useState } from 'react';
import { useTaxState } from '../../services/taxState';
import { ReceiptView } from '../common/ReceiptView';
import { ArrowLeft, AlertCircle } from 'lucide-react';
import { UiButton } from '../ui/Controls';
import { StatusNoticeCard } from '../ui/StatusNoticeCard';
import { receiptModalCloseRoute } from '../../services/routeContract';
import { useAccountIdentity } from '../../services/accountIdentity';
import { taxpayerPreviewReceipts } from '../../services/taxpayerEvidence';
import { INITIAL_RECEIPTS } from '../../data/mockData';
import type { ChallanReceipt, Language } from '../../types/tax';
import { getConfirmedReceipt, validCertificateTransactionId } from '../../services/confirmedPaymentCertificate';
import { downloadUniversalCertificate, printUniversalCertificate } from '../../services/universalCertificateExport';
import { PAYMENT_DETAIL_COPY } from '../../locales/citizenCopy';

function SyncedCertificate({
  transactionId,
  docAction,
  embedded = false,
  backLabel,
  language,
  onClose,
}: {
  transactionId: string;
  docAction?: string;
  embedded?: boolean;
  backLabel?: string;
  language: Language;
  onClose: () => void;
}) {
  const [receipt, setReceipt] = useState<ChallanReceipt | null>(null);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const copy = PAYMENT_DETAIL_COPY[language];

  useEffect(() => {
    let active = true;
    setReceipt(null);
    setError('');
    setActionError('');
    void getConfirmedReceipt(transactionId)
      .then((value) => { if (active) setReceipt(value); })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : copy.unableToLoadCertificate);
      });
    return () => { active = false; };
  }, [transactionId, copy.unableToLoadCertificate]);

  useEffect(() => {
    if (!receipt || !docAction) return;
    const timer = window.setTimeout(async () => {
      try {
        const paper = document.querySelector<HTMLElement>('.receipt-view__paper');
        if (!paper) throw new Error(copy.documentNotReady);
        if (docAction === 'print') await printUniversalCertificate(receipt, paper);
        if (docAction === 'download') await downloadUniversalCertificate(receipt, paper);
      } catch (err) {
        setActionError(err instanceof Error ? err.message : copy.certificateActionFailed);
      }
    }, 450);
    return () => window.clearTimeout(timer);
  }, [receipt, docAction, copy.certificateActionFailed, copy.documentNotReady]);

  if (error) {
    return (
      <main className="mx-auto max-w-3xl p-6" role="alert">
        <StatusNoticeCard
          title={copy.certificateUnavailable}
          description={error}
          role="alert"
        />
      </main>
    );
  }

  if (!receipt) {
    return (
      <main className="mx-auto max-w-3xl p-6" role="status">
        {copy.loadingCertificate}
      </main>
    );
  }

  return (
    <div className="mx-auto max-w-5xl pb-4">
      {actionError ? <p role="alert">{actionError}</p> : null}
      <ReceiptView receipt={receipt} embedded={embedded} certificate onBack={onClose} backLabel={backLabel}/>
    </div>
  );
}

export const PaymentDetailView: React.FC<{ embedded?: boolean; onClose?: () => void }> = ({
  embedded = false,
  onClose,
}) => {
  const { selectedReceipt, receipts, taxpayerProfile, userRole, demoUser, previewAccount, language, routeParams, navigate } = useTaxState();
  const confirmedId = routeParams.transactionId;
  const { user: authenticatedUser } = useAccountIdentity();
  const copy = PAYMENT_DETAIL_COPY[language];
  const hasTaxpayerSession = Boolean(
    authenticatedUser ||
    previewAccount ||
    demoUser ||
    (import.meta.env.DEV && ['TAXPAYER_INDIVIDUAL', 'TAXPAYER_CORPORATE', 'WITHHOLDING_AGENT'].includes(userRole)),
  );
  const returnTo = receiptModalCloseRoute(routeParams.returnTo, hasTaxpayerSession);
  const closeView = () => {
    if (onClose) onClose();
    else navigate(returnTo);
  };
  const isPublicFixture = selectedReceipt && INITIAL_RECEIPTS.some((receipt) => receipt.id === selectedReceipt.id);
  const allowedPreviewReceipts = taxpayerPreviewReceipts(receipts, taxpayerProfile.tin, userRole, demoUser, Boolean(authenticatedUser));
  const availableReceipt = !isPublicFixture || allowedPreviewReceipts.some((receipt) => receipt.id === selectedReceipt?.id)
    ? selectedReceipt
    : null;
  const backLabel = returnTo === 'home-2'
    ? copy.backToHome
    : returnTo === 'dashboard' || returnTo === 'taxpayer_home'
      ? copy.backToDashboard
      : copy.backToHistory;

  if (validCertificateTransactionId(confirmedId)) {
    return (
      <SyncedCertificate
        transactionId={confirmedId}
        docAction={routeParams.docAction}
        embedded={embedded}
        backLabel={backLabel}
        language={language}
        onClose={closeView}
      />
    );
  }

  if (!availableReceipt) {
    return (
      <div className="mx-auto my-12 max-w-xl text-center">
        <StatusNoticeCard
          className="space-y-4 rounded-xl border border-taxpay-border bg-white p-8"
          icon={<AlertCircle className="mx-auto h-10 w-10 text-taxpay-warning" />}
          title={copy.noChallanSelected}
          description={copy.selectRecordHint}
          action={
            <UiButton onClick={closeView} className="inline-flex items-center gap-1.5 text-sm">
              <ArrowLeft className="h-4 w-4" />
              <span>{backLabel}</span>
            </UiButton>
          }
        />
      </div>
    );
  }

  return (
    <div className="pb-12">
      <ReceiptView receipt={availableReceipt} embedded={embedded} onBack={closeView} backLabel={backLabel} />
    </div>
  );
};
