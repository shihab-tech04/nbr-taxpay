import React, { useState } from 'react';
import { useTaxState } from '../../services/taxState';
import type { PublicService } from './PublicServiceModal';
import { Home2Layout } from './Home2Layout';
const Home3Layout = React.lazy(() => import('./home3/Home3Layout').then(m => ({default:m.Home3Layout})));

// The status/Travel Tax modal pulls in the checkout and receipt modules.
// Keep the public landing light until the user explicitly opens that service.
const PublicServiceModal = React.lazy(() => import('./PublicServiceModal').then(module => ({default: module.PublicServiceModal})));
const PaymentServiceChoiceDialog = React.lazy(() => import('./PaymentServiceChoiceDialog').then(module => ({default: module.PaymentServiceChoiceDialog})));

export const PublicLanding: React.FC<{home2?: boolean; home3?: boolean}> = ({home3 = false}) => {
  const { language, navigate, isPaymentServiceChoiceOpen } = useTaxState();
  const [openService, setOpenService] = useState<PublicService | null>(null);
  const [otherTaxEntryOpen, setOtherTaxEntryOpen] = useState(false);
  const chooseReference = (reference: string) => {
    // Preserve existing in-memory navigation; never expose references in the URL.
    navigate('verify', { initialReference: reference, ...(home3 ? {fromHome3:true} : {}) });
  };
  const serviceOverlays = (<>{otherTaxEntryOpen && <React.Suspense fallback={<p role="status">{language === 'bn' ? 'লগইন লোড হচ্ছে…' : 'Loading login…'}</p>}>
      <PaymentServiceChoiceDialog unifiedEntryRequested onDismiss={() => setOtherTaxEntryOpen(false)}
        onPublicOtherTaxContinue={() => { setOtherTaxEntryOpen(false); setOpenService('other'); }} />
    </React.Suspense>}
    {openService && <React.Suspense fallback={<p role="status">{language === 'bn' ? 'সেবা লোড হচ্ছে…' : 'Loading service…'}</p>}><PublicServiceModal service={openService} onClose={() => setOpenService(null)} onBack={openService === 'other' ? () => { setOpenService(null); setOtherTaxEntryOpen(true); } : undefined} onChooseOther={setOpenService} /></React.Suspense>}</>);
  if (home3) return <><Home3Layout onSearch={chooseReference} onService={setOpenService} />{serviceOverlays}</>;
  return <><Home2Layout onSearch={chooseReference} onOtherTax={()=>setOtherTaxEntryOpen(true)} sliderPaused={isPaymentServiceChoiceOpen || otherTaxEntryOpen || openService !== null} />{serviceOverlays}</>;
};
