import {useCorrectionNotices} from '../../services/previewCorrections';
import React from 'react';
import { Activity, Bell, BookOpen, ChevronDown, CirclePlus, CircleUserRound, FileCheck2, Gift, Home, LogOut, Plane, Settings2, UsersRound } from 'lucide-react';
import { useTaxState } from '../../services/taxState';
import { useAccountIdentity, signOutApplicationAccount } from '../../services/accountIdentity';
import { canonicalHomeUrl } from '../../services/routeContract';
import { SiteLogo } from './SiteLogo';
import { taxpayerBrandName } from '../../config/brand';
import {
  DESKTOP_ACCOUNT_LINKS,
  DESKTOP_PRIMARY_LINKS,
  isDesktopAccountRouteActive,
  isDesktopRailRouteActive,
} from './taxpayerNavContract';

const GiftTaxServiceModal = React.lazy(() => import('../screens/GiftTaxEntryModal').then(module => ({default: module.GiftTaxEntryModal})));

const primaryIconByRoute: Record<string, React.ComponentType<{size?: number; 'aria-hidden'?: boolean}>> = {
  taxpayer_home: Home,
  beneficiaries: UsersRound,
  history: Activity,
  ledger: BookOpen,
  certificates: FileCheck2,
  account_notifications: Bell,
};

const accountIconByRoute: Record<string, React.ComponentType<{size?: number; 'aria-hidden'?: boolean}>> = {
  account_profile: CircleUserRound,
  account_settings: Settings2,
};

