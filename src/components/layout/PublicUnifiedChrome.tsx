import React, { useRef, useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { useTaxState } from '../../services/taxState';
import { useAccountIdentity } from '../../services/accountIdentity';
import { useShellCorrectionUnreadCount } from '../../services/useShellCorrectionUnreadCount';
import { lazyWithRetry } from '../../utils/lazyWithRetry';
import { copy } from '../screens/home2/i18n';
import { Home2HelpMenu, Logo, useMediaQuery, type Home2Action } from '../screens/home2/shared';
import { HeaderBrand, MobileHeaderBrand } from '../screens/home2/HeaderBrand';
import {
  Home2DesktopFooterBar,
  Home2HeaderBar,
  PublicMobileBottomNav,
  PublicMobileCompactNav,
  PublicMobileFooter,
  PublicMobileMenuButton,
  usePublicMobileNavCompact,
  type PublicBottomNavKey,
} from './PublicShellShared';
import '../screens/home2.css';

const PublicSignedInMenuDrawer = lazyWithRetry(() => import('./PublicSignedInMenuDrawer').then(m => ({ default: m.PublicSignedInMenuDrawer })));
const PublicHelpChat = lazyWithRetry(() => import('./PublicHelpChat').then(m => ({ default: m.PublicHelpChat })));

function activeBottomNavKey(route: string): PublicBottomNavKey {
  if (route === 'home-2') return 'home';
  if (route === 'user_guide' || route === 'guidance' || route === 'glossary' || route === 'head_catalogue') {
    return 'guide';
  }
  if (route === 'incident') return 'report';
  return null;
}

/**
 * Unified public shell chrome shared across all public supporting pages
 * (User guide, Report a problem, Payment terms, Payment-head reference).
 * Uses the exact same header, desktop/mobile footers, floating mobile bottom
 * nav, scroll-down corner buttons, and help chat trigger as the Home2 landing page.
 */
export function PublicUnifiedChrome({ children }: { children: React.ReactNode }) {
  const { currentRoute, language, setLanguage, navigate, openAllTaxPayments, openPaymentServiceChoice, previewAccount } = useTaxState();
  const { user } = useAccountIdentity();
  const correctionNotices = useShellCorrectionUnreadCount(previewAccount?.id ?? null);
  const signedIn = Boolean(user || previewAccount);
  const desktop = useMediaQuery('(min-width: 960px)');
  const [helpRequest, setHelpRequest] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const { compact, resetCompact } = usePublicMobileNavCompact({ disabled: desktop || menuOpen });
  const helpTrigger = useRef<HTMLElement | null>(null);
  const c = copy[language];
  const bn = language === 'bn';
  const activeKey = activeBottomNavKey(currentRoute);

  const onAction = (action: Home2Action) => {
    switch (action) {
      case 'home':
        navigate('home-2');
        break;
      case 'pay':
        openAllTaxPayments();
        break;
      case 'other':
        openPaymentServiceChoice();
        break;
      case 'login':
        navigate(signedIn ? 'taxpayer_home' : 'taxpayer_login');
        break;
      case 'notifications':
        navigate('account_notifications');
        break;
      case 'profile':
        navigate('account_profile');
        break;
      case 'guide':
        navigate('user_guide');
        break;
      case 'report':
        navigate('incident');
        break;
      case 'help':
        helpTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        setHelpRequest((n) => n + 1);
        break;
      case 'certificates':
        navigate(signedIn ? 'certificates' : 'verify');
        break;
      case 'history':
      case 'again':
        navigate('history');
        break;
      case 'drafts':
        navigate('taxpayer_home');
        break;
      case 'corrections':
        navigate('corrections');
        break;
      case 'status':
        navigate('verify');
        break;
      case 'receipts':
        navigate('user_guide', { category: 'records' });
        break;
      case 'security':
        navigate('user_guide', { category: 'security' });
        break;
      case 'nbr':
        window.open('https://nbr.gov.bd/', '_blank', 'noopener,noreferrer');
        break;
    }
  };

  return (
    <div
      data-testid="public-unified-shell"
      data-viewport={desktop ? 'desktop' : 'mobile'}
      className="home2-import-root flex min-h-screen w-full flex-col bg-[#f4f6fa]"
      lang={language}
    >
      <a
        className="home2-skip-link"
        href="#main-content"
        onClick={(event) => {
          const main = document.getElementById('main-content');
          if (!main) return;
          event.preventDefault();
          main.focus();
        }}
      >
        {bn ? 'মূল কনটেন্টে যান' : 'Skip to main content'}
      </a>
      <Home2HeaderBar
        variant={desktop ? 'desktop' : 'mobile'}
        brand={desktop ? <HeaderBrand /> : <MobileHeaderBrand />}
        c={c}
        signedIn={signedIn}
        leadingAction={
          !desktop && signedIn ? (
            <PublicMobileMenuButton bn={bn} expanded={menuOpen} onClick={() => setMenuOpen(true)} />
          ) : undefined
        }
        symmetricCenter={!desktop && signedIn}
        showDashboardAction={signedIn}
        showNotificationsAction={desktop}
        showProfileAction={desktop}
        unreadNotificationCount={correctionNotices.unreadCount ?? 0}
        onLogin={() => onAction('login')}
        onToggleLang={() => setLanguage(language === 'bn' ? 'en' : 'bn')}
        onNotifications={() => onAction('notifications')}
        onProfile={() => onAction('profile')}
        inert={!desktop && compact}
        className={!desktop && compact ? 'public-mobile-header--hidden' : ''}
      />
      {children}
      {desktop ? (
        <>
          <Home2DesktopFooterBar logo={<Logo />} c={c} onAction={onAction} />
          <Home2HelpMenu
            c={c}
            onAction={onAction}
            desktop
            triggerClass="home2-press flex h-11 items-center gap-2 rounded-full bg-white pr-4.5 pl-3.5 text-[14px] font-semibold text-[#1c3d70] shadow-[0_10px_28px_-12px_rgba(15,29,52,0.35)] ring-1 ring-[#dfe5ee] hover:bg-[#f4f7fc]"
          >
            <MessageCircle className="size-[18px]" aria-hidden /> {c.nav.help}
          </Home2HelpMenu>
        </>
      ) : (
        <>
          <PublicMobileFooter c={c} onAction={onAction} />
          {!compact && !menuOpen && (
            <PublicMobileBottomNav c={c} activeKey={activeKey} onAction={onAction} />
          )}
          {compact && !menuOpen && (
            <PublicMobileCompactNav
              c={c}
              signedIn={signedIn}
              activeKey={activeKey}
              menuOpen={menuOpen}
              onOpenMenu={signedIn ? () => setMenuOpen(true) : undefined}
              onAction={onAction}
              onResetCompact={resetCompact}
            />
          )}
          {signedIn && menuOpen && (
            <React.Suspense fallback={null}>
              <PublicSignedInMenuDrawer open={menuOpen} onClose={() => setMenuOpen(false)} />
            </React.Suspense>
          )}
        </>
      )}
      {helpRequest > 0 && (
        <React.Suspense fallback={null}>
          <PublicHelpChat externalOpenRequest={helpRequest} externalTrigger={helpTrigger} hideLauncher />
        </React.Suspense>
      )}
    </div>
  );
}
