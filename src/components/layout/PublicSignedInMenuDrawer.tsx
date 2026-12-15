import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Bell,
  BookOpen,
  CirclePlus,
  FileCheck2,
  Gift,
  Globe2,
  Home,
  LogOut,
  Plane,
  UserRound,
  UsersRound,
  X,
} from 'lucide-react';
import { useTaxState } from '../../services/taxState';
import { signOutApplicationAccount, useAccountIdentity } from '../../services/accountIdentity';
import { canonicalHomeUrl } from '../../services/routeContract';

const GiftTaxServiceModal = React.lazy(() =>
  import('../screens/GiftTaxEntryModal').then((module) => ({ default: module.GiftTaxEntryModal })),
);

type DrawerItem = {
  route: string;
  en: string;
  bn: string;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number; 'aria-hidden'?: boolean }>;
};

const WORKSPACE_LINKS: readonly DrawerItem[] = [
  { route: 'taxpayer_home', en: 'Overview', bn: 'সংক্ষিপ্ত বিবরণ', icon: Home },
  { route: 'beneficiaries', en: 'Beneficiaries', bn: 'উপকারভোগী', icon: UsersRound },
  { route: 'history', en: 'Activity', bn: 'লেনদেন', icon: Activity },
  { route: 'ledger', en: 'Tax ledger', bn: 'কর লেজার', icon: BookOpen },
  { route: 'certificates', en: 'Tax credit certificates', bn: 'কর ক্রেডিট সনদপত্র', icon: FileCheck2 },
  { route: 'account_notifications', en: 'Notifications', bn: 'বিজ্ঞপ্তি', icon: Bell },
];

const ACCOUNT_LINKS: readonly DrawerItem[] = [
  { route: 'account_profile', en: 'Profile', bn: 'প্রোফাইল', icon: UserRound },
];

export interface PublicSignedInMenuDrawerProps {
  open: boolean;
  onClose: () => void;
}

/**
 * Signed-in mobile menu drawer used when a logged-in taxpayer opens the top-left
 * menu button on the Home or public supporting mobile views.
 */