/** Taxpayer-only desktop layout. Demo navigation is not a verified-taxpayer entitlement. */
export function TaxpayerReferenceRail() {
  const { currentRoute, navigate, language, setLanguage, userRole, setUserRole, previewAccount, logoutPreviewAccount, openPaymentServiceChoice, openAllTaxPayments } = useTaxState();
  const correctionNotices=useCorrectionNotices(previewAccount?.id??null);
  const { user } = useAccountIdentity();
  const [signOutError, setSignOutError] = React.useState('');
  const [payMenuOpen, setPayMenuOpen] = React.useState(false);
  const [giftTaxOpen, setGiftTaxOpen] = React.useState(false);
  const payAnchorRef = React.useRef<HTMLDivElement>(null);
  const payButtonRef = React.useRef<HTMLButtonElement>(null);
  React.useEffect(() => {
    if (!payMenuOpen) return;
    payAnchorRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
    const onPointerDown = (event: PointerEvent) => {
      if (!payAnchorRef.current?.contains(event.target as Node)) setPayMenuOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPayMenuOpen(false);
        payButtonRef.current?.focus();
      }
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        const options = [...(payAnchorRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])];
        const active = options.indexOf(document.activeElement as HTMLButtonElement);
        if (options.length && active >= 0) {
          event.preventDefault();
          options[(active + (event.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length].focus();
        }
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [payMenuOpen]);
  React.useEffect(() => {setPayMenuOpen(false);setGiftTaxOpen(false);}, [currentRoute, userRole, user, previewAccount]);
  const [signingOut, setSigningOut] = React.useState(false);
  const logout = async () => {
    setSignOutError('');
    if (!user) {
      if (previewAccount) {
        setSigningOut(true);
        try { await logoutPreviewAccount(); }
        catch { setSignOutError(language === 'bn'
          ? 'আপনার ভাষা বা তালিকা সংরক্ষিত হয়নি। আবার লগআউট করুন।'
          : 'Your language or list changes could not be saved. Retry logging out.'); }
        finally { setSigningOut(false); }
      } else { setUserRole('GUEST'); navigate('home-2'); }
      return;
    }
    setSigningOut(true);
    try {
      const result = await signOutApplicationAccount();
      if (!result.ok) throw new Error(result.error);
      setUserRole('GUEST');
      // Clear in-memory account-scoped content, just as the mobile sign-out does.
      window.location.assign(canonicalHomeUrl(import.meta.env.BASE_URL, language));
    } catch { setSignOutError(language === 'bn' ? 'লগআউট ব্যর্থ। আবার চেষ্টা করুন।' : 'Log out failed. Please retry.'); }
    finally { setSigningOut(false); }
  };
  const bn = language === 'bn';
  const sampleProfile = ['TAXPAYER_INDIVIDUAL', 'TAXPAYER_CORPORATE', 'WITHHOLDING_AGENT'].includes(userRole);
  return (
    <><aside className="taxpayer-reference-rail" aria-label={bn ? 'করদাতা ডেস্কটপ নেভিগেশন' : 'Taxpayer desktop navigation'}>
      <div className="taxpayer-reference-rail__top">
        <div className="taxpayer-reference-rail__block taxpayer-reference-rail__block--brand" data-rail-block="brand">
          <button className="taxpayer-reference-brand" type="button" onClick={() => navigate('home-2')}>
            <SiteLogo className="taxpayer-reference-wordmark" alt={taxpayerBrandName(language)} />
          </button>
        </div>
        {(user || sampleProfile) && currentRoute !== 'wizard' && (
          <div className="taxpayer-reference-rail__block taxpayer-reference-rail__block--pay" data-rail-block="pay-cta">
            <div className="taxpayer-reference-pay-anchor" ref={payAnchorRef}>
              <button ref={payButtonRef} type="button" className="taxpayer-reference-main-action" onClick={() => setPayMenuOpen(open => !open)}
                aria-label={bn ? 'কর পরিশোধের মেনু' : 'Pay tax menu'} aria-haspopup="menu" aria-expanded={payMenuOpen} aria-controls="taxpayer-pay-menu">
                <CirclePlus size={20} aria-hidden={true} /><span>{bn ? 'কর পরিশোধ' : 'Pay tax'}</span><ChevronDown size={16} aria-hidden={true}/>
              </button>
              {payMenuOpen && <div id="taxpayer-pay-menu" className="taxpayer-reference-pay-menu" role="menu" aria-label={bn ? 'কর পরিশোধের বিকল্প' : 'Payment options'}>
                <button type="button" role="menuitem" className="taxpayer-reference-pay-option" onClick={() => {setPayMenuOpen(false);if (user || previewAccount) openAllTaxPayments(); else openPaymentServiceChoice();}}><CirclePlus size={17} aria-hidden={true}/>{bn ? 'আয়কর পরিশোধ করুন' : 'Pay Income Tax'}</button>
                <button type="button" role="menuitem" className="taxpayer-reference-pay-option" onClick={() => {setPayMenuOpen(false);openPaymentServiceChoice('TRAVEL_TAX');}}><Plane size={17} aria-hidden={true}/>{bn ? 'ভ্রমণ কর' : 'Travel tax'}</button>
                <button type="button" role="menuitem" className="taxpayer-reference-pay-option" onClick={() => {setPayMenuOpen(false);setGiftTaxOpen(true);}}><Gift size={17} aria-hidden={true}/>{bn ? 'দানকর' : 'Gift tax'}</button>
              </div>}
            </div>
          </div>
        )}
        <div className="taxpayer-reference-rail__block taxpayer-reference-rail__block--nav" data-rail-block="primary-nav">
          <nav className="taxpayer-reference-links" aria-label={bn ? 'করদাতা সেবা' : 'Taxpayer services'}>
            {DESKTOP_PRIMARY_LINKS.map(({route,en,bn:bnLabel}) => {
              const Icon = primaryIconByRoute[route] ?? Home;
              return (
                <button key={route} type="button" aria-current={isDesktopRailRouteActive(route, currentRoute) ? 'page' : undefined}
                  onClick={() => navigate(route)}>
                  <Icon size={20} aria-hidden={true} />
                  <span>{bn ? bnLabel : en}</span>{route==='account_notifications'&&Boolean(correctionNotices.unreadCount)&&<span aria-label={bn?'অপঠিত সংশোধনের বিজ্ঞপ্তি':'Unread correction notifications'} className="ml-auto text-sm font-semibold tabular-nums">{correctionNotices.unreadCount}</span>}
                </button>
              );
            })}
          </nav>
        </div>
      </div>
      <div className="taxpayer-reference-rail__block taxpayer-reference-rail__block--footer taxpayer-reference-rail-bottom" data-rail-block="account-footer">
        {DESKTOP_ACCOUNT_LINKS.map(({route, en, bn: bnLabel}) => {
          const Icon = accountIconByRoute[route] ?? CircleUserRound;
          return (
            <button key={route} type="button" onClick={() => navigate(route)}
              aria-current={isDesktopAccountRouteActive(route, currentRoute) ? 'page' : undefined}>
              <Icon size={17} aria-hidden={true} />
              <span>{bn ? bnLabel : en}</span>
            </button>
          );
        })}
        <button type="button" onClick={() => setLanguage(bn ? 'en' : 'bn')}>
          <span>{bn ? 'ভাষা' : 'Language'}</span>
          <strong>{bn ? 'English' : 'বাংলা'}</strong>
        </button>
        {(user || sampleProfile) && <button type="button" disabled={signingOut} onClick={logout}>
          <LogOut size={17} aria-hidden={true} />
          <span>{previewAccount || user ? (bn ? 'লগআউট' : 'Log out') : (bn ? 'ওয়ার্কস্পেস থেকে বের হন' : 'Exit workspace')}</span>
        </button>}
        {signOutError && <p role="alert">{signOutError}</p>}
      </div>
    </aside>
    {giftTaxOpen && <React.Suspense fallback={<p role="status">{bn ? 'দানকর লোড হচ্ছে…' : 'Loading gift tax…'}</p>}>
      <GiftTaxServiceModal signedIn onClose={() => {setGiftTaxOpen(false);payButtonRef.current?.focus();}} />
    </React.Suspense>}
    </>
  );
}
