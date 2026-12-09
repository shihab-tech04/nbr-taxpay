import {useCorrectionNotices} from '../../services/previewCorrections';
import React, { useEffect, useRef, useState } from 'react';
import { Activity, Bell, BookOpen, CircleHelp, CreditCard, FileCheck2, Globe2, Home, List, LogOut, Menu, Plus, Receipt, RotateCcw, Route, Settings2, ShieldAlert, UserRound, UsersRound, X } from 'lucide-react';
import { useTaxState } from '../../services/taxState';
import { useAccountIdentity, signOutApplicationAccount } from '../../services/accountIdentity';
import { canonicalHomeUrl } from '../../services/routeContract';
import { UserRole } from '../../types/tax';
import { SiteLogo } from './SiteLogo';
import {
  DESKTOP_NOTIFICATION_ROUTES,
  MOBILE_TAXPAYER_DOCK_SLOTS,
  isDrawerRouteActive,
  isMobileDockSlotActive,
} from './taxpayerNavContract';

const GiftTaxServiceModal = React.lazy(() => import('../screens/GiftTaxEntryModal').then(module => ({default: module.GiftTaxEntryModal})));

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
    if (!applicationUser && !demoUser && taxpayerRoles.includes(userRole)) {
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
  const showNotifications = isTaxpayer;
  const notificationRoute = 'account_notifications';
  const inTransaction = transactionRoutes.has(currentRoute);
  const home = isTaxpayer ? 'taxpayer_home' : 'home-2';
  const links = isTaxpayer ? taxpayerLinks : guestLinks;
  const [scrollCompact, setCompact] = useState(false);
  // Signed-in taxpayers keep the approved mobile header, bottom dock and Pay
  // action throughout scroll and account switching. Compact UI is guest-only.
  const compact = scrollCompact && !isTaxpayer;
  const [menuOpen, setMenuOpen] = useState(false);
  const [payPopoverOpen, setPayPopoverOpen] = useState(false);
  const [giftTaxOpen, setGiftTaxOpen] = useState(false);
  const payPopoverRef = useRef<HTMLDivElement>(null);
  const payButtonRef = useRef<HTMLButtonElement>(null);
  const bottomNavRef = useRef<HTMLElement>(null);
  const [inputFocused, setInputFocused] = useState(false);
  const inputFocusedRef = useRef(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const bn = language === 'bn';
  const label = (item: CitizenAction) => bn ? item.bn : item.en;
  // Keep taxpayer Pay mounted behind the modal; preserve the approved guest
  // navigation rule, which hides its floating Pay action while the modal is open.
  // Guest floating Pay is hidden by actual focused-input CSS, not an async
  // focus flag that can stay stale when the separate Help panel unmounts.
  // The approved signed-in keyboard and dialog rules remain unchanged.
  const showPay = !inTransaction && currentRoute !== 'wizard'
    && (!isTaxpayer || !inputFocused || isPaymentServiceChoiceOpen)
    && (isTaxpayer || !isPaymentServiceChoiceOpen);
  const go = (route: string, params: Record<string, string> = {}) => {
    setMenuOpen(false);
    setPayPopoverOpen(false);
    setCompact(false);
    navigate(route, params);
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
    if (inTransaction && !window.confirm(bn
      ? 'আপনি কি এই পেমেন্ট ধাপ থেকে বের হবেন? এখন পর্যন্ত দেওয়া তথ্য হারিয়ে যাবে।'
      : 'Leave this payment step? The information entered so far will be lost.')) return;
    // Branding always returns to the public Homepage 2; Overview stays separate.
    go('home-2');
  };
  useEffect(() => {
    // An identity change can occur without a route/userRole change.
    // Never retain the guest compact state after signing in.
    setCompact(false);
    setMenuOpen(false);
    setPayPopoverOpen(false);
  }, [currentRoute, userRole, isTaxpayer]);

  useEffect(() => {
    if (inTransaction) return;
    let last = window.scrollY;
    let accumulated = 0;
    const onScroll = () => {
      // Scrolling may collapse guest navigation, but must never replace the
      // approved signed-in bottom dock with a corner-only navigation.
      if (isTaxpayer || inputFocusedRef.current) {
        accumulated = 0; setCompact(false); return;
      }
      if (window.matchMedia('(min-width: 901px)').matches) { setCompact(false); return; }
      const next = window.scrollY;
      const delta = next - last;
      last = next;
      if (next < 72) { accumulated = 0; setCompact(false); return; }
      if (Math.abs(delta) < 2) return;
      if ((delta > 0 && accumulated < 0) || (delta < 0 && accumulated > 0)) accumulated = 0;
      accumulated += delta;
      if (next > 145 && accumulated > 28) { setCompact(true); accumulated = 0; }
      if (accumulated < -24) { setCompact(false); accumulated = 0; }
    };
    const onResize = () => { if (window.innerWidth > 900) setCompact(false); };
    const isInput = (element: EventTarget | null) => element instanceof HTMLElement &&
      Boolean(element.closest('input, textarea, select, [contenteditable="true"]'));
    const onFocusIn = (event: FocusEvent) => {
      const focused = isInput(event.target);
      inputFocusedRef.current = focused;
      if (focused) { accumulated = 0; setCompact(false); }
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
  }, [inTransaction,isTaxpayer]);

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
    const shell = nav?.closest<HTMLElement>('.taxpay-taxpayer-reference:not(.taxpay-taxpayer-flow)') ?? null;
    if (!nav || !shell || !isTaxpayer || inTransaction || currentRoute === 'wizard') {
      shell?.style.removeProperty('--taxpay-mobile-dock-clearance');
      return;
    }
    const updateClearance = () => {
      if (window.innerWidth > 900) {
        shell.style.removeProperty('--taxpay-mobile-dock-clearance');
        return;
      }
      const height = Math.ceil(nav.getBoundingClientRect().height);
      if (height > 0) {
        shell.style.setProperty('--taxpay-mobile-dock-clearance', `${height + 24}px`);
      } else {
        shell.style.removeProperty('--taxpay-mobile-dock-clearance');
      }
    };
    updateClearance();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(updateClearance) : null;
    observer?.observe(nav);
    window.addEventListener('resize', updateClearance);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', updateClearance);
      shell.style.removeProperty('--taxpay-mobile-dock-clearance');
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
  const action = (item: CitizenAction) => (
    <button key={item.route+':'+(item.category??'')} type="button" onClick={() => go(item.route, item.category ? {category:item.category} : {})}
      aria-current={isCurrentAction(item) ? 'page' : undefined}
      className="citizen-nav-link">{label(item)}</button>
  );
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
  return (
    <>
      <a className="public-home-skip-link" href="#main-content">{bn ? 'মূল কনটেন্টে যান' : 'Skip to main content'}</a>
      <header inert={compact && !inTransaction} className={compact && !inTransaction ? 'citizen-header citizen-header--hidden' : 'citizen-header'}>
        <div className={inTransaction ? "citizen-header__inner" : "citizen-header__inner citizen-header__inner--standard"}>
          {!inTransaction && <button type="button" className="citizen-mobile-menu-trigger" onClick={() => setMenuOpen(true)}
            aria-label={bn ? "মেনু খুলুন" : "Open menu"} aria-haspopup="dialog" aria-expanded={menuOpen}>
            <Menu size={23} aria-hidden="true" />
          </button>}
          <button type="button" className="citizen-brand" onClick={goHome}
            aria-label={bn ? 'সহজকর মূল পাতা' : 'Sohojkor home'}>
            <SiteLogo className="citizen-brand__wordmark" alt="" aria-hidden="true" />
          </button>
          {inTransaction ? (
            <div className="citizen-flow-actions">
              <p className="citizen-flow-label">{bn ? 'পেমেন্টের ধাপ · নিচের নির্দেশনা অনুসরণ করুন' : 'Payment steps · follow the instructions below'}</p>
              <button type="button" className="citizen-language" onClick={() => setLanguage(bn ? 'en' : 'bn')}>{bn ? 'EN' : 'বাংলা'}</button>
            </div>
          ) : (
            <>
              <nav className="citizen-header__links" aria-label={bn ? 'প্রধান নেভিগেশন' : 'Main navigation'}>
                {links.map(action)}
                {isTaxpayer && <button type="button" className="citizen-nav-link" onClick={() => setMenuOpen(true)}>{bn ? 'আরও' : 'More'}</button>}
              </nav>
              <div className="citizen-header__utilities">
                {showNotifications && <button type="button" className="citizen-header__notification gap-0.5 leading-none" onClick={() => go(notificationRoute)}
                  aria-label={bn ? 'বিজ্ঞপ্তি' : 'Notifications'} title={bn ? 'বিজ্ঞপ্তি' : 'Notifications'}
                  aria-current={DESKTOP_NOTIFICATION_ROUTES.has(currentRoute) ? 'page' : undefined}><Bell size={20} aria-hidden="true"/>{Boolean(correctionNotices.unreadCount)&&<span className="text-sm font-semibold leading-none" aria-label={bn?"অপঠিত সংশোধনের বিজ্ঞপ্তি":"Unread correction notifications"}>{correctionNotices.unreadCount}</span>}</button>}
                {isTaxpayer && <button type="button" className="citizen-header__profile" onClick={() => go('account_profile')}
                  aria-label={bn ? 'প্রোফাইল' : 'Profile'} title={bn ? 'প্রোফাইল' : 'Profile'}
                  aria-current={currentRoute === 'account_profile' ? 'page' : undefined}><UserRound size={19} aria-hidden="true" /></button>}
                <button type="button" className={`citizen-language ${isTaxpayer ? 'citizen-header__language' : 'citizen-desktop-control'}`} onClick={() => setLanguage(bn ? 'en' : 'bn')}
                  title={bn ? 'Switch to English' : 'বাংলায় দেখুন'}><Globe2 size={16} aria-hidden="true"/>{bn ? 'EN' : 'বাংলা'}</button>
                <button type="button" className="citizen-menu-open citizen-desktop-control" onClick={() => setMenuOpen(true)}
                  aria-label={bn ? 'মেনু খুলুন' : 'Open menu'} aria-haspopup="dialog" aria-expanded={menuOpen}><Menu size={22} aria-hidden="true"/></button>
              </div>
            </>
          )}
        </div>
      </header>
      {!inTransaction && currentRoute !== 'wizard' && (!compact || !isTaxpayer) && !overlayOpen && !isPaymentServiceChoiceOpen && (
        <nav ref={bottomNavRef} className="citizen-bottom-nav" aria-label={bn ? 'মোবাইল প্রধান নেভিগেশন' : 'Mobile primary navigation'}>
          {isTaxpayer ? (
            MOBILE_TAXPAYER_DOCK_SLOTS.map(slot => {
              if (slot.kind === 'pay') {
                return (
                  <button
                    key={slot.id}
                    ref={payButtonRef}
                    type="button"
                    onClick={openPay}
                    aria-label={bn ? 'কর পরিশোধের ধরন নির্বাচন' : 'Pay — select payment type'}
                    aria-haspopup="menu"
                    aria-expanded={payPopoverOpen}
                    aria-controls="citizen-pay-popover"
                    className="citizen-bottom-nav__item citizen-bottom-nav__item--pay"
                    data-mobile-dock-pay="true"
                  >
                    <Plus size={22} aria-hidden="true" />
                    <span>{bn ? slot.bn : slot.en}</span>
                  </button>
                );
              }
              if (slot.kind === 'more') {
                return (
                  <button
                    key={slot.id}
                    type="button"
                    onClick={() => setMenuOpen(true)}
                    aria-haspopup="dialog"
                    aria-expanded={menuOpen}
                    aria-current={isMobileDockSlotActive(slot.id, currentRoute) ? 'page' : undefined}
                    className="citizen-bottom-nav__item"
                    data-mobile-dock-more="true"
                  >
                    <Menu size={22} aria-hidden="true" />
                    <span>{bn ? slot.bn : slot.en}</span>
                  </button>
                );
              }
              const Icon = slot.id === 'overview' ? Home : slot.id === 'activity' ? Activity : UsersRound;
              return (
                <button
                  key={slot.id}
                  type="button"
                  onClick={() => slot.route && go(slot.route)}
                  aria-current={isMobileDockSlotActive(slot.id, currentRoute) ? 'page' : undefined}
                  className="citizen-bottom-nav__item"
                >
                  <Icon size={22} aria-hidden="true" />
                  <span>{bn ? slot.bn : slot.en}</span>
                </button>
              );
            })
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
      {!inTransaction && currentRoute !== 'wizard' && compact && !overlayOpen && !isPaymentServiceChoiceOpen && (
        <div className="citizen-corners" aria-label={bn ? 'সংক্ষিপ্ত নেভিগেশন' : 'Compact navigation'}>
          <button className="citizen-corner citizen-corner--top-left" onClick={() => setMenuOpen(true)}
            aria-label={bn ? 'মেনু খুলুন' : 'Open menu'}><Menu aria-hidden="true"/></button>
          {showNotifications && <button className="citizen-corner citizen-corner--top-right gap-0.5 px-2 leading-none" onClick={() => go(notificationRoute)}
            aria-label={bn ? 'বিজ্ঞপ্তি' : 'Notifications'}><Bell size={20} aria-hidden="true"/>{Boolean(correctionNotices.unreadCount)&&<span className="text-sm font-semibold leading-none" aria-label={bn?"অপঠিত সংশোধনের বিজ্ঞপ্তি":"Unread correction notifications"}>{correctionNotices.unreadCount}</span>}</button>}
          {isTaxpayer && <button className="citizen-corner citizen-corner--bottom-left" onClick={goHome}
            aria-label={bn ? 'মূল পাতা' : 'Home'}><Home aria-hidden="true"/></button>}
        </div>
      )}
      {showPay && !overlayOpen && !isTaxpayer && (
        <button ref={payButtonRef} type="button" className={`${compact ? "citizen-pay citizen-pay--compact" : "citizen-pay citizen-pay--expanded"} citizen-pay--guest-floating`} onClick={openPay}
          aria-label={bn ? 'কর পরিশোধের ধরন নির্বাচন' : 'Pay — select payment type'}>
          <Plus aria-hidden="true" size={22}/><span>{bn ? 'কর পরিশোধ' : 'Pay now'}</span>
        </button>
      )}
      {showPay && !overlayOpen && isTaxpayer && payPopoverOpen && (
        <div id="citizen-pay-popover" ref={payPopoverRef} role="menu"
          className="citizen-pay-popover" aria-label={bn ? 'পরিশোধের ধরন' : 'Payment options'}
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
                  {applicationUser || previewAccount || (isTaxpayer && !demoUser) ? (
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
    </>
  );
}
