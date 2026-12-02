import React, { useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Printer,
  Download,
  RotateCcw,
  FilePenLine
} from 'lucide-react';
import { ChallanReceipt } from '../../types/tax';
import { useTaxState } from '../../services/taxState';
import { downloadUniversalCertificate, printUniversalCertificate } from '../../services/universalCertificateExport';
import '../../styles/receipt-allocation-table.css';
import { TaxPayModal, TaxPayModalFooterTarget } from '../ui/TaxPayModal';
import { PaymentCertificateDocument } from './PaymentCertificateDocument';
import { canViewPaymentCertificate,isValidLocalSampleCertificateModel,type PaymentCertificateModel } from '../../services/paymentCertificateModel';

interface ReceiptViewProps {
  receipt: ChallanReceipt;
  certificate?: boolean;
  /** Display-only details for a clearly labelled synthetic Gift Tax preview. */
  giftSimulationDetails?: {doneeName:string;doneeTin:string;relationship:string;giftAmount:number;giftDate:string;description:string;remarks:string};
  simulationServiceName?: string;
  onBack?: () => void;
  embedded?: boolean;
  backLabel?: string;
  /** Optional receipt-only restart, aligned opposite download and print. */
  onNewPayment?: () => void;
  /** Transaction actions are offered only by the account-owned receipt reader. */
  transactionActions?: boolean;
  onPayAgain?: () => void;
  onApplyForCorrection?: () => void;
  payAgainUnavailableReason?: string;
  payAgainTestId?: string;
  /** Secondary receipts in a batch must not create extra modal footer controls. */
  suppressFooterActions?: boolean;
  /** Compact walk-in document reader; other account/history readers remain unchanged. */
  compactWalkInLayout?: boolean;
  /** Authenticated Activity detail chrome only. Printed receipt and payment contracts are unchanged. */
  accountRecordView?: boolean;
  /** Explicit recipient-notification context. Callers must supply an independently authorized recipient receipt. */
  receivedNotificationActions?: {onReport:()=>void;onCorrection:()=>void};
  /** Local recipient sample built only from the active demo profile's scoped notice allocations. */
  certificateModelOverride?: PaymentCertificateModel;
  /** Optional post-payment invitation. Excluded from printed or downloaded receipt. */
  postReceiptInvitation?: React.ReactNode;
}

