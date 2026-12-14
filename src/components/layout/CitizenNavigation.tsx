import {useCorrectionNotices} from '../../services/previewCorrections';
import React, { useEffect, useRef, useState } from 'react';
import { Activity, Bell, BookOpen, CircleHelp, CreditCard, FileCheck2, Globe2, Home, List, LogOut, Menu, Plus, Receipt, RotateCcw, Route, Settings2, ShieldAlert, UserRound, UsersRound, X } from 'lucide-react';
import { useTaxState } from '../../services/taxState';
import { useAccountIdentity, signOutApplicationAccount } from '../../services/accountIdentity';
import { canonicalHomeUrl } from '../../services/routeContract';
import { UserRole } from '../../types/tax';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { Home2HeaderBar, PublicBrandLockup } from './PublicShellShared';
import { copy as home2Copy } from '../screens/home2/i18n';
import {
  DESKTOP_NOTIFICATION_ROUTES,
  MOBILE_TAXPAYER_PILL_TABS,
  isDrawerRouteActive,
  isMobileDockSlotActive,
} from './taxpayerNavContract';
import {
  createInitialMobileNavScrollState,
  resolveCompactHomeAction,
  stepMobileNavScrollState,
} from './mobileNavScrollState';

const GiftTaxServiceModal = React.lazy(() => import('../screens/GiftTaxEntryModal').then(module => ({default: module.GiftTaxEntryModal})));

const MOBILE_NAV_ICON_SIZE = 20;
const MOBILE_NAV_ICON_STROKE = 2;

type CitizenAction = { route: string; en: string; bn: string; category?: string };
const guestLinks: CitizenAction[] = [
  { route: 'home-2', en: 'Home', bn: 'মূল পাতা' },
  { route: 'verify', en: 'Payment status', bn: 'পেমেন্টের অবস্থা' },
  { route: 'user_guide', category:'security', en: 'Help', bn: 'সহায়তা' }
];
const taxpayerLinks: CitizenAction[] = [
  { route: 'taxpayer_home', en: 'Overview', bn: 'সংক্ষিপ্ত বিবরণ' },
  { route: 'history', en: 'Activity', bn: 'লেনদেন' },
  { route: 'ledger', en: 'Tax ledger', bn: 'কর লেজার' }
];
const taxpayerMenuLinks: CitizenAction[] = [
  ...taxpayerLinks,
  { route: 'certificates', en: 'Tax credit certificates', bn: 'কর ক্রেডিট সনদপত্র' },
  { route: 'account_notifications', en: 'Notifications', bn: 'বিজ্ঞপ্তি' }
];
const serviceLinks: CitizenAction[] = [
  { route: 'services', en: 'Payment services', bn: 'কর পরিশোধ সেবা' },
  { route: 'journey', en: 'Tax journey', bn: 'কর যাত্রা' }
];
const accountLinks: CitizenAction[] = [
  { route: 'beneficiaries', en: 'Beneficiaries', bn: 'উপকারভোগী' },
  { route: 'account_profile', en: 'Profile', bn: 'প্রোফাইল' },
  { route: 'account_settings', en: 'Profile settings', bn: 'প্রোফাইল সেটিংস' }
];
const guestServiceLinks: CitizenAction[] = [
  { route:'incident',en:'Security reporting',bn:'নিরাপত্তা অভিযোগ' },
  { route:'head_catalogue',en:'Payment head catalogue',bn:'কর খাতের তালিকা' }
];
const transactionRoutes = new Set(['guest', 'guestwh', 'travel']);
const taxpayerRoles: UserRole[] = ['TAXPAYER_INDIVIDUAL', 'TAXPAYER_CORPORATE', 'WITHHOLDING_AGENT'];

