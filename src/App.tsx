import React, { useEffect, useRef, useState } from 'react';
import { sampleJourneysEnabled, TaxStateProvider, useTaxState } from './services/taxState';
import {AccountIdentityProvider,useAccountIdentity} from './services/accountIdentity';
import type { PaymentFormDraft } from './services/accountPaymentFormDrafts';

// Screens
import { PublicLanding } from './components/screens/PublicLanding';
import { receiptModalCloseRoute, resolveHomeShellVariant, safePrivateAuthReturnRoute } from './services/routeContract';
import { user1DemoRoutes } from './config/user1DemoRoutes';
import { isPrivateTaxpayerRoute, requiresTaxpayerSignIn } from './services/privateRoutePolicy';
import { validCertificateTransactionId } from './services/transactionId';
import {readReceivedPaymentCaseIntent} from './services/receivedPaymentCaseIntent';
import { lazyWithRetry } from './utils/lazyWithRetry';
import { ErrorBoundary, SilentErrorBoundary } from './components/common/ErrorBoundary';

// Keep modal-only, preview-only, and non-Home2 layout chrome out of the initial public JavaScript.
// These components retain their existing UI, permissions and routes.
const CitizenNavigation = lazyWithRetry(() => import('./components/layout/CitizenNavigation').then(m => ({default: m.CitizenNavigation})));
const PublicUnifiedChrome = lazyWithRetry(() => import('./components/layout/PublicUnifiedChrome').then(m => ({default: m.PublicUnifiedChrome})));
const TaxpayerReferenceRail = lazyWithRetry(() => import('./components/layout/TaxpayerReferenceRail').then(m => ({default: m.TaxpayerReferenceRail})));
const CitizenFooter = lazyWithRetry(() => import('./components/layout/CitizenFooter').then(m => ({default: m.CitizenFooter})));
const PublicUserGuide = lazyWithRetry(() => import('./components/screens/PublicUserGuide').then(m => ({default: m.PublicUserGuide})));
const PublicReport = lazyWithRetry(() => import('./components/screens/PublicReport').then(m => ({default: m.PublicReport})));
const TaxPayModal = lazyWithRetry(() => import('./components/ui/TaxPayModal').then(m => ({default: m.TaxPayModal})));
const User1DemoExperience = lazyWithRetry(() => import('./components/screens/User1DemoExperience').then(m => ({default: m.User1DemoExperience})));
const TaxpayerLoginDialog = lazyWithRetry(() => import('./components/screens/TaxpayerLoginDialog').then(m => ({default: m.TaxpayerLoginDialog})));
const PublicServiceModal = lazyWithRetry(() => import('./components/screens/PublicServiceModal').then(m => ({default: m.PublicServiceModal})));
const PaymentDetailView = lazyWithRetry(() => import('./components/screens/PaymentDetailView').then(m => ({default: m.PaymentDetailView})));

// Defer non-entry screens until visited, preserving the public shell and auth gates.
// Do not load the large payment forms for public visitors who have not started a payment.
const GuestPayment = lazyWithRetry(() => import('./components/screens/GuestPayment').then(module => ({ default: module.GuestPayment })));
const TravelTax = lazyWithRetry(() => import('./components/screens/TravelTax').then(module => ({ default: module.TravelTax })));
const PaymentServiceChoiceDialog = lazyWithRetry(() => import('./components/screens/PaymentServiceChoiceDialog').then(module => ({ default: module.PaymentServiceChoiceDialog })));
const Beneficiaries = lazyWithRetry(() => import('./components/screens/Beneficiaries').then(module => ({ default: module.Beneficiaries })));
const TaxpayerDashboard = lazyWithRetry(() => import('./components/screens/TaxpayerDashboard').then(module => ({ default: module.TaxpayerDashboard })));
const PaymentHistory = lazyWithRetry(() => import('./components/screens/PaymentHistory').then(module => ({ default: module.PaymentHistory })));
const TaxLedger = lazyWithRetry(() => import('./components/screens/TaxLedger').then(module => ({ default: module.TaxLedger })));
const TaxJourney = lazyWithRetry(() => import('./components/screens/TaxJourney').then(module => ({ default: module.TaxJourney })));
const CertificatesView = lazyWithRetry(() => import('./components/screens/CertificatesView').then(module => ({ default: module.CertificatesView })));
const EmptyBackgroundPopup = () => null;
const ReceivedPaymentNoticePopup = lazyWithRetry(
  () => import('./components/screens/ReceivedPaymentNoticePopup').then(m => ({default: m.ReceivedPaymentNoticePopup})),
  { fallback: EmptyBackgroundPopup },
);
const PreviewReceivedPaymentReport=lazyWithRetry(()=>import('./components/screens/PreviewReceivedPaymentReport').then(m=>({default:m.PreviewReceivedPaymentReport})));
const CorrectionRequests = lazyWithRetry(() => import('./components/screens/CorrectionRequests').then(module => ({ default: module.CorrectionRequests })));
const CorrectionInquiries = lazyWithRetry(() => import('./components/screens/CorrectionInquiries').then(module => ({ default: module.CorrectionInquiries })));
const NotificationsView = lazyWithRetry(() => import('./components/screens/NotificationsView').then(module => ({ default: module.NotificationsView })));
const AccountCenter = lazyWithRetry(() => import('./components/screens/AccountCenter').then(module => ({ default: module.AccountCenter })));
const UnifiedTaxpayerProfilePage = lazyWithRetry(() => import('./components/screens/UnifiedTaxpayerProfilePage').then(module => ({ default: module.UnifiedTaxpayerProfilePage })));
const PaymentServicesPage = lazyWithRetry(() => import('./components/screens/PaymentServicesPage').then(module => ({ default: module.PaymentServicesPage })));
const GlossaryView = lazyWithRetry(() => import('./components/screens/GlossaryView').then(module => ({ default: module.GlossaryView })));
const SecureWorkspace = lazyWithRetry(() => import('./components/screens/SecureWorkspace').then(module => ({ default: module.SecureWorkspace })));
const HeadCatalogue = lazyWithRetry(() => import('./components/screens/HeadCatalogue').then(module => ({ default: module.HeadCatalogue })));

