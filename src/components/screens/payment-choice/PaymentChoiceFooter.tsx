import { ArrowRight } from 'lucide-react';
import type { Language } from '../../../types/tax';
import { TaxpayerLoginFooter } from '../TaxpayerLoginDialog';

interface PaymentChoiceFooterProps {
  view: 'entry' | 'payer' | 'login' | 'payment';
  language: Language;
  identityPending: boolean;
  alreadySignedIn: boolean;
  entrySignInPending: boolean;
  loginReady: boolean;
  draftEntryBlocking: boolean;
  canContinuePayer: boolean;
  onStartUnifiedWalkIn: () => void;
  onAdvancePayer: () => void;
}

export function PaymentChoiceFooter({
  view,
  language,
  identityPending,
  alreadySignedIn,
  entrySignInPending,
  loginReady,
  draftEntryBlocking,
  canContinuePayer,
  onStartUnifiedWalkIn,
  onAdvancePayer,
}: PaymentChoiceFooterProps) {
  const bn = language === 'bn';
  const tr = (en: string, bangla: string) => (bn ? bangla : en);

  if (view === 'login') {
    return !identityPending && (!alreadySignedIn || entrySignInPending) ? (
      <TaxpayerLoginFooter formId="taxpay-embedded-login-form" disabled={!loginReady} language={language} />
    ) : null;
  }

  if (view === 'entry') {
    return !identityPending && (!alreadySignedIn || entrySignInPending) ? (
      <div className="taxpay-unified-entry__actions">
        <TaxpayerLoginFooter
          formId="taxpay-embedded-login-form"
          disabled={!loginReady}
          language={language}
          paymentEntryLabel
        />
        <div className="taxpay-unified-entry__divider" aria-hidden="true">
          <span />
          {tr('OR', 'অথবা')}
          <span />
        </div>
        <button
          type="button"
          className="taxpay-unified-entry__walkin"
          disabled={entrySignInPending}
          onClick={onStartUnifiedWalkIn}
        >
          {tr('Walk-in payment', 'ওয়াক-ইন পেমেন্ট')} <ArrowRight size={18} aria-hidden="true" />
        </button>
      </div>
    ) : null;
  }

  return (
    <div className="tax-service-choice__actions">
      {view === 'payer' && !draftEntryBlocking && (
        <button
          type="button"
          className="tax-service-choice__continue"
          disabled={!canContinuePayer}
          onClick={onAdvancePayer}
        >
          {tr('Continue', 'এগিয়ে যান')} <ArrowRight size={18} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