export function CitizenNavigation() {
  const { currentRoute, routeParams, navigate, language, setLanguage, userRole, setUserRole, demoUser, previewAccount, logoutPreviewAccount, isPaymentServiceChoiceOpen, setPaymentServiceChoiceOpen, openPaymentServiceChoice, openAllTaxPayments } = useTaxState();
  const correctionNotices=useCorrectionNotices(previewAccount?.id??null);
  const { user: applicationUser } = useAccountIdentity();
  const [signOutError, setSignOutError] = useState('');
  const [signingOut, setSigningOut] = useState(false);
  const logOut = async () => {
    if (previewAccount && !applicationUser) {
      setSignOutError('');setSigningOut(true);
      try{
        await logoutPreviewAccount();
        setMenuOpen(false);
      }catch{
        setSignOutError(language==='bn'
          ?'আপনার ভাষা বা তালিকার পরিবর্তন সংরক্ষিত হয়নি। আবার লগআউট করার চেষ্টা করুন।'
          :'Your language or list changes could not be saved. Retry logging out.');
      }finally{setSigningOut(false);}
      return;
    }
    if (!applicationUser && !previewAccount && (demoUser || taxpayerRoles.includes(userRole))) {
      setMenuOpen(false);
      setUserRole('GUEST');
      navigate('home-2');
      return;
    }
    setSignOutError('');
    setSigningOut(true);
    try {
      const result = await signOutApplicationAccount();
      if (!result.ok) throw new Error(result.error);
      setMenuOpen(false);
      setUserRole('GUEST');
      // A full public reload discards any account-scoped in-memory state and closed-dialog remnants.
      window.location.assign(canonicalHomeUrl(import.meta.env.BASE_URL, language));
    } catch { setSignOutError(language === 'bn' ? 'লগআউট ব্যর্থ হয়েছে। আবার চেষ্টা করুন।' : 'Log out failed. Please retry.'); }
    finally { setSigningOut(false); }
  };
  // An application session is sufficient for account navigation, not for tax-credit entitlement.
  // A signed-in browser-local sample account keeps taxpayer navigation, while
  // the verified application identity remains the only source of API permissions.
  const isTaxpayer = Boolean(applicationUser || previewAccount) || (import.meta.env.DEV && taxpayerRoles.includes(userRole));
  // A guest must never be sent to the protected taxpayer account inbox.
  // The separate public route reads only SQL events for this browser session.
  // Notifications belong to a signed-in account. Browser-only payment records
  // remain available through payment-status and receipt flows, not a guest bell.
  const notificationRoute = 'account_notifications';
  const inTransaction = transactionRoutes.has(currentRoute);
  const home = isTaxpayer ? 'taxpayer_home' : 'home-2';
  const links = isTaxpayer ? taxpayerLinks : guestLinks;
  const [scrollCompact, setCompact] = useState(false);
  const compact = scrollCompact;
  const [menuOpen, setMenuOpen] = useState(false);
  const [payPopoverOpen, setPayPopoverOpen] = useState(false);
  const [giftTaxOpen, setGiftTaxOpen] = useState(false);
  const [leavePaymentConfirmOpen, setLeavePaymentConfirmOpen] = useState(false);
  const payPopoverRef = useRef<HTMLDivElement>(null);
  const payButtonRef = useRef<HTMLButtonElement>(null);
  const bottomNavRef = useRef<HTMLElement>(null);
  const scrollStateRef = useRef(createInitialMobileNavScrollState(0));
  const menuOpenRef = useRef(false);
  const payPopoverOpenRef = useRef(false);
  const [inputFocused, setInputFocused] = useState(false);
  const inputFocusedRef = useRef(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const bn = language === 'bn';
  const unreadCount = correctionNotices.unreadCount ?? 0;
  const label = (item: CitizenAction) => bn ? item.bn : item.en;

  useEffect(() => {
    menuOpenRef.current = menuOpen;
  }, [menuOpen]);

  useEffect(() => {
    payPopoverOpenRef.current = payPopoverOpen;
  }, [payPopoverOpen]);

  // Keep taxpayer Pay mounted behind the modal; preserve the approved guest
  // navigation rule, which hides its floating Pay action while the modal is open.
  // Guest floating Pay is hidden by actual focused-input CSS, not an async
  // focus flag that can stay stale when the separate Help panel unmounts.
  // The approved signed-in keyboard and dialog rules remain unchanged.
  const showPay = !inTransaction
    && (!isTaxpayer || !inputFocused || isPaymentServiceChoiceOpen)
    && (isTaxpayer || !isPaymentServiceChoiceOpen);
  const go = (route: string, params: Record<string, string> = {}) => {
    setMenuOpen(false);
    setPayPopoverOpen(false);
    scrollStateRef.current = createInitialMobileNavScrollState(0);
    setCompact(false);
    navigate(route, params);
  };
  const handleCompactHome = () => {
    setPayPopoverOpen(false);
    scrollStateRef.current = createInitialMobileNavScrollState(0);
    setCompact(false);
    if (resolveCompactHomeAction(currentRoute) === 'scroll-top') {
      const prefersReduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: prefersReduced ? 'auto' : 'smooth' });
    } else {
      navigate('taxpayer_home');
    }
  };
  const openAccountIncomeTax = () => {
    if ((applicationUser || previewAccount) && currentRoute !== 'home-2') openAllTaxPayments();
    else openPaymentServiceChoice();
  };
  const openPay = () => {
    setMenuOpen(false);
    if (isTaxpayer) setPayPopoverOpen(open => !open);
    else setPaymentServiceChoiceOpen(true);
  };
  useEffect(() => {
    if (!payPopoverOpen) return;
    payPopoverRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
    const closeOutside = (event: PointerEvent) => {
      if (!payPopoverRef.current?.contains(event.target as Node) &&
          !payButtonRef.current?.contains(event.target as Node)) setPayPopoverOpen(false);
    };
    // Menu-local onKeyDown already implements Arrow/Home/End and wraps focus.
    // The document handles Escape only; a second global arrow handler would
    // move focus twice on the same bubbling event.
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setPayPopoverOpen(false);
      payButtonRef.current?.focus();
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [payPopoverOpen]);
  const goHome = () => {
    if (inTransaction) {
      setLeavePaymentConfirmOpen(true);
      return;
    }
    // Branding always returns to the public Homepage 2; Overview stays separate.
    go('home-2');
  };
  useEffect(() => {
    scrollStateRef.current = createInitialMobileNavScrollState(typeof window !== 'undefined' ? window.scrollY : 0);
    setCompact(false);
    setMenuOpen(false);
    setPayPopoverOpen(false);
    setLeavePaymentConfirmOpen(false);
  }, [currentRoute, userRole, isTaxpayer]);

  useEffect(() => {
    if (inTransaction) return;
    scrollStateRef.current = createInitialMobileNavScrollState(window.scrollY);
    const onScroll = () => {
      const next = stepMobileNavScrollState(scrollStateRef.current, {
        scrollY: window.scrollY,
        isDesktop: window.matchMedia('(min-width: 901px)').matches,
        disabled: inputFocusedRef.current || menuOpenRef.current,
        holdState: payPopoverOpenRef.current,
      });
      const prevCompact = scrollStateRef.current.compact;
      scrollStateRef.current = next;
      if (next.compact !== prevCompact) {
        setCompact(next.compact);
      }
    };
    const onResize = () => {
      if (window.innerWidth > 900) {
        scrollStateRef.current = createInitialMobileNavScrollState(window.scrollY);
        setCompact(false);
      }
    };
    const isInput = (element: EventTarget | null) => element instanceof HTMLElement &&
      Boolean(element.closest('input, textarea, select, [contenteditable="true"]'));
    const onFocusIn = (event: FocusEvent) => {
      const focused = isInput(event.target);
      inputFocusedRef.current = focused;
      if (focused) {
        scrollStateRef.current = createInitialMobileNavScrollState(window.scrollY);
        setCompact(false);
      }
      setInputFocused(focused);
    };
    const onFocusOut = () => window.requestAnimationFrame(() => {
      const focused = isInput(document.activeElement);
      inputFocusedRef.current = focused;
      setInputFocused(focused);
    });
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
    };
  }, [inTransaction, isTaxpayer]);

  const overlayOpen = menuOpen;
  useEffect(() => {
    if (!overlayOpen) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const dialog = dialogRef.current;
    dialog?.querySelector<HTMLButtonElement>('button')?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setMenuOpen(false); return; }
      if (event.key !== 'Tab' || !dialog) return;
      const buttons = [...dialog.querySelectorAll<HTMLElement>('button:not([disabled]), select:not([disabled])')];
      if (!buttons.length) return;
      if (event.shiftKey && document.activeElement === buttons[0]) {
        event.preventDefault(); buttons[buttons.length - 1].focus();
      } else if (!event.shiftKey && document.activeElement === buttons[buttons.length - 1]) {
        event.preventDefault(); buttons[0].focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = previousOverflow; previous?.focus(); };
  }, [overlayOpen]);

  useEffect(() => {
    const nav = bottomNavRef.current;
    const shell = (nav?.closest<HTMLElement>('.taxpay-taxpayer-reference:not(.taxpay-taxpayer-flow)')
      ?? document.querySelector<HTMLElement>('.taxpay-taxpayer-reference:not(.taxpay-taxpayer-flow)'));
    if (!shell || !isTaxpayer || inTransaction) {
      shell?.style.removeProperty('--taxpay-mobile-dock-clearance');
      return;
    }
    const updateClearance = () => {
      if (window.innerWidth > 900) {
        shell.style.removeProperty('--taxpay-mobile-dock-clearance');
        return;
      }
      if (!nav) {
        // Maintain steady bottom clearance while in scroll-down compact mode to prevent scroll jump.
        shell.style.setProperty('--taxpay-mobile-dock-clearance', '96px');
        return;
      }
      const height = Math.ceil(nav.getBoundingClientRect().height);
      if (height > 0) {
        shell.style.setProperty('--taxpay-mobile-dock-clearance', `${height + 34}px`);
      } else {
        shell.style.setProperty('--taxpay-mobile-dock-clearance', '96px');
      }
    };
    updateClearance();
    const observer = typeof ResizeObserver === 'function' && nav ? new ResizeObserver(updateClearance) : null;
    if (nav) observer?.observe(nav);
    window.addEventListener('resize', updateClearance);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', updateClearance);
    };
  }, [isTaxpayer, inTransaction, currentRoute, language, overlayOpen, isPaymentServiceChoiceOpen, compact]);

  const taxpayerActivityRoutes = new Set(['history', 'journey', 'corrections', 'verify']);
  const isCurrentAction = (item: CitizenAction) => {
    if (item.category && routeParams.category !== item.category) return false;
    if (currentRoute === item.route) return true;
    if (isTaxpayer && item.route === 'taxpayer_home' && currentRoute === 'dashboard') return true;
    if (isTaxpayer && item.route === 'history' && taxpayerActivityRoutes.has(currentRoute)) return true;
    return false;
  };
  const menuAction = (item: CitizenAction) => {
    const Icon = item.route === 'taxpayer_home' || item.route === 'home-2' ? Home
      : item.route === 'history' ? Activity : item.route === 'ledger' ? BookOpen
      : item.route === 'verify' ? Receipt : item.route === 'services' ? CreditCard
      : item.route === 'certificates' ? FileCheck2 : item.route === 'corrections' ? RotateCcw
      : item.route === 'journey' ? Route : item.route === 'account_notifications' ? Bell
      : item.route === 'account_profile' ? UserRound : item.route === 'account_settings' ? Settings2
      : item.route === 'beneficiaries' ? UsersRound
      : item.route === 'head_catalogue' ? List : item.route === 'incident' ? ShieldAlert : CircleHelp;
    return <button key={item.route+':'+(item.category??'')} type="button"
      onClick={() => go(item.route, item.category ? {category:item.category} : {})}
      aria-current={isDrawerRouteActive(item, currentRoute, routeParams, isTaxpayer) ? 'page' : undefined}
      className="citizen-dialog__link">
      <Icon size={19} strokeWidth={1.8} aria-hidden="true" />
      <span>{label(item)}</span>
    </button>;
  };
  const unifiedBrandButton = (
    <button
      type="button"
      onClick={goHome}
      data-testid="home2-header-brand"
      aria-label={bn ? 'সহজকর মূল পাতা' : 'Sohojkor home'}
      className="flex min-w-0 max-w-full shrink-0 items-center gap-2 max-[350px]:gap-[5px]"
    >
      <PublicBrandLockup variant="home2-mobile" />
    </button>
  );
  const mobileMenuLeadingAction = isTaxpayer ? (
    <button
      type="button"
      onClick={() => setMenuOpen(true)}
      aria-label={bn ? 'মেনু খুলুন' : 'Open menu'}
      aria-haspopup="dialog"
      aria-expanded={menuOpen}
      aria-current={isMobileDockSlotActive('more', currentRoute) ? 'page' : undefined}
      data-mobile-dock-more="true"
      className={`taxpayer-mobile-nav__header-btn${isMobileDockSlotActive('more', currentRoute) ? ' taxpayer-mobile-nav__header-btn--active' : ''}`}
    >
      <Menu size={MOBILE_NAV_ICON_SIZE} strokeWidth={MOBILE_NAV_ICON_STROKE} aria-hidden="true" />
    </button>
  ) : undefined;
  return (
    <>
      <a className="public-home-skip-link" href="#main-content">{bn ? 'মূল কনটেন্টে যান' : 'Skip to main content'}</a>
      {inTransaction ? (
        <header
          role="banner"
          data-testid="unified-top-nav"
          className="citizen-header citizen-header--unified home2-v2-type sticky top-0 z-30 border-b border-taxpay-border bg-white/95 text-taxpay-dark backdrop-blur-xl"
        >
          <div className="mx-auto flex min-h-[60px] w-full max-w-[1240px] items-center justify-between gap-3 px-4 py-2 sm:px-6">
            {unifiedBrandButton}
            <p className="text-right text-sm font-medium text-taxpay-muted">
              {bn ? 'পেমেন্টের ধাপ · নিচের নির্দেশনা অনুসরণ করুন' : 'Payment steps · follow the instructions below'}
            </p>
          </div>
        </header>
      ) : (
        <Home2HeaderBar
          variant="mobile"
          brand={unifiedBrandButton}
          leadingAction={mobileMenuLeadingAction}
          showProfileAction={!isTaxpayer}
          notificationBadgeStyle={isTaxpayer ? 'corner' : 'inline'}
          c={home2Copy[language]}
          signedIn={isTaxpayer}
          unreadNotificationCount={unreadCount}
          notificationsActive={DESKTOP_NOTIFICATION_ROUTES.has(currentRoute)}
          profileActive={currentRoute === 'account_profile'}
          onLogin={() => go('taxpayer_login')}
          onNotifications={() => go(notificationRoute)}
          onProfile={() => go('account_profile')}
          inert={compact}
          className={compact ? 'citizen-header citizen-header--unified citizen-header--hidden' : 'citizen-header citizen-header--unified'}
        />
      )}
      {!inTransaction && !compact && !overlayOpen && !isPaymentServiceChoiceOpen && (
        <nav
          ref={bottomNavRef}
          className={isTaxpayer ? 'citizen-bottom-nav taxpayer-mobile-dock' : 'citizen-bottom-nav'}
          aria-label={bn ? 'মোবাইল প্রধান নেভিগেশন' : 'Mobile primary navigation'}
        >
          {isTaxpayer ? (
            <>
              <div className="taxpayer-mobile-dock__pill">
                {MOBILE_TAXPAYER_PILL_TABS.map((tab, index) => {
                  const active = isMobileDockSlotActive(tab.id, currentRoute);
                  const Icon = tab.id === 'overview' ? Home : tab.id === 'beneficiaries' ? UsersRound : Activity;
                  const tabLabel = bn ? tab.bn : tab.en;
                  return (
                    <React.Fragment key={tab.id}>
                      {index > 0 && <span aria-hidden="true" className="taxpayer-mobile-dock__divider" />}
                      <button
                        type="button"
                        onClick={() => go(tab.route)}
                        aria-current={active ? 'page' : undefined}
                        aria-label={tabLabel}
                        className={`citizen-bottom-nav__item taxpayer-mobile-dock__tab${active ? ' taxpayer-mobile-dock__tab--active' : ''}`}
                      >
                        <Icon size={MOBILE_NAV_ICON_SIZE} strokeWidth={MOBILE_NAV_ICON_STROKE} aria-hidden="true" />
                        <span className="taxpayer-mobile-dock__label">{tabLabel}</span>
                      </button>
                    </React.Fragment>
                  );
                })}
              </div>
              <button
                ref={payButtonRef}
                type="button"
                onClick={openPay}
                aria-label={bn ? 'কর পরিশোধের ধরন নির্বাচন' : 'Pay — select payment type'}
                aria-haspopup="menu"
                aria-expanded={payPopoverOpen}
                aria-controls="citizen-pay-popover"
                className="citizen-bottom-nav__item citizen-bottom-nav__item--pay taxpayer-mobile-dock__pay"
                data-mobile-dock-pay="true"
              >
                <Plus size={MOBILE_NAV_ICON_SIZE} strokeWidth={2.15} aria-hidden="true" />
                <span>{bn ? 'কর পরিশোধ' : 'Pay tax'}</span>
              </button>
            </>
          ) : (
            <>
              {links.map(item => {
                const Icon = item.route === home ? Home : item.route === 'ledger' ? BookOpen :
                  item.route === 'verify' ? Receipt : item.route === 'history' ? Activity : CircleHelp;
                return (
                  <button type="button" key={item.route} onClick={()=>go(item.route, item.category ? {category:item.category} : {})}
                    aria-current={isCurrentAction(item) ? 'page' : undefined}
                    className="citizen-bottom-nav__item">
                    <Icon size={20} aria-hidden="true"/>
                    <span>{label(item)}</span>
                  </button>
                );
              })}
              <span aria-hidden="true" className="citizen-bottom-nav__pay-space"/>
            </>
          )}
        </nav>
      )}
      {!inTransaction && compact && !overlayOpen && !isPaymentServiceChoiceOpen && (
        isTaxpayer ? (
          <nav
            className="citizen-corners taxpayer-mobile-corners"
            aria-label={bn ? 'সংক্ষিপ্ত নেভিগেশন' : 'Compact navigation'}
            data-testid="mobile-compact-nav"
          >
            <button
              type="button"
              className="citizen-corner citizen-corner--top-left taxpayer-mobile-corner"
              onClick={() => setMenuOpen(true)}
              aria-label={bn ? 'মেনু খুলুন' : 'Open menu'}
              aria-haspopup="dialog"
              aria-expanded={menuOpen}
              data-mobile-dock-more="true"
            >
              <Menu size={MOBILE_NAV_ICON_SIZE} strokeWidth={MOBILE_NAV_ICON_STROKE} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="citizen-corner citizen-corner--top-right taxpayer-mobile-corner"
              onClick={() => go(notificationRoute)}
              aria-label={bn ? 'বিজ্ঞপ্তি' : 'Notifications'}
              aria-current={DESKTOP_NOTIFICATION_ROUTES.has(currentRoute) ? 'page' : undefined}
              data-testid="unified-nav-notifications"
            >
              <span className="taxpayer-mobile-corner__icon-wrap">
                <Bell size={MOBILE_NAV_ICON_SIZE} strokeWidth={MOBILE_NAV_ICON_STROKE} aria-hidden="true" />
                {unreadCount > 0 && (
                  <span
                    className="taxpayer-mobile-corner__dot"
                    aria-label={bn ? 'অপঠিত বিজ্ঞপ্তি' : 'Unread notifications'}
                  />
                )}
              </span>
            </button>
            <button
              type="button"
              className="citizen-corner citizen-corner--bottom-left taxpayer-mobile-corner taxpayer-mobile-corner--home"
              onClick={handleCompactHome}
              aria-label={bn ? 'হোম' : 'Home'}
              aria-current={isMobileDockSlotActive('overview', currentRoute) ? 'page' : undefined}
            >
              <Home size={MOBILE_NAV_ICON_SIZE} strokeWidth={MOBILE_NAV_ICON_STROKE} aria-hidden="true" />
            </button>
            <button
              ref={payButtonRef}
              type="button"
              className="citizen-corner citizen-corner--bottom-right taxpayer-mobile-corner taxpayer-mobile-corner--pay"
              onClick={openPay}
              aria-label={bn ? 'কর পরিশোধের ধরন নির্বাচন' : 'Pay — select payment type'}
              aria-haspopup="menu"
              aria-expanded={payPopoverOpen}
              aria-controls="citizen-pay-popover"
              data-mobile-dock-pay="true"
            >
              <Plus size={MOBILE_NAV_ICON_SIZE} strokeWidth={2.15} aria-hidden="true" />
            </button>
          </nav>
        ) : (
          <div className="citizen-corners" aria-label={bn ? 'সংক্ষিপ্ত নেভিগেশন' : 'Compact navigation'}>
            <button className="citizen-corner citizen-corner--top-left" onClick={() => setMenuOpen(true)}
              aria-label={bn ? 'মেনু খুলুন' : 'Open menu'}><Menu size={MOBILE_NAV_ICON_SIZE} strokeWidth={MOBILE_NAV_ICON_STROKE} aria-hidden="true"/></button>
          </div>
        )
      )}
      {showPay && !overlayOpen && !isTaxpayer && (
        <button ref={payButtonRef} type="button" className={`${compact ? "citizen-pay citizen-pay--compact" : "citizen-pay citizen-pay--expanded"} citizen-pay--guest-floating`} onClick={openPay}
          aria-label={bn ? 'কর পরিশোধের ধরন নির্বাচন' : 'Pay — select payment type'}>
          <Plus aria-hidden="true" size={22}/><span>{bn ? 'কর পরিশোধ' : 'Pay now'}</span>
        </button>
      )}
      {showPay && !overlayOpen && isTaxpayer && payPopoverOpen && (
        <div id="citizen-pay-popover" ref={payPopoverRef} role="menu"
          className={`citizen-pay-popover${compact ? ' citizen-pay-popover--compact' : ''}`} aria-label={bn ? 'পরিশোধের ধরন' : 'Payment options'}
          onKeyDown={event => {
            if (!['ArrowDown','ArrowUp','Home','End'].includes(event.key)) return;
            const options=[...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')];
            if (!options.length) return;
            event.preventDefault();
            const current=options.indexOf(document.activeElement as HTMLButtonElement);
            const target=event.key==='Home'?0:event.key==='End'?options.length-1
              :event.key==='ArrowDown'?(current+1)%options.length
              :(current<=0?options.length-1:current-1);
            options[target]?.focus();
          }}>
          <button type="button" role="menuitem" onClick={() => {setPayPopoverOpen(false);openAccountIncomeTax();}}>
            <Plus size={17} aria-hidden="true"/>{bn ? 'আয়কর পরিশোধ করুন' : 'Pay income tax'}
          </button>
          <button type="button" role="menuitem" onClick={() => {setPayPopoverOpen(false);openPaymentServiceChoice('TRAVEL_TAX');}}>
            <Route size={17} aria-hidden="true"/>{bn ? 'ভ্রমণ কর' : 'Travel tax'}
          </button>
          <button type="button" role="menuitem" onClick={() => {setPayPopoverOpen(false);setGiftTaxOpen(true);}}>
            <CreditCard size={17} aria-hidden="true"/>{bn ? 'দানকর' : 'Gift tax'}
          </button>
        </div>
      )}
      {overlayOpen && (
        <div className="citizen-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) setMenuOpen(false); }}>
          <div ref={dialogRef} id="citizen-menu-dialog" className="citizen-dialog" role="dialog" aria-modal="true" aria-labelledby="citizen-dialog-title">
            <div className="citizen-dialog__title">
              <h2 id="citizen-dialog-title">{bn ? 'সেবা ও মেনু' : 'Services & menu'}</h2>
              <button type="button" onClick={() => setMenuOpen(false)}
                aria-label={bn ? 'বন্ধ করুন' : 'Close'}><X aria-hidden="true"/></button>
            </div>
            <>
                <nav className="citizen-dialog__navigation" aria-label={bn ? 'সেবার নেভিগেশন' : 'Services navigation'}>
                  <p className="citizen-dialog__section-label">{bn ? 'প্রধান নেভিগেশন' : 'Navigation'}</p>
                  <div className="citizen-dialog__links">{(isTaxpayer ? taxpayerMenuLinks : guestLinks).map(menuAction)}</div>
                  {isTaxpayer && <div>
                    <p className="citizen-dialog__section-label">{bn ? 'কর পরিশোধ' : 'Pay tax'}</p>
                    <div className="citizen-dialog__links">
                      <button type="button" className="citizen-dialog__link" onClick={() => {setMenuOpen(false);openAccountIncomeTax();}}>
                        <CreditCard size={19} aria-hidden="true"/><span>{bn ? 'আয়কর পরিশোধ করুন' : 'Pay income tax'}</span>
                      </button>
                      <button type="button" className="citizen-dialog__link" onClick={() => {setMenuOpen(false);openPaymentServiceChoice('TRAVEL_TAX');}}>
                        <Route size={19} aria-hidden="true"/><span>{bn ? 'ভ্রমণ কর' : 'Travel tax'}</span>
                      </button>
                      <button type="button" className="citizen-dialog__link" onClick={() => {setMenuOpen(false);setGiftTaxOpen(true);}}>
                        <CreditCard size={19} aria-hidden="true"/><span>{bn ? 'দানকর' : 'Gift tax'}</span>
                      </button>
                    </div>
                  </div>}
                  {isTaxpayer ? <div>
                    <p className="citizen-dialog__section-label">{bn ? 'সেবা' : 'Services'}</p>
                    <div className="citizen-dialog__links">{serviceLinks.map(menuAction)}</div>
                  </div> : <>
                    <p className="citizen-dialog__section-label">{bn ? 'সেবা' : 'Services'}</p>
                    <div className="citizen-dialog__links">{guestServiceLinks.map(menuAction)}</div>
                  </>}
                  {isTaxpayer && <>
                    <p className="citizen-dialog__section-label">{bn ? 'অ্যাকাউন্ট' : 'Account'}</p>
                    <div className="citizen-dialog__links">{accountLinks.map(menuAction)}</div>
                  </>}
                </nav>
                <section className="citizen-dialog__account" aria-label={bn ? 'ভাষা ও অ্যাকাউন্ট' : 'Language and account'}>
                  <div className="citizen-dialog__language-row">
                    <p>{bn ? 'ভাষা' : 'Language'}</p>
                    <button type="button" className="citizen-dialog-language" onClick={() => setLanguage(bn ? 'en' : 'bn')}>
                      <Globe2 size={18} aria-hidden="true"/>{bn ? 'English' : 'বাংলা'}
                    </button>
                  </div>
                  {applicationUser || previewAccount || isTaxpayer ? (
                    <button type="button" className="citizen-dialog-signout" onClick={logOut} disabled={signingOut}>
                      <LogOut size={18} aria-hidden="true" />
                      {applicationUser || previewAccount ? (bn ? 'লগআউট' : 'Log out') : (bn ? 'ওয়ার্কস্পেস থেকে বের হন' : 'Exit workspace')}
                    </button>
                  ) : (
                    <button type="button" className="citizen-dialog-signout" onClick={() => go('taxpayer_login')}>{bn ? 'লগইন' : 'Log in'}</button>
                  )}
                  {signOutError && <p role="alert" className="citizen-dialog__notice">{signOutError}</p>}
                </section>
            </>
          </div>
        </div>
      )}
      {giftTaxOpen && <React.Suspense fallback={<p role="status">{bn ? 'দানকর লোড হচ্ছে…' : 'Loading gift tax…'}</p>}>
        <GiftTaxServiceModal signedIn={isTaxpayer} onClose={() => setGiftTaxOpen(false)} />
      </React.Suspense>}
      <ConfirmDialog
        open={leavePaymentConfirmOpen}
        title={bn ? 'পেমেন্ট ধাপ থেকে বের হবেন?' : 'Leave this payment step?'}
        message={bn
          ? 'আপনি কি এই পেমেন্ট ধাপ থেকে বের হবেন? এখন পর্যন্ত দেওয়া তথ্য হারিয়ে যাবে।'
          : 'Leave this payment step? The information entered so far will be lost.'}
        confirmLabel={bn ? 'হোমে ফিরুন' : 'Leave payment'}
        cancelLabel={bn ? 'এখানে থাকুন' : 'Stay here'}
        closeIconLabel={bn ? 'বন্ধ করুন' : 'Close'}
        tone="danger"
        onConfirm={() => {
          setLeavePaymentConfirmOpen(false);
          go('home-2');
        }}
        onCancel={() => setLeavePaymentConfirmOpen(false)}
      />
    </>
  );
}