const previewReadOnlyRoutes = new Set([
  'taxpayer_home', 'dashboard', 'history', 'ledger', 'journey', 'certificates', 'corrections',
  'notifications', 'account_notifications', 'account_profile', 'services',
  'payment_details'
]);

const activityRoutes = new Set(['history', 'journey', 'verify', 'corrections', 'certificates']);

const MainRouter: React.FC = () => {
  const { currentRoute, routeParams, navigate, userRole, setUserRole, language, demoUser, previewAccount, clearPreviewAccount, isPaymentServiceChoiceOpen, setPaymentServiceChoiceOpen, paymentServiceInitialSelection, unifiedPaymentEntryRequested, paymentReuse } = useTaxState();
  const [dashboardPaymentDraft, setDashboardPaymentDraft] = useState<PaymentFormDraft | null>(null);
  // Close always clears the one-shot resume request. No draft IDs in URLs or storage.
  useEffect(() => {
    if (!isPaymentServiceChoiceOpen) setDashboardPaymentDraft(null);
  }, [isPaymentServiceChoiceOpen]);
  const resumeDashboardPayment = (draft: PaymentFormDraft) => {
    setDashboardPaymentDraft(draft);
    setPaymentServiceChoiceOpen(true);
  };
  const {user:verifiedApplicationUser,loading:checkingIdentity}=useAccountIdentity();
  const mainContentRef = useRef<HTMLElement>(null);
  const priorCitizenRouteRef = useRef<string | null>(null);
  const privateTaxpayerRoute = isPrivateTaxpayerRoute(currentRoute, false);
  const signInReturnRoute = safePrivateAuthReturnRoute(currentRoute) ?? 'taxpayer_home';
  // Sample accounts have an explicit browser-local login and use the same approved
  // taxpayer layout for saved lists. Anonymous visitors never pass this gate.
  const previewAccess = Boolean(previewAccount && (previewReadOnlyRoutes.has(currentRoute) || currentRoute === 'beneficiaries'))
  // A UUID linked to a mirrored simulated transaction is a public, read-only
  // receipt view. It grants no access to the taxpayer's private workspace.
  const publicConfirmedReceipt = currentRoute==='payment_details' &&
    validCertificateTransactionId(routeParams.transactionId);
  const privateSampleGate = !publicConfirmedReceipt && !previewAccess &&
    requiresTaxpayerSignIn(currentRoute, false, Boolean(verifiedApplicationUser), sampleJourneysEnabled, userRole);
  // Signed-out deep links reuse the approved login dialog. Keep the separate
  // development preview entry only where browser-fixture tests need it.
  const signedOutPrivateLogin = privateSampleGate && !checkingIdentity &&
    (!sampleJourneysEnabled || currentRoute === 'beneficiaries');
  // Receipt routes remain deep-linkable, but their UI lives in the shared modal.
  const receiptOverlayRoute = currentRoute === 'verify' || currentRoute === 'payment_details';
  const transactionRoute = ['guest','guestwh','travel'].includes(currentRoute);
  const loginOverlay = currentRoute === 'taxpayer_login';
  const taxpayerSession = Boolean(verifiedApplicationUser || previewAccount ||
    (sampleJourneysEnabled && ['TAXPAYER_INDIVIDUAL','TAXPAYER_CORPORATE','WITHHOLDING_AGENT'].includes(userRole)));
  // All public information routes share ONE unified public navigation shell for guests and signed-in visitors.
  const publicInformationRoute = receiptOverlayRoute || ['home-2','incident','user_guide','guidance','glossary','head_catalogue'].includes(currentRoute) ||
    loginOverlay || privateSampleGate;
  // A guest draft deep link retains its existing responsive shell and sign-in gate.
  // All account-only routes use the same approved taxpayer shell and sidebar.
  const taxpayerReference = !receiptOverlayRoute && ((privateTaxpayerRoute && !privateSampleGate) ||
    currentRoute === 'secure_workspace');
  const showActivitySections = taxpayerSession && !privateSampleGate && activityRoutes.has(currentRoute);

  // A browser-only preview identity and a real Supabase account cannot coexist.
  useEffect(() => {
    if (verifiedApplicationUser && previewAccount) clearPreviewAccount();
  }, [verifiedApplicationUser?.id, previewAccount?.id]);

  // SPA navigation should announce the new main region to keyboard users.
  useEffect(() => {
    const leavingLogin = priorCitizenRouteRef.current === 'taxpayer_login';
    if (priorCitizenRouteRef.current !== null && priorCitizenRouteRef.current !== currentRoute &&
        currentRoute !== 'taxpayer_login' && !leavingLogin) {
      mainContentRef.current?.focus({ preventScroll: true });
    }
    priorCitizenRouteRef.current = currentRoute;
  }, [currentRoute]);

  const renderActiveScreen = () => {
    const reportIntent=previewAccount&&currentRoute==='corrections'&&!verifiedApplicationUser?readReceivedPaymentCaseIntent():null;
    if(reportIntent?.caseKind==='UNSOLICITED_PAYMENT_REPORT'&&previewAccount)return <PreviewReceivedPaymentReport key={previewAccount.id+reportIntent.eventId} profileId={previewAccount.id} intent={reportIntent} language={language} onExit={()=>navigate('account_notifications')}/>;
    if(previewAccount&&currentRoute==='account_notifications'&&!verifiedApplicationUser){
      return <NotificationsView />;
    }
    // Fictional user1 has a unified read-only story across all taxpayer views.
    // Only public demoUser=user1, never a signed-in account or financial backend.
    if ((sampleJourneysEnabled || previewAccount) && demoUser?.id === 'user1' && !verifiedApplicationUser && (currentRoute !== 'account_profile' || !previewAccount) && user1DemoRoutes.includes(currentRoute)) {
      return <User1DemoExperience route={currentRoute} activityTabs={showActivitySections} onResumePaymentDraft={resumeDashboardPayment} />;
    }
    switch (currentRoute) {
      // Public Screens
      case 'home-2':
      case 'taxpayer_login':
        return <PublicLanding />;
      case 'user_guide':
      case 'guidance': // Legacy help bookmarks use the maintained user guide.
        return <PublicUserGuide />;
      case 'secure_workspace':
        return <SecureWorkspace />;
      case 'head_catalogue':
        return <HeadCatalogue />;
      case 'guest':
        return <GuestPayment isWithholdingMode={false} />;
      case 'guestwh':
        return <GuestPayment isWithholdingMode={true} />;
      case 'travel':
        return <TravelTax />;
      case 'verify':
        return <PublicLanding />; // Existing receipt modal.
      case 'incident':
        return <PublicReport />;

      // Taxpayer Screens
      case 'taxpayer_home':
        return <TaxpayerDashboard onResumePaymentDraft={resumeDashboardPayment} />;
      case 'dashboard':
        return <TaxpayerDashboard onResumePaymentDraft={resumeDashboardPayment} />;
      case 'history':
        return <PaymentHistory activityTabs={showActivitySections} />;
      case 'payment_details':
        return <PublicLanding />; // Receipt content opens over the public shell.
      case 'ledger':
        return <TaxLedger />;
      case 'journey':
        return <TaxJourney activityTabs={showActivitySections} />;
      case 'certificates':
        return <CertificatesView activityTabs={showActivitySections} />;
      case 'corrections':
        // An authenticated account can submit an RLS-owned, non-financial
        // correction inquiry without a TIN binding. Fictional previews keep
        // their separate, local-only correction journey.
        return verifiedApplicationUser
          ? <CorrectionInquiries authenticatedUserId={verifiedApplicationUser.id} language={language} />
          : <CorrectionRequests activityTabs={showActivitySections} />;
      case 'notifications':
        return <NotificationsView />;
      case 'payment_notifications':
        // Public only for opaque browser-session simulated payment events.
        // Never open account-scoped notifications through this route.
        return verifiedApplicationUser ? <AccountCenter page="notifications" /> : <NotificationsView />;
      case 'account_notifications':
        return <AccountCenter page="notifications" />;
      case 'account_profile':
        return previewAccount && !verifiedApplicationUser ? <UnifiedTaxpayerProfilePage /> : <AccountCenter page="profile" />;
      case 'beneficiaries':
        return <Beneficiaries />;
      case 'services':
        return <PaymentServicesPage />;

      // Knowledge & Guidance
      case 'glossary':
        return <GlossaryView />;

      default:
        return <PublicLanding />;
    }
  };

  const homeShell = resolveHomeShellVariant({
    currentRoute,
    loginOverlay,
    receiptOverlayRoute,
    privateSampleGate,
  });
  const home2Shell = homeShell === 'home-2';
  const unifiedPublicSupportingShell = !home2Shell && publicInformationRoute;
  const mainRegion = (
    <main ref={mainContentRef} id="main-content" tabIndex={-1} className={`flex-1 ${publicInformationRoute ? 'public-information-main' : 'max-w-7xl'} w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8${transactionRoute ? ' citizen-main--transaction' : ''}${currentRoute === 'incident' ? ' public-information-main--report' : ''}`}>
      {privateSampleGate ? (
        <>
          {/* A protected deep link never reveals account data to signed-out visitors.
              Render only the approved public shell while the shared login dialog
              handles access, recovery, and close. */}
          {checkingIdentity && <p role="status">
            {language === 'bn' ? 'আপনার সেশন যাচাই করা হচ্ছে…' : 'Checking your session…'}
          </p>}
          {sampleJourneysEnabled && !checkingIdentity && currentRoute !== 'beneficiaries' && (
            <nav aria-label="Local taxpayer UI review" className="mx-auto mt-4 flex max-w-[1100px] flex-wrap gap-2">
              <button type="button" className="min-h-11 rounded-lg border border-taxpay-primary px-4 py-2 text-sm font-semibold text-taxpay-primary"
                onClick={() => { setUserRole('TAXPAYER_INDIVIDUAL'); navigate('taxpayer_home'); }}>
                {language === 'bn' ? 'করদাতা ওয়ার্কস্পেস দেখুন' : 'Explore taxpayer workspace'}
              </button>
              <a className="inline-flex min-h-11 items-center rounded-lg border border-taxpay-border px-4 py-2 text-sm text-taxpay-primary"
                href={language === 'bn' ? '?action=taxpayer_home&demoUser=user1&lang=bn' : '?action=taxpayer_home&demoUser=user1'}>
                {language === 'bn' ? 'ইন্টারঅ্যাকটিভ ড্যাশবোর্ড দেখুন' : 'Explore interactive dashboard'}
              </a>
              <button type="button" className="min-h-11 rounded-lg border border-taxpay-border px-4 py-2 text-sm text-taxpay-primary"
                onClick={() => navigate('taxpayer_login')}>
                {language === 'bn' ? 'টিআইএন দিয়ে নমুনা অ্যাকাউন্ট দেখুন' : 'Use TIN (sample account)'}
              </button>
            </nav>
          )}
          <PublicLanding />
        </>
      ) : <>
        <React.Suspense key={home2Shell ? 'home2-shell' : 'app-shell'} fallback={<p role="status">{language === 'bn' ? 'পেজ লোড হচ্ছে…' : 'Loading page…'}</p>}>
          <ErrorBoundary
            key={currentRoute === 'secure_workspace' ? 'secure_workspace' : `${currentRoute}:${previewAccount?.id ?? verifiedApplicationUser?.id ?? 'guest'}`}
            language={language}
            testId={currentRoute === 'history' ? 'history-route-recovery' : 'route-error-recovery'}
            title={currentRoute === 'history'
              ? (language === 'bn' ? 'লেনদেনের ইতিহাস লোড করা যাচ্ছে না' : 'Could not load transaction history')
              : undefined}
            description={currentRoute === 'history'
              ? (language === 'bn'
                ? 'পেমেন্টের তথ্য পরিবর্তন করা হয়নি। পুনরায় চেষ্টা করুন অথবা সংক্ষিপ্ত বিবরণে ফিরে যান।'
                : 'Your payment records have not been changed. Retry loading or return to Overview.')
              : undefined}
            backLabel={taxpayerSession
              ? (language === 'bn' ? 'সংক্ষিপ্ত বিবরণে ফিরুন' : 'Back to Overview')
              : (language === 'bn' ? 'হোমে ফিরুন' : 'Back to Home')}
            onBack={() => navigate(taxpayerSession ? 'taxpayer_home' : 'home-2')}
          >
            {renderActiveScreen()}
          </ErrorBoundary>
        </React.Suspense>
      </>}
    </main>
  );
  return (
    <div lang={language} className={`taxpay-citizen-shell${home2Shell ? ' home2-import-shell' : ''}${unifiedPublicSupportingShell ? ' public-unified-shell' : ''} min-h-screen flex flex-col font-sans${taxpayerReference ? " taxpay-taxpayer-reference" : ""}${taxpayerReference && !privateSampleGate && (verifiedApplicationUser || previewAccount) ? " taxpay-authenticated-content" : ""}${transactionRoute ? " taxpay-taxpayer-flow" : ""}${!taxpayerReference && !unifiedPublicSupportingShell ? " taxpay-public-mobile-shell" : ""}`}>
      {unifiedPublicSupportingShell ? (
        <React.Suspense fallback={<p role="status">{language === 'bn' ? 'পেজ লোড হচ্ছে…' : 'Loading page…'}</p>}>
          <PublicUnifiedChrome>{mainRegion}</PublicUnifiedChrome>
        </React.Suspense>
      ) : (
        <React.Suspense fallback={<p role="status">{language === 'bn' ? 'পেজ লোড হচ্ছে…' : 'Loading page…'}</p>}>
          {/* Commit the route and its navigation together. A lazy shell must not expose
              actionable route content before the matching desktop/mobile menu exists. */}
          {!home2Shell && <CitizenNavigation />}
          {taxpayerReference && !transactionRoute && <TaxpayerReferenceRail />}
          {mainRegion}
          {!home2Shell && (!taxpayerReference || currentRoute === 'secure_workspace') && <React.Suspense fallback={null}><CitizenFooter /></React.Suspense>}
        </React.Suspense>
      )}
      {receiptOverlayRoute && <React.Suspense fallback={<p role="status">{language === 'bn' ? 'রসিদ লোড হচ্ছে…' : 'Loading receipt…'}</p>}>{currentRoute === 'verify'
        ? <PublicServiceModal service="status" onClose={() => navigate('home-2')} />
        : <TaxPayModal title={language === 'bn' ? 'পেমেন্ট রসিদের বিবরণ' : 'Payment receipt details'}
            service="status" className="receipt-modal" footer={<></>}
            onClose={() => navigate(receiptModalCloseRoute(routeParams.returnTo, taxpayerSession))}>
            <PaymentDetailView embedded onClose={() => navigate(receiptModalCloseRoute(routeParams.returnTo, taxpayerSession))} />
          </TaxPayModal>}</React.Suspense>}
      {isPaymentServiceChoiceOpen && <React.Suspense fallback={<p role="status">{language === 'bn' ? 'পেমেন্ট সেবা লোড হচ্ছে…' : 'Loading payment service…'}</p>}>
        <PaymentServiceChoiceDialog initialService={paymentServiceInitialSelection} initialDraft={dashboardPaymentDraft} initialReuse={paymentReuse} unifiedEntryRequested={unifiedPaymentEntryRequested} />
      </React.Suspense>}
      {(previewAccount || (verifiedApplicationUser && import.meta.env.VITE_ACCOUNT_RECEIVED_NOTICES_ENABLED === 'true')) &&
        <SilentErrorBoundary key={previewAccount?.id ?? verifiedApplicationUser?.id ?? 'received-popup'}>
          <React.Suspense fallback={null}><ReceivedPaymentNoticePopup /></React.Suspense>
        </SilentErrorBoundary>}
      {loginOverlay && <React.Suspense fallback={<p role="status">{language === 'bn' ? 'লগইন লোড হচ্ছে…' : 'Loading login…'}</p>}><TaxpayerLoginDialog onClose={() => navigate('home-2')} /></React.Suspense>}
      {signedOutPrivateLogin && <React.Suspense fallback={<p role="status">{language === 'bn' ? 'লগইন লোড হচ্ছে…' : 'Loading login…'}</p>}><TaxpayerLoginDialog
        onSuccess={() => navigate(signInReturnRoute)}
        onClose={() => navigate('home-2')}
      /></React.Suspense>}
    </div>
  );
};

export default function App() {
  return (
    <AccountIdentityProvider>
      <TaxStateProvider>
        <MainRouter />
      </TaxStateProvider>
    </AccountIdentityProvider>
  );
}