export function PublicSignedInMenuDrawer({ open, onClose }: PublicSignedInMenuDrawerProps) {
  const {
    language,
    setLanguage,
    navigate,
    openAllTaxPayments,
    openPaymentServiceChoice,
    previewAccount,
    logoutPreviewAccount,
    setUserRole,
  } = useTaxState();
  const { user: applicationUser } = useAccountIdentity();
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState('');
  const [giftTaxOpen, setGiftTaxOpen] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const bn = language === 'bn';

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const dialog = dialogRef.current;
    dialog?.querySelector<HTMLButtonElement>('button')?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !dialog) return;
      const focusables = [...dialog.querySelectorAll<HTMLElement>('button:not([disabled]), a[href]')];
      if (!focusables.length) return;
      if (event.shiftKey && document.activeElement === focusables[0]) {
        event.preventDefault();
        focusables[focusables.length - 1].focus();
      } else if (!event.shiftKey && document.activeElement === focusables[focusables.length - 1]) {
        event.preventDefault();
        focusables[0].focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      previous?.focus();
    };
  }, [open, onClose]);

  if (!open && !giftTaxOpen) return null;

  const go = (route: string) => {
    onClose();
    navigate(route);
  };

  const handleLogOut = async () => {
    if (previewAccount && !applicationUser) {
      setSignOutError('');
      setSigningOut(true);
      try {
        await logoutPreviewAccount();
        onClose();
      } catch {
        setSignOutError(
          bn
            ? 'আপনার ভাষা বা তালিকার পরিবর্তন সংরক্ষিত হয়নি। আবার লগআউট করার চেষ্টা করুন।'
            : 'Your language or list changes could not be saved. Retry logging out.',
        );
      } finally {
        setSigningOut(false);
      }
      return;
    }

    setSignOutError('');
    setSigningOut(true);
    try {
      const result = await signOutApplicationAccount();
      if (!result.ok) throw new Error(result.error);
      onClose();
      setUserRole('GUEST');
      window.location.assign(canonicalHomeUrl(import.meta.env.BASE_URL, language));
    } catch {
      setSignOutError(bn ? 'লগআউট ব্যর্থ হয়েছে। আবার চেষ্টা করুন।' : 'Log out failed. Please retry.');
    } finally {
      setSigningOut(false);
    }
  };

  const renderLink = (item: DrawerItem) => {
    const Icon = item.icon;
    return (
      <button
        key={item.route}
        type="button"
        onClick={() => go(item.route)}
        className="citizen-dialog__link"
      >
        <Icon size={20} strokeWidth={1.9} aria-hidden={true} />
        <span>{bn ? item.bn : item.en}</span>
      </button>
    );
  };

  return (
    <>
      {open && (
        <div
          className="citizen-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) onClose();
          }}
        >
          <div
            ref={dialogRef}
            id="public-signed-in-menu-dialog"
            className="citizen-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="public-signed-in-menu-title"
          >
            <div className="citizen-dialog__title">
              <h2 id="public-signed-in-menu-title">{bn ? 'সেবা ও মেনু' : 'Services & menu'}</h2>
              <button type="button" onClick={onClose} aria-label={bn ? 'বন্ধ করুন' : 'Close'}>
                <X aria-hidden="true" />
              </button>
            </div>

            <nav className="citizen-dialog__navigation" aria-label={bn ? 'সেবার নেভিগেশন' : 'Services navigation'}>
              <p className="citizen-dialog__section-label">{bn ? 'প্রধান নেভিগেশন' : 'Navigation'}</p>
              <div className="citizen-dialog__links">{WORKSPACE_LINKS.map(renderLink)}</div>

              <div>
                <p className="citizen-dialog__section-label">{bn ? 'কর পরিশোধ' : 'Pay tax'}</p>
                <div className="citizen-dialog__links">
                  <button
                    type="button"
                    className="citizen-dialog__link"
                    onClick={() => {
                      onClose();
                      openAllTaxPayments();
                    }}
                  >
                    <CirclePlus size={20} strokeWidth={1.9} aria-hidden="true" />
                    <span>{bn ? 'আয়কর পরিশোধ করুন' : 'Pay income tax'}</span>
                  </button>
                  <button
                    type="button"
                    className="citizen-dialog__link"
                    onClick={() => {
                      onClose();
                      openPaymentServiceChoice('TRAVEL_TAX');
                    }}
                  >
                    <Plane size={20} strokeWidth={1.9} aria-hidden="true" />
                    <span>{bn ? 'ভ্রমণ কর' : 'Travel tax'}</span>
                  </button>
                  <button
                    type="button"
                    className="citizen-dialog__link"
                    onClick={() => {
                      onClose();
                      setGiftTaxOpen(true);
                    }}
                  >
                    <Gift size={20} strokeWidth={1.9} aria-hidden="true" />
                    <span>{bn ? 'দানকর' : 'Gift tax'}</span>
                  </button>
                </div>
              </div>

              <div>
                <p className="citizen-dialog__section-label">{bn ? 'অ্যাকাউন্ট' : 'Account'}</p>
                <div className="citizen-dialog__links">{ACCOUNT_LINKS.map(renderLink)}</div>
              </div>
            </nav>

            <section className="citizen-dialog__account" aria-label={bn ? 'ভাষা ও অ্যাকাউন্ট' : 'Language and account'}>
              <div className="citizen-dialog__language-row">
                <p>{bn ? 'ভাষা' : 'Language'}</p>
                <button
                  type="button"
                  className="citizen-dialog-language"
                  onClick={() => setLanguage(bn ? 'en' : 'bn')}
                >
                  <Globe2 size={18} aria-hidden="true" />
                  {bn ? 'English' : 'বাংলা'}
                </button>
              </div>
              <button
                type="button"
                className="citizen-dialog-signout"
                onClick={handleLogOut}
                disabled={signingOut}
              >
                <LogOut size={18} aria-hidden="true" />
                {bn ? 'লগআউট' : 'Log out'}
              </button>
              {signOutError && (
                <p role="alert" className="citizen-dialog__notice">
                  {signOutError}
                </p>
              )}
            </section>
          </div>
        </div>
      )}
      {giftTaxOpen && (
        <React.Suspense fallback={<p role="status">{bn ? 'দানকর লোড হচ্ছে…' : 'Loading gift tax…'}</p>}>
          <GiftTaxServiceModal signedIn onClose={() => setGiftTaxOpen(false)} />
        </React.Suspense>
      )}
    </>
  );
}
