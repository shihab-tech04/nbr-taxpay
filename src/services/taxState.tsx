import React, { createContext, useContext, useState, useEffect, useLayoutEffect, useRef } from 'react';
import { Language, UserRole } from '../types/tax';
import { getDemoUser, type DemoUser } from '../data/demoUsers';
import type { PaymentReuse } from './paymentReuse';
import { useAccountIdentity } from './accountIdentity';
import {
  readBrowserLanguage,
  saveBrowserLanguage,
  saveAccountViewPreference,
  validSavedLanguage,
} from './accountViewPreferences';
import { recordAccountActivity } from './accountActivity';
import {
  activePreviewSession,
  signInPreviewProfile,
  clearPreviewSession,
  savePreviewSetting,
  flushPreviewSettings,
  pendingPreviewLanguage,
} from './previewAccountSession';
import {
  normalizeRouteLocation,
  publicDemoReceiptId,
  receiptReturnRoute,
  routeContextFromUrl,
  sanitizeHistoryState,
  sanitizeRouteParams,
  standardNavigationRoute,
  validRoute,
  writeRouteContext,
} from './routeContract';
import { INITIAL_RECEIPTS } from '../data/mockData';
import type {
  BannerPaymentService,
  BeneficiarySavePrefill,
  PaymentBeneficiaryPrefill,
  TaxStateContextType,
} from './tax-state/types';
import {
  SAMPLE_TAXPAYER_ROLES,
  historySampleRole,
  isOfflinePreviewRuntime,
  readOfflinePreviewId,
  resolveTaxpayerProfile,
  writeOfflinePreviewId,
} from './tax-state/helpers';
import { useTaxRecordsStore } from './tax-state/useTaxRecordsStore';

export type {
  BannerPaymentService,
  BeneficiarySavePrefill,
  PaymentBeneficiaryPrefill,
  TaxStateContextType,
};

const TaxStateContext = createContext<TaxStateContextType | undefined>(undefined);

// The synthetic full-workflow review is available to local developers only.
// A published build must never infer a taxpayer role from a query string or
// restored browser-history state, even when someone knows an old preview URL.
export const sampleJourneysEnabled = import.meta.env.DEV;
const permittedDemoUser = (value: unknown) => (sampleJourneysEnabled ? getDemoUser(value) : null);

// Only a server-issued preview capability can restore a published user session.
// Preserve browser-local compatibility in explicitly offline or unconfigured preview builds.
const storedPreviewAccount = () => getDemoUser(activePreviewSession()?.profileId ?? (isOfflinePreviewRuntime() ? readOfflinePreviewId() : null));

