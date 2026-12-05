import '../../styles/taxpay-unified-table.css';
import '../../styles/taxpay-service-choice.css';
import React, { useEffect, useState } from 'react';
import { useTaxState } from '../../services/taxState';
import { ReceiptView } from '../common/ReceiptView';
import { ArrowLeft, AlertCircle } from 'lucide-react';
import { receiptModalCloseRoute } from '../../services/routeContract';
import { useAccountIdentity } from '../../services/accountIdentity';
import { taxpayerPreviewReceipts } from '../../services/taxpayerEvidence';
import { INITIAL_RECEIPTS } from '../../data/mockData';
import type { ChallanReceipt } from '../../types/tax';
import { getConfirmedReceipt, validCertificateTransactionId } from '../../services/confirmedPaymentCertificate';
import { downloadUniversalCertificate, printUniversalCertificate } from '../../services/universalCertificateExport';

function SyncedCertificate({transactionId,docAction,embedded=false,backLabel,onClose}:{transactionId:string;docAction?:string;embedded?:boolean;backLabel?:string;onClose:()=>void}){
  const [receipt,setReceipt]=useState<ChallanReceipt|null>(null);
  const [error,setError]=useState('');
  const [actionError,setActionError]=useState('');
  useEffect(()=>{
    let active=true;setReceipt(null);setError('');setActionError('');
    void getConfirmedReceipt(transactionId)
      .then(value=>{if(active)setReceipt(value);})
      .catch(err=>{if(active)setError(err instanceof Error?err.message:'Unable to load payment certificate');});
    return()=>{active=false;};
  },[transactionId]);
  useEffect(()=>{
    if(!receipt||!docAction)return;
    // Render ReceiptView first, then execute the requested document action.
    const timer=window.setTimeout(async()=>{
      try{
        const paper=document.querySelector<HTMLElement>('.receipt-view__paper');
        if(!paper)throw new Error('Document is not ready');
        if(docAction==='print')await printUniversalCertificate(receipt,paper);
        if(docAction==='download')await downloadUniversalCertificate(receipt,paper);
      }catch(err){setActionError(err instanceof Error?err.message:'Certificate action failed');}
    },450);
    return()=>window.clearTimeout(timer);
  },[receipt,docAction]);
  if(error)return <main className="mx-auto max-w-3xl p-6" role="alert"><h1>Payment certificate unavailable</h1><p>{error}</p></main>;
  if(!receipt)return <main className="mx-auto max-w-3xl p-6" role="status">Loading payment certificate…</main>;
  return <div className="mx-auto max-w-5xl pb-4">
    {actionError&&<p role="alert">{actionError}</p>}
    <ReceiptView receipt={receipt} embedded={embedded} certificate onBack={onClose} backLabel={backLabel}/>
  </div>;
}


export const PaymentDetailView: React.FC<{embedded?:boolean;onClose?:()=>void}> = ({embedded=false,onClose}) => {
  const { selectedReceipt, receipts, taxpayerProfile, userRole, demoUser, previewAccount, language, routeParams, navigate } = useTaxState();
  const confirmedId=routeParams.transactionId;
  const { user: authenticatedUser } = useAccountIdentity();
  const hasTaxpayerSession = Boolean(authenticatedUser || previewAccount || demoUser ||
    (import.meta.env.DEV && ['TAXPAYER_INDIVIDUAL', 'TAXPAYER_CORPORATE', 'WITHHOLDING_AGENT'].includes(userRole)));
  const returnTo = receiptModalCloseRoute(routeParams.returnTo, hasTaxpayerSession);
  const closeView = () => {
    if (onClose) onClose();
    else navigate(returnTo);
  };
  const isPublicFixture = selectedReceipt && INITIAL_RECEIPTS.some(receipt => receipt.id === selectedReceipt.id);
  const allowedPreviewReceipts = taxpayerPreviewReceipts(receipts, taxpayerProfile.tin, userRole, demoUser, Boolean(authenticatedUser));
  const availableReceipt = !isPublicFixture || allowedPreviewReceipts.some(receipt => receipt.id === selectedReceipt?.id)
    ? selectedReceipt : null;
  const backLabel = returnTo === 'home-2' ? (language === 'bn' ? 'মূল পাতায় ফিরুন' : 'Back to home') :
    returnTo === 'dashboard' || returnTo === 'taxpayer_home'
      ? (language === 'bn' ? 'ড্যাশবোর্ডে ফিরুন' : 'Back to dashboard')
      : (language === 'bn' ? 'পেমেন্ট ইতিহাসে ফিরুন' : 'Back to payment history');

  if(validCertificateTransactionId(confirmedId))
    return <SyncedCertificate transactionId={confirmedId} docAction={routeParams.docAction} embedded={embedded} backLabel={backLabel} onClose={closeView}/>;

  if (!availableReceipt) {
    return (
      <div className="max-w-xl mx-auto my-12 p-8 bg-white rounded-xl border border-slate-200 text-center space-y-4">
        <AlertCircle className="w-10 h-10 text-amber-600 mx-auto" />
        <h2 className="font-serif-fraunces text-xl font-bold text-slate-800">No challan selected</h2>
        <p className="text-sm text-slate-500">
          Select a payment record from the originating list to inspect its details.
        </p>
        <button
          onClick={closeView}
          className="min-h-11 px-4 py-2 bg-emerald-900 text-amber-300 font-bold rounded-lg text-sm cursor-pointer inline-flex items-center gap-1.5"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{backLabel}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="pb-12">
      <ReceiptView receipt={availableReceipt} embedded={embedded} onBack={closeView} backLabel={backLabel} />
    </div>
  );
};
