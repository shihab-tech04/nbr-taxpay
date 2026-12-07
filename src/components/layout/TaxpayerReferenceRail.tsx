import {useCorrectionNotices} from '../../services/previewCorrections';
import React from 'react';
import { Activity, Bell, BookOpen, ChevronDown, CirclePlus, CircleUserRound, FileCheck2, Gift, Home, LogOut, Plane, UsersRound } from 'lucide-react';
import { useTaxState } from '../../services/taxState';
import { useAccountIdentity, signOutApplicationAccount } from '../../services/accountIdentity';
import { canonicalHomeUrl } from '../../services/routeContract';
import { SiteLogo } from './SiteLogo';
import { taxpayerBrandName } from '../../config/brand';

const GiftTaxServiceModal = React.lazy(() => import('../screens/GiftTaxEntryModal').then(module => ({default: module.GiftTaxEntryModal})));

type RailLink = { route: string; en: string; bn: string; Icon: React.ComponentType<{size?: number; 'aria-hidden'?: boolean}> };

const links: RailLink[] = [
  { route: 'taxpayer_home', en: 'Overview', bn: 'সংক্ষিপ্ত বিবরণ', Icon: Home },
  { route: 'beneficiaries', en: 'Beneficiaries', bn: 'উপকারভোগী', Icon: UsersRound },
  { route: 'history', en: 'Activity', bn: 'লেনদেন', Icon: Activity },
  { route: 'ledger', en: 'Tax ledger', bn: 'কর লেজার', Icon: BookOpen },
  { route: 'certificates', en: 'Tax credit certificates', bn: 'কর ক্রেডিট সনদপত্র', Icon: FileCheck2 },
  { route: 'account_notifications', en: 'Notifications', bn: 'বিজ্ঞপ্তি', Icon: Bell }
];

const activityRoutes = new Set(['history', 'journey', 'corrections', 'verify']);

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
    } catch { setSignOutError(language === 'bn' ? 'লগআউট ব্যর্থ। আবার চেষ্টা করুন।' : 'Logout failed. Please retry.'); }
    finally { setSigningOut(false); }
  };
  const bn = language === 'bn';
  const sampleProfile = ['TAXPAYER_INDIVIDUAL', 'TAXPAYER_CORPORATE', 'WITHHOLDING_AGENT'].includes(userRole);
  return (
    <><aside className="taxpayer-reference-rail" aria-label={bn ? 'করদাতা ডেস্কটপ নেভিগেশন' : 'Taxpayer desktop navigation'}>
      <div>
        <button className="taxpayer-reference-brand" type="button" onClick={() => navigate('home-2')}>
          <SiteLogo className="taxpayer-reference-wordmark" alt={taxpayerBrandName(language)} />
        </button>
        {(user || sampleProfile) && currentRoute !== 'wizard' && <div className="taxpayer-reference-pay-anchor" ref={payAnchorRef}>
          <button ref={payButtonRef} type="button" className="taxpayer-reference-main-action" onClick={() => setPayMenuOpen(open => !open)}
            aria-label={bn ? 'কর পরিশোধের মেনু' : 'Pay tax menu'} aria-haspopup="menu" aria-expanded={payMenuOpen} aria-controls="taxpayer-pay-menu">
            <CirclePlus size={20} aria-hidden={true} /><span>{bn ? 'কর পরিশোধ' : 'Pay tax'}</span><ChevronDown size={16} aria-hidden={true}/>
          </button>
          {payMenuOpen && <div id="taxpayer-pay-menu" className="taxpayer-reference-pay-menu" role="menu" aria-label={bn ? 'কর পরিশোধের বিকল্প' : 'Payment options'}>
            <button type="button" role="menuitem" className="taxpayer-reference-pay-option" onClick={() => {setPayMenuOpen(false);if (user || previewAccount) openAllTaxPayments(); else openPaymentServiceChoice();}}><CirclePlus size={17} aria-hidden={true}/>{bn ? 'আয়কর পরিশোধ করুন' : 'Pay Income Tax'}</button>
            <button type="button" role="menuitem" className="taxpayer-reference-pay-option" onClick={() => {setPayMenuOpen(false);openPaymentServiceChoice('TRAVEL_TAX');}}><Plane size={17} aria-hidden={true}/>{bn ? 'ভ্রমণ কর' : 'Travel tax'}</button>
            <button type="button" role="menuitem" className="taxpayer-reference-pay-option" onClick={() => {setPayMenuOpen(false);setGiftTaxOpen(true);}}><Gift size={17} aria-hidden={true}/>{bn ? 'দানকর' : 'Gift tax'}</button>
          </div>}
        </div>}
        <nav className="taxpayer-reference-links" aria-label={bn ? 'করদাতা সেবা' : 'Taxpayer services'}>
          {links.map(({route,en,bn:bnLabel,Icon}) => (
            <button key={route} type="button" aria-current={(currentRoute === route || (route === 'taxpayer_home' && currentRoute === 'dashboard') || (route === 'history' && activityRoutes.has(currentRoute))) ? 'page' : undefined}
              onClick={() => navigate(route)}>
              <Icon size={20} aria-hidden={true} />
              <span>{bn ? bnLabel : en}</span>{route==='account_notifications'&&Boolean(correctionNotices.unreadCount)&&<span aria-label={bn?'অপঠিত সংশোধনের বিজ্ঞপ্তি':'Unread correction notifications'} className="ml-auto text-sm font-semibold tabular-nums">{correctionNotices.unreadCount}</span>}
            </button>
          ))}
        </nav>
      </div>
      <div className="taxpayer-reference-rail-bottom">
        <button type="button" onClick={() => navigate('account_profile')}
          aria-current={currentRoute === 'account_profile' || currentRoute === 'account_settings' ? 'page' : undefined}>
          <CircleUserRound size={17} aria-hidden={true} />
          <span>{bn ? 'প্রোফাইল' : 'Profile'}</span>
        </button>
        <button type="button" onClick={() => setLanguage(bn ? 'en' : 'bn')}>
          <span>{bn ? 'ভাষা' : 'Language'}</span>
          <strong>{bn ? 'English' : 'বাংলা'}</strong>
        </button>
        {(user || sampleProfile) && <button type="button" disabled={signingOut} onClick={logout}>
          <LogOut size={17} aria-hidden={true} />
          <span>{previewAccount || user ? (bn ? 'লগআউট' : 'Logout') : (bn ? 'ওয়ার্কস্পেস থেকে বের হন' : 'Exit workspace')}</span>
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