export const TaxStateProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user: accountUser, loading: checkingAccount } = useAccountIdentity();
  const [languagePreferenceError, setLanguagePreferenceError] = useState(false);
  const [isPaymentServiceChoiceOpen, setPaymentServiceChoiceOpenState] = useState(false);
  const [paymentServiceInitialSelection, setPaymentServiceInitialSelection] =
    useState<BannerPaymentService | null>(null);
  const [unifiedPaymentEntryRequested, setUnifiedPaymentEntryRequested] = useState(false);
  const [paymentBeneficiaryPrefill, setPaymentBeneficiaryPrefill] =
    useState<PaymentBeneficiaryPrefill | null>(null);
  const [pendingBeneficiarySave, setPendingBeneficiarySave] =
    useState<BeneficiarySavePrefill | null>(null);
  const [paymentReuse, setPaymentReuse] = useState<PaymentReuse | null>(null);
  const [isParityModalOpen, setIsParityModalOpen] = useState<boolean>(false);

  const [currentRoute, setCurrentRoute] = useState<string>(() => {
    const action = new URLSearchParams(window.location.search).get('action');
    return validRoute(action);
  });
  const [routeParams, setRouteParams] = useState<Record<string, any>>(() => {
    const search = new URLSearchParams(window.location.search);
    return routeContextFromUrl(validRoute(search.get('action')), search);
  });
  const [language, setLanguage] = useState<Language>(() =>
    new URLSearchParams(window.location.search).get('lang') === 'bn' ? 'bn' : 'en',
  );
  const [previewAccount, setPreviewAccount] = useState<DemoUser | null>(storedPreviewAccount);
  const [legacyDemoUser, setLegacyDemoUser] = useState<DemoUser | null>(() =>
    permittedDemoUser(new URLSearchParams(window.location.search).get('demoUser')),
  );
  const demoUser = previewAccount ?? legacyDemoUser;
  const demoUserRef = useRef(legacyDemoUser);

  const [userRole, setUserRoleState] = useState<UserRole>(() => {
    const search = new URLSearchParams(window.location.search);
    return (
      storedPreviewAccount()?.role ??
      permittedDemoUser(search.get('demoUser'))?.role ??
      (sampleJourneysEnabled
        ? historySampleRole(validRoute(search.get('action')), window.history.state)
        : null) ??
      'GUEST'
    );
  });
  const userRoleRef = useRef(userRole);
  const setUserRole = (role: UserRole) => {
    userRoleRef.current = role;
    setUserRoleState(role);
  };

  const recordsStore = useTaxRecordsStore(userRole);
  const taxpayerProfile = resolveTaxpayerProfile(userRole, demoUser);

  useLayoutEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  useLayoutEffect(() => {
    const normalized = normalizeRouteLocation(
      window.location.pathname,
      window.location.search,
      window.location.hash,
    );
    const effectiveSearch = new URLSearchParams(
      normalized.nextUrl
        ? new URL(normalized.nextUrl, window.location.origin).search
        : window.location.search,
    );
    const rawParams =
      window.history.state?.taxpayRoute === normalized.route
        ? (window.history.state.taxpayParams ??
          routeContextFromUrl(normalized.route, effectiveSearch))
        : routeContextFromUrl(normalized.route, effectiveSearch);
    const sanitized = sanitizeHistoryState(window.history.state, normalized.route, rawParams, {
      dropSampleRole: Boolean(normalized.nextUrl),
    });
    if (!normalized.nextUrl && !sanitized.changed) return;
    window.history.replaceState(
      sanitized.state,
      '',
      normalized.nextUrl ??
        `${window.location.pathname}${window.location.search}${window.location.hash}`,
    );
  }, []);

  const applyLanguage = (lang: Language) => {
    setLanguage(lang);
    const next = new URL(window.location.href);
    if (lang === 'bn') next.searchParams.set('lang', 'bn');
    else next.searchParams.delete('lang');
    window.history.replaceState(window.history.state, '', next);
  };

  useEffect(() => {
    if (checkingAccount) return;
    const saved = accountUser
      ? validSavedLanguage(accountUser.user_metadata?.taxpay_language)
      : previewAccount
        ? activePreviewSession()?.language ?? readBrowserLanguage(previewAccount.id)
        : null;
    const fallback =
      new URLSearchParams(window.location.search).get('lang') === 'bn' ? 'bn' : 'en';
    const pending = !accountUser && previewAccount ? pendingPreviewLanguage() : null;
    applyLanguage(pending ?? saved ?? fallback);
    setLanguagePreferenceError(false);
    if (pending)
      void savePreviewSetting('language', pending).catch(() => setLanguagePreferenceError(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checkingAccount, accountUser?.id, previewAccount?.id]);

  const updateLanguage = (lang: Language) => {
    const changed = language !== lang;
    applyLanguage(lang);
    setLanguagePreferenceError(false);
    if (accountUser?.id) {
      void saveAccountViewPreference(accountUser.id,'taxpay_language',lang)
        .then(() => {
          if (changed)
            void recordAccountActivity(accountUser.id,'LANGUAGE_CHANGED',lang).catch(
              () => undefined,
            );
        })
        .catch(() => setLanguagePreferenceError(true));
    } else if (previewAccount) {
      saveBrowserLanguage(previewAccount.id, lang);
      if (activePreviewSession()) {
        void savePreviewSetting('language', lang).catch(() => setLanguagePreferenceError(true));
      }
    }
  };

  const setPaymentServiceChoiceOpen = (open: boolean) => {
    if (!open) {
      setUnifiedPaymentEntryRequested(false);
      setPaymentServiceInitialSelection(null);
      setPaymentBeneficiaryPrefill(null);
      setPaymentReuse(null);
    }
    setPaymentServiceChoiceOpenState(open);
  };

  const openPaymentServiceChoice = (service?: BannerPaymentService) => {
    setUnifiedPaymentEntryRequested(false);
    setPaymentBeneficiaryPrefill(null);
    setPaymentReuse(null);
    setPaymentServiceInitialSelection(service ?? null);
    setPaymentServiceChoiceOpenState(true);
  };

  const openAllTaxPayments = () => {
    setPaymentBeneficiaryPrefill(null);
    setPaymentReuse(null);
    setPaymentServiceInitialSelection(null);
    setUnifiedPaymentEntryRequested(true);
    setPaymentServiceChoiceOpenState(true);
  };

  const startPaymentReuse = (copy: PaymentReuse) => {
    const signedInOwner = accountUser?.id === copy.ownerUid;
    const previewOwner =
      !accountUser &&
      previewAccount?.id === copy.ownerUid &&
      activePreviewSession()?.profileId === copy.ownerUid;
    if (!signedInOwner && !previewOwner) return;
    setPaymentBeneficiaryPrefill(null);
    setPaymentServiceInitialSelection(null);
    setUnifiedPaymentEntryRequested(false);
    setPaymentReuse(copy);
    setPaymentServiceChoiceOpenState(true);
  };

  const navigate = (requestedRoute: string, params: Record<string, any> = {}) => {
    setPaymentServiceChoiceOpen(false);
    const route = standardNavigationRoute(requestedRoute);
    const cleanParams = sanitizeRouteParams(params);
    if (route !== 'beneficiaries') setPendingBeneficiarySave(null);
    if (accountUser?.id && route !== currentRoute && route !== 'taxpayer_login')
      void recordAccountActivity(accountUser.id,'PAGE_OPENED',route).catch(() => undefined);
    setCurrentRoute(route);
    setRouteParams(cleanParams);
    const next = new URL(window.location.href);
    next.searchParams.set('action', route);
    writeRouteContext(route, cleanParams, next.searchParams);
    if (route === 'secure_workspace' || route === 'taxpayer_login' || route === 'home-2') {
      next.searchParams.delete('demoUser');
      if (legacyDemoUser) {
        setLegacyDemoUser(null);
        demoUserRef.current = null;
        if (!previewAccount) setUserRole('GUEST');
      }
      if (route === 'secure_workspace' && previewAccount) {
        clearPreviewSession();
        setPreviewAccount(null);
        setUserRole('GUEST');
      }
    }
    const sampleRole =
      sampleJourneysEnabled &&
      !previewAccount &&
      SAMPLE_TAXPAYER_ROLES.includes(userRoleRef.current) &&
      route !== 'home-2' &&
      route !== 'taxpayer_login' &&
      route !== 'secure_workspace'
        ? { taxpaySampleRole: userRoleRef.current }
        : {};
    const historyEntry = { taxpayRoute: route, taxpayParams: cleanParams, ...sampleRole };
    if (next.href !== window.location.href) window.history.pushState(historyEntry, '', next);
    else if (
      window.history.state?.taxpayRoute !== route ||
      window.history.state?.taxpaySampleRole !== sampleRole.taxpaySampleRole
    )
      window.history.replaceState(historyEntry, '', next);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const startBeneficiarySave = (request: BeneficiarySavePrefill) => {
    if (!accountUser?.id || accountUser.id !== request.ownerUid || !/^\d{12}$/.test(request.tin))
      return;
    setPendingBeneficiarySave({
      ownerUid: request.ownerUid,
      tin: request.tin,
      name: request.name.trim().slice(0, 160),
    });
    navigate('beneficiaries');
  };
  const clearPendingBeneficiarySave = () => setPendingBeneficiarySave(null);

  useEffect(() => {
    const onPopState = (event: PopStateEvent) => {
      const normalized = normalizeRouteLocation(
        window.location.pathname,
        window.location.search,
        window.location.hash,
      );
      const search = new URLSearchParams(
        normalized.nextUrl
          ? new URL(normalized.nextUrl, window.location.origin).search
          : window.location.search,
      );
      const route = normalized.route;
      const restoredParams =
        event.state?.taxpayRoute === route
          ? sanitizeRouteParams(event.state.taxpayParams ?? routeContextFromUrl(route, search))
          : routeContextFromUrl(route, search);
      const sanitized = sanitizeHistoryState(event.state, route, restoredParams, {
        dropSampleRole: Boolean(normalized.nextUrl),
      });
      if (normalized.nextUrl || sanitized.changed) {
        window.history.replaceState(
          sanitized.state,
          '',
          normalized.nextUrl ??
            `${window.location.pathname}${window.location.search}${window.location.hash}`,
        );
      }
      setCurrentRoute(route);
      setRouteParams(restoredParams);
      if (search.has('lang') || (!accountUser && !previewAccount)) {
        setLanguage(search.get('lang') === 'bn' ? 'bn' : 'en');
      }
      const previousDemo = permittedDemoUser(search.get('demoUser'));
      const leavingDemo = Boolean(demoUserRef.current && !previousDemo);
      demoUserRef.current = previousDemo;
      setLegacyDemoUser(previousDemo);
      const restoredSampleRole = sampleJourneysEnabled
        ? historySampleRole(route, sanitized.state)
        : null;
      if (previewAccount) setUserRole(previewAccount.role);
      else if (previousDemo) setUserRole(previousDemo.role);
      else if (restoredSampleRole) setUserRole(restoredSampleRole);
      else if (leavingDemo || SAMPLE_TAXPAYER_ROLES.includes(userRoleRef.current))
        setUserRole('GUEST');
      window.scrollTo({ top: 0, behavior: 'instant' });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [accountUser, previewAccount]);

  const loginPreviewAccount = async (
    userId: string,
    password: string,
    options?: { preserveRoute?: boolean },
  ): Promise<boolean> => {
    const selected = getDemoUser(userId.trim().toLowerCase());
    if (!selected || password !== selected.id) return false;
    const offline = isOfflinePreviewRuntime();
    const profile = offline ? null : await signInPreviewProfile(selected.id, password);
    if (!offline && !profile) return false;
    if (offline) {
      writeOfflinePreviewId(selected.id);
      const savedBrowserLanguage = readBrowserLanguage(selected.id);
      if (savedBrowserLanguage) applyLanguage(savedBrowserLanguage);
    }
    setPreviewAccount(selected);
    if (profile) applyLanguage(profile.language);
    setLegacyDemoUser(null);
    demoUserRef.current = null;
    setUserRole(selected.role);
    const next = new URL(window.location.href);
    next.searchParams.delete('demoUser');
    window.history.replaceState(window.history.state, '', next);
    if (!options?.preserveRoute) navigate('taxpayer_home');
    return true;
  };

  const clearPreviewAccount = (): void => {
    clearPreviewSession();
    setPreviewAccount(null);
    setLegacyDemoUser(null);
    demoUserRef.current = null;
    setUserRole('GUEST');
  };

  const logoutPreviewAccount = async (): Promise<void> => {
    if (!isOfflinePreviewRuntime() && activePreviewSession()) await flushPreviewSettings();
    clearPreviewAccount();
    navigate('home-2');
  };

  const selectReceipt = (id: string | null) => {
    if (!id || !recordsStore.receipts.some((receipt) => receipt.id === id)) return;
    const demoReceipt = INITIAL_RECEIPTS.some((receipt) => receipt.id === id)
      ? publicDemoReceiptId(id)
      : null;
    navigate('payment_details', {
      returnTo: receiptReturnRoute(currentRoute),
      receiptId: id,
      ...(demoReceipt ? { demoReceipt } : {}),
    });
  };

  const receiptId =
    currentRoute === 'payment_details'
      ? publicDemoReceiptId(routeParams.demoReceipt) || routeParams.receiptId
      : null;
  const selectedReceipt =
    typeof receiptId === 'string'
      ? recordsStore.receipts.find((receipt) => receipt.id === receiptId) || null
      : null;

  return (
    <TaxStateContext.Provider
      value={{
        currentRoute,
        isPaymentServiceChoiceOpen,
        setPaymentServiceChoiceOpen,
        paymentServiceInitialSelection,
        openPaymentServiceChoice,
        openAllTaxPayments,
        unifiedPaymentEntryRequested,
        paymentBeneficiaryPrefill,
        setPaymentBeneficiaryPrefill,
        pendingBeneficiarySave,
        startBeneficiarySave,
        clearPendingBeneficiarySave,
        paymentReuse,
        startPaymentReuse,
        demoUser,
        previewAccount,
        loginPreviewAccount,
        clearPreviewAccount,
        logoutPreviewAccount,
        routeParams,
        navigate,
        language,
        setLanguage: updateLanguage,
        userRole,
        setUserRole,
        taxpayerProfile,
        selectedReceipt,
        selectReceipt,
        isParityModalOpen,
        setIsParityModalOpen,
        ...recordsStore,
      }}
    >
      {languagePreferenceError && (
        <div role="alert" className="mx-auto flex w-full flex-wrap items-center justify-between gap-2 bg-red-50 px-4 py-2 text-sm text-red-700">
          <span>
            {language === 'bn'
              ? 'আপনার ভাষা পরিবর্তনটি অ্যাকাউন্টে সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।'
              : 'Your language preference could not be saved to this account. Please retry.'}
          </span>
          <button
            type="button"
            onClick={() => updateLanguage(language)}
            className="inline-flex min-h-9 items-center rounded-md border border-red-300 bg-white px-3 text-sm font-semibold text-red-700 hover:bg-red-100"
          >
            {language === 'bn' ? 'আবার চেষ্টা করুন' : 'Retry'}
          </button>
        </div>
      )}
      {children}
    </TaxStateContext.Provider>
  );
};

export const useTaxState = (): TaxStateContextType => {
  const context = useContext(TaxStateContext);
  if (!context) {
    throw new Error('useTaxState must be used within a TaxStateProvider');
  }
  return context;
};
