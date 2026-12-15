import React, { useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  Plus,
  Printer,
  Download,
  RotateCcw,
  FilePenLine,
  Flag,
  Mail,
  MailOpen
} from 'lucide-react';
import { ChallanReceipt } from '../../types/tax';
import { useTaxState } from '../../services/taxState';
import { downloadUniversalCertificate, printUniversalCertificate } from '../../services/universalCertificateExport';
import '../../styles/receipt-allocation-table.css';
import { TaxPayModal, TaxPayModalFooterTarget } from '../ui/TaxPayModal';
import { PaymentCertificateDocument } from './PaymentCertificateDocument';
import { canViewPaymentCertificate,isValidLocalSampleCertificateModel,type PaymentCertificateModel } from '../../services/paymentCertificateModel';

export interface ReceivedRegisterActionsConfig {
  readToggle?: {
    label: string;
    isRead: boolean;
    disabled: boolean;
    onToggle: () => void;
  };
  disabled?: boolean;
  onReport?: () => void;
  onCorrection: () => void;
}

export const ReceivedRegisterActionRow: React.FC<{
  actions: ReceivedRegisterActionsConfig;
  canViewCertificate?: boolean;
  downloading?: boolean;
  onDownload?: () => void;
  onPrint?: () => void;
  language: 'en' | 'bn';
}> = ({ actions, canViewCertificate = false, downloading = false, onDownload, onPrint, language }) => {
  const bn = language === 'bn';
  const reportLabel = bn ? 'পেমেন্ট রিপোর্ট করুন' : 'Report payment';
  const exportLabel = bn ? 'ডাউনলোড' : 'Download';
  const printLabel = bn ? 'সনদ প্রিন্ট' : 'Print certificate';
  const correctionLabel = bn ? 'সংশোধনের আবেদন' : 'Apply for correction';
  return (
    <div className="receipt-view__actions receipt-view__actions--unified receipt-view__actions--register no-print">
      {actions.readToggle && (
        <button
          type="button"
          disabled={actions.readToggle.disabled}
          aria-label={actions.readToggle.label}
          title={actions.readToggle.label}
          className="receipt-view__action receipt-view__action--secondary receipt-view__action--icon-mobile"
          onClick={actions.readToggle.onToggle}
        >
          {actions.readToggle.isRead ? <Mail size={18} aria-hidden="true" /> : <MailOpen size={18} aria-hidden="true" />}
          <span className="receipt-view__action-label">{actions.readToggle.label}</span>
        </button>
      )}
      {actions.onReport && (
        <button
          type="button"
          disabled={actions.disabled}
          aria-label={reportLabel}
          title={reportLabel}
          className="receipt-view__action receipt-view__action--secondary receipt-view__action--icon-mobile"
          onClick={actions.onReport}
        >
          <Flag size={18} aria-hidden="true" />
          <span className="receipt-view__action-label">{reportLabel}</span>
        </button>
      )}
      {canViewCertificate && onDownload && (
        <button
          type="button"
          disabled={downloading || actions.disabled}
          aria-label={exportLabel}
          title={exportLabel}
          className="receipt-view__action receipt-view__action--secondary receipt-view__action--icon-mobile"
          onClick={onDownload}
        >
          <Download size={18} aria-hidden="true" />
          <span className="receipt-view__action-label">{exportLabel}</span>
        </button>
      )}
      {canViewCertificate && onPrint && (
        <button
          type="button"
          disabled={downloading || actions.disabled}
          aria-label={printLabel}
          title={printLabel}
          className="receipt-view__action receipt-view__action--secondary receipt-view__action--icon-mobile"
          onClick={onPrint}
        >
          <Printer size={18} aria-hidden="true" />
          <span className="receipt-view__action-label">{printLabel}</span>
        </button>
      )}
      <button
        type="button"
        data-testid="receipt-apply-correction"
        disabled={actions.disabled}
        className="receipt-view__action receipt-view__action--primary"
        onClick={actions.onCorrection}
      >
        <FilePenLine size={18} aria-hidden="true" />
        <span>{correctionLabel}</span>
      </button>
    </div>
  );
};