export const ReceiptView: React.FC<ReceiptViewProps> = ({ receipt, onBack, embedded = false, onNewPayment, certificate = false,
  giftSimulationDetails:giftSimulationDetailsProp, simulationServiceName,
  transactionActions = false, onPayAgain, onApplyForCorrection, payAgainUnavailableReason,
  payAgainTestId = 'receipt-pay-again', suppressFooterActions = false,
  compactWalkInLayout = false, accountRecordView = false, postReceiptInvitation, receivedNotificationActions,
  certificateModelOverride }) => {
  const { language, navigate } = useTaxState();
  // One document for a reconciled payment. Incomplete historical records
  // remain inspectable, but may never be exported as a payment certificate.
  const canViewCertificate = certificateModelOverride
    ? isValidLocalSampleCertificateModel(certificateModelOverride)
    : canViewPaymentCertificate(receipt);
  const showReceiptTransactionActions = transactionActions;
  const paperRef = useRef<HTMLDivElement>(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState(false);
  async function downloadCertificate() {
    if (!paperRef.current) return;
    if (!canViewCertificate) {
      setDownloadError(true);
      return;
    }
    setDownloading(true);
    setDownloadError(false);
    try {
      if(certificateModelOverride)await downloadUniversalCertificate(receipt,paperRef.current,certificateModelOverride);
      else await downloadUniversalCertificate(receipt,paperRef.current);
    } catch {
      setDownloadError(true);
    } finally {
      setDownloading(false);
    }
  }
  async function printDocument(){
    if(downloading||!paperRef.current||!canViewCertificate){setDownloadError(true);return;}
    setDownloading(true);setDownloadError(false);
    try{await printUniversalCertificate(receipt,paperRef.current,certificateModelOverride);}catch{setDownloadError(true);}finally{setDownloading(false);}
  }
  const footerTarget = useContext(TaxPayModalFooterTarget);
  const bn = language === 'bn';
  useEffect(() => { if (!embedded) window.scrollTo(0, 0); }, [embedded]);
  const labels = bn ? {print:'সনদ প্রিন্ট',export:'ডাউনলোড',payAgain:'আবার পরিশোধ',applyCorrection:'সংশোধনের আবেদন',title:'সহজকর — পেমেন্টের বিবরণ'} :
    {print:'Print certificate',export:'Download',payAgain:'Pay Again',applyCorrection:'Apply for Correction',title:'Sohojkor — Payment details'};

  // The existing shared modal owns the action footer. The receipt supplies its controls.
  const receiptActions = receivedNotificationActions ? (
    <div className="receipt-view__actions no-print flex w-full flex-wrap items-center justify-between gap-2">
      <button type="button" className="receipt-view__action receipt-view__action--secondary" onClick={receivedNotificationActions.onReport}>
        {bn?'পেমেন্ট রিপোর্ট করুন':'Report Payment'}
      </button>
      <div className="receipt-view__action-group">
        {canViewCertificate&&<button type="button" className="receipt-view__action receipt-view__action--secondary" disabled={downloading} onClick={downloadCertificate}>
          <Download size={18} aria-hidden="true"/><span>{labels.export}</span>
        </button>}
        {canViewCertificate&&<button type="button" className="receipt-view__action receipt-view__action--secondary" disabled={downloading} onClick={printDocument}>
          <Printer size={18} aria-hidden="true"/><span>{labels.print}</span>
        </button>}
        <button type="button" data-testid="receipt-apply-correction" className="receipt-view__action receipt-view__action--primary" onClick={receivedNotificationActions.onCorrection}>
          <FilePenLine size={18} aria-hidden="true"/><span>{labels.applyCorrection}</span>
        </button>
      </div>
    </div>
  ) : (
    <div className={'receipt-view__actions no-print'+(showReceiptTransactionActions?' receipt-view__actions--transaction':'')}>
      {!compactWalkInLayout && !showReceiptTransactionActions && onBack && <button type="button" className="receipt-view__action receipt-view__action--secondary receipt-view__restart"
        onClick={onBack}>{bn ? 'পেমেন্ট নিশ্চিতকরণে ফিরুন' : 'Back to confirmation'}</button>}
      {!showReceiptTransactionActions && onNewPayment && <button type="button"
        className="receipt-view__action receipt-view__action--secondary receipt-view__restart"
        onClick={onNewPayment}>{bn ? 'নতুন পেমেন্ট' : 'New payment'}</button>}
      <div className="receipt-view__action-group">
        {canViewCertificate && <>
          <button type="button" className="receipt-view__action receipt-view__action--secondary"
            disabled={downloading} onClick={downloadCertificate}>
            <Download size={18} aria-hidden="true" /><span>{labels.export}</span>
          </button>
          <button type="button" className="receipt-view__action receipt-view__action--secondary"
            disabled={downloading} onClick={printDocument}>
            <Printer size={18} aria-hidden="true"/><span>{labels.print}</span>
          </button>
        </>}
        {showReceiptTransactionActions ? <>
          <button type="button" data-testid={payAgainTestId} data-receipt-action="pay-again"
            className="receipt-view__action receipt-view__action--secondary"
            disabled={!onPayAgain} title={!onPayAgain ? (payAgainUnavailableReason ??
              (bn?'মূল পেমেন্টের সম্পূর্ণ তথ্য পাওয়া যায়নি':'The complete original payment is unavailable')):undefined}
            onClick={onPayAgain}>
            <RotateCcw size={18} aria-hidden="true"/><span>{labels.payAgain}</span>
          </button>
          <button type="button" data-testid="receipt-apply-correction"
            className="receipt-view__action receipt-view__action--primary"
            disabled={!onApplyForCorrection}
            title={!onApplyForCorrection?(bn?'এই রেকর্ডের মালিকানা যাচাই করা যায়নি':'This payment is not linked to a verified account'):undefined}
            onClick={onApplyForCorrection}>
            <FilePenLine size={18} aria-hidden="true"/><span>{labels.applyCorrection}</span>
          </button>
        </> : null}
      </div>
    </div>
  );

  if (!embedded) return (
    <TaxPayModal title={canViewCertificate ? (bn ? 'সহজকর পেমেন্ট সনদ' : 'Sohojkor Payment Certificate') : labels.title} service="status" className="receipt-modal" footer={<></>}
      closeIconLabel={bn ? 'বন্ধ করুন' : 'Close modal'}
      onClose={onBack ?? (() => navigate('history'))}>
      <ReceiptView receipt={receipt} embedded certificate={certificate} onBack={onBack} onNewPayment={onNewPayment}
        giftSimulationDetails={giftSimulationDetailsProp} simulationServiceName={simulationServiceName}
        transactionActions={transactionActions} onPayAgain={onPayAgain}
        onApplyForCorrection={onApplyForCorrection} payAgainUnavailableReason={payAgainUnavailableReason}
        suppressFooterActions={suppressFooterActions} payAgainTestId={payAgainTestId} accountRecordView={accountRecordView} postReceiptInvitation={postReceiptInvitation} receivedNotificationActions={receivedNotificationActions} certificateModelOverride={certificateModelOverride}/>
    </TaxPayModal>
  );

  return (
    <div className={`receipt-view receipt-view--embedded${compactWalkInLayout ? ' receipt-view--walkin' : ''}${accountRecordView ? ' receipt-view--account-history' : ''}${bn ? ' font-bengali' : ''}`} lang={language}>
      {!suppressFooterActions && (canViewCertificate || transactionActions || !!onBack || !!onNewPayment || !!receivedNotificationActions) && (footerTarget ? createPortal(receiptActions, footerTarget) : receiptActions)}

      {showReceiptTransactionActions && onBack && !compactWalkInLayout && <button type="button"
        className="receipt-view__action receipt-view__action--secondary receipt-view__restart no-print"
        onClick={onBack}>{bn ? 'পেমেন্ট নিশ্চিতকরণে ফিরুন' : 'Back to confirmation'}</button>}
      {downloadError && <p role="alert" className="no-print">
        {bn ? 'সনদ ডাউনলোড করা যায়নি। আবার চেষ্টা করুন।' : 'Unable to download the certificate. Try again.'}
      </p>}
      <div ref={paperRef} className="receipt-view__paper print-card" lang={language}>
        <PaymentCertificateDocument receipt={receipt} language={language} modelOverride={certificateModelOverride}
          giftSimulationDetails={giftSimulationDetailsProp} simulationServiceName={simulationServiceName}/>
      </div>
      {postReceiptInvitation}
    </div>
  );
};