interface ReceiptViewProps {
  lookupReference?: string;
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
  receivedNotificationActions?: {onReport?:()=>void;onCorrection:()=>void};
  /** Unified register detail footer owner so register and certificate actions never compete. */
  receivedRegisterActions?: ReceivedRegisterActionsConfig;
  /** Local recipient sample built only from the active demo profile's scoped notice allocations. */
  certificateModelOverride?: PaymentCertificateModel;
  /** Optional post-payment invitation. Excluded from printed or downloaded receipt. */
  postReceiptInvitation?: React.ReactNode;
}

export const ReceiptView: React.FC<ReceiptViewProps> = ({ receipt, lookupReference, onBack, embedded = false, backLabel, onNewPayment, certificate = false,
  giftSimulationDetails:giftSimulationDetailsProp, simulationServiceName,
  transactionActions = false, onPayAgain, onApplyForCorrection, payAgainUnavailableReason,
  payAgainTestId = 'receipt-pay-again', suppressFooterActions = false,
  compactWalkInLayout = false, accountRecordView = false, postReceiptInvitation, receivedNotificationActions,
  receivedRegisterActions, certificateModelOverride }) => {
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
  const resolvedBackLabel = backLabel ?? (bn ? 'পেমেন্ট নিশ্চিতকরণে ফিরুন' : 'Back to confirmation');
  useEffect(() => { if (!embedded) window.scrollTo(0, 0); }, [embedded]);
  const labels = bn ? {print:'সনদ প্রিন্ট',export:'ডাউনলোড',payAgain:'আবার পরিশোধ',applyCorrection:'সংশোধনের আবেদন',title:'সহজকর — পেমেন্টের বিবরণ'} :
    {print:'Print certificate',export:'Download',payAgain:'Pay again',applyCorrection:'Apply for correction',title:'Sohojkor — Payment details'};

  // The existing shared modal owns the action footer. The receipt supplies its controls.
  const receiptActions = receivedNotificationActions ? (
    <div className="receipt-view__actions receipt-view__actions--unified receipt-view__actions--notification no-print">
      {receivedNotificationActions.onReport && <button type="button" aria-label={bn?'পেমেন্ট রিপোর্ট করুন':'Report payment'} title={bn?'পেমেন্ট রিপোর্ট করুন':'Report payment'} className="receipt-view__action receipt-view__action--secondary receipt-view__action--icon-mobile" onClick={receivedNotificationActions.onReport}>
        <Flag size={18} aria-hidden="true"/><span className="receipt-view__action-label">{bn?'পেমেন্ট রিপোর্ট করুন':'Report payment'}</span>
      </button>}
      {canViewCertificate&&<button type="button" aria-label={labels.export} title={labels.export} className="receipt-view__action receipt-view__action--secondary receipt-view__action--icon-mobile" disabled={downloading} onClick={downloadCertificate}>
        <Download size={18} aria-hidden="true"/><span className="receipt-view__action-label">{labels.export}</span>
      </button>}
      {/* Notification certificate footer excludes Print and Pay Again. Other certificate contexts retain their existing actions. */}
      <button type="button" data-testid="receipt-apply-correction" className="receipt-view__action receipt-view__action--primary" onClick={receivedNotificationActions.onCorrection}>
        <FilePenLine size={18} aria-hidden="true"/><span>{labels.applyCorrection}</span>
      </button>
    </div>
  ) : receivedRegisterActions ? (
    <ReceivedRegisterActionRow
      actions={receivedRegisterActions}
      canViewCertificate={canViewCertificate}
      downloading={downloading}
      onDownload={downloadCertificate}
      onPrint={printDocument}
      language={language}
    />
  ) : (
    <div className={'receipt-view__actions receipt-view__actions--unified no-print'+(showReceiptTransactionActions?' receipt-view__actions--transaction':'')}>
      {!compactWalkInLayout && !showReceiptTransactionActions && onBack && <button type="button" aria-label={resolvedBackLabel} title={resolvedBackLabel} className="receipt-view__action receipt-view__action--secondary receipt-view__action--icon-mobile receipt-view__restart"
        onClick={onBack}><ArrowLeft size={18} aria-hidden="true" /><span className="receipt-view__action-label">{resolvedBackLabel}</span></button>}
      {!showReceiptTransactionActions && onNewPayment && <button type="button" aria-label={bn ? 'নতুন পেমেন্ট' : 'New payment'} title={bn ? 'নতুন পেমেন্ট' : 'New payment'}
        className="receipt-view__action receipt-view__action--secondary receipt-view__action--icon-mobile receipt-view__restart"
        onClick={onNewPayment}><Plus size={18} aria-hidden="true" /><span className="receipt-view__action-label">{bn ? 'নতুন পেমেন্ট' : 'New payment'}</span></button>}
      <div className="receipt-view__action-group">
        {canViewCertificate && <>
          <button type="button" aria-label={labels.export} title={labels.export} className="receipt-view__action receipt-view__action--secondary receipt-view__action--icon-mobile"
            disabled={downloading} onClick={downloadCertificate}>
            <Download size={18} aria-hidden="true" /><span className="receipt-view__action-label">{labels.export}</span>
          </button>
          <button type="button" aria-label={labels.print} title={labels.print} className="receipt-view__action receipt-view__action--secondary receipt-view__action--icon-mobile"
            disabled={downloading} onClick={printDocument}>
            <Printer size={18} aria-hidden="true"/><span className="receipt-view__action-label">{labels.print}</span>
          </button>
        </>}
        {showReceiptTransactionActions ? <>
          <button type="button" data-testid={payAgainTestId} data-receipt-action="pay-again"
            className="receipt-view__action receipt-view__action--secondary receipt-view__action--icon-mobile"
            disabled={!onPayAgain} aria-label={labels.payAgain} title={!onPayAgain ? (payAgainUnavailableReason ??
              (bn?'মূল পেমেন্টের সম্পূর্ণ তথ্য পাওয়া যায়নি':'The complete original payment is unavailable')):labels.payAgain}
            onClick={onPayAgain}>
            <RotateCcw size={18} aria-hidden="true"/><span className="receipt-view__action-label">{labels.payAgain}</span>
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
    <TaxPayModal title={canViewCertificate ? (bn ? 'পেমেন্ট সনদ' : 'Payment certificate') : labels.title} service="status" className="receipt-modal" footer={<></>}
      ariaLabel={canViewCertificate ? (bn ? 'সহজকর পেমেন্ট সনদ' : 'Sohojkor payment certificate') : undefined}
      closeIconLabel={bn ? 'বন্ধ করুন' : 'Close modal'}
      onClose={onBack ?? (() => navigate('history'))}>
      <ReceiptView receipt={receipt} lookupReference={lookupReference} embedded certificate={certificate} onBack={onBack} backLabel={backLabel} onNewPayment={onNewPayment}
        giftSimulationDetails={giftSimulationDetailsProp} simulationServiceName={simulationServiceName}
        transactionActions={transactionActions} onPayAgain={onPayAgain}
        onApplyForCorrection={onApplyForCorrection} payAgainUnavailableReason={payAgainUnavailableReason}
        suppressFooterActions={suppressFooterActions} payAgainTestId={payAgainTestId} accountRecordView={accountRecordView} postReceiptInvitation={postReceiptInvitation} receivedNotificationActions={receivedNotificationActions} receivedRegisterActions={receivedRegisterActions} certificateModelOverride={certificateModelOverride}/>
    </TaxPayModal>
  );

  return (
    <div className={`receipt-view receipt-view--embedded${compactWalkInLayout ? ' receipt-view--walkin' : ''}${accountRecordView ? ' receipt-view--account-history' : ''}${bn ? ' font-bengali' : ''}`} lang={language}>
      {lookupReference && lookupReference === receipt.tokenNumber && (
        <p className="break-all text-sm text-taxpay-text">
          {bn ? 'টোকেন নম্বর' : 'Token number'} <bdi className="font-mono-plex">{lookupReference}</bdi>
        </p>
      )}
      {!suppressFooterActions && (canViewCertificate || transactionActions || !!onBack || !!onNewPayment || !!receivedNotificationActions || !!receivedRegisterActions) && (footerTarget ? createPortal(receiptActions, footerTarget) : receiptActions)}

      {showReceiptTransactionActions && onBack && !compactWalkInLayout && <button type="button"
        className="receipt-view__action receipt-view__action--secondary receipt-view__restart no-print"
        onClick={onBack}>{resolvedBackLabel}</button>}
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
