import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  ChevronRight,
  CircleHelp,
  FileText,
  Globe,
  Home,
  LayoutDashboard,
  LogIn,
  Menu,
  Plus,
  SearchCheck,
  ShieldAlert,
  ShieldCheck,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import nbrArtwork from '../../assets/nbr-original-ws01.png';
import { PublicBrandLockup, type PublicBrandLockupProps } from './PublicBrandLockup';
import type { Copy } from '../screens/home2/i18n';
import { Logo, type Home2Action } from '../screens/home2/shared';
import {
  createInitialMobileNavScrollState,
  resolvePublicCompactHomeAction,
  stepMobileNavScrollState,
} from './mobileNavScrollState';

export { PublicBrandLockup, type PublicBrandLockupProps };

const PUBLIC_MOBILE_ICON_SIZE = 20;
const PUBLIC_MOBILE_ICON_STROKE = 2;

export type PublicFooterLinkAction = 'status' | 'receipts' | 'security' | 'report' | 'nbr';

export interface PublicFooterLinkItem {
  action: PublicFooterLinkAction;
  route?: 'verify' | 'user_guide' | 'incident';
  guideCategory?: 'records' | 'security';
  labelEn: string;
  labelBn: string;
  externalHref?: string;
  hideWhenSignedInOnSupporting?: boolean;
}

/**
 * Single authoritative link metadata shared across Home2 Desktop/Mobile footers
 * and public supporting routes (User guide, Report, Glossary, Verify).
 */
export const PUBLIC_FOOTER_LINKS: readonly PublicFooterLinkItem[] = [
  {
    action: 'status',
    route: 'verify',
    labelEn: 'Payment status & details',
    labelBn: 'পেমেন্টের অবস্থা ও তথ্য',
  },
  {
    action: 'receipts',
    route: 'user_guide',
    guideCategory: 'records',
    labelEn: 'Payment records & corrections',
    labelBn: 'পেমেন্ট রেকর্ড ও সংশোধন',
  },
  {
    action: 'security',
    route: 'user_guide',
    guideCategory: 'security',
    labelEn: 'Security & support',
    labelBn: 'নিরাপত্তা ও সহায়তা',
  },
  {
    action: 'report',
    route: 'incident',
    labelEn: 'Report',
    labelBn: 'রিপোর্ট',
  },
  {
    action: 'nbr',
    labelEn: 'NBR publications',
    labelBn: 'এনবিআর প্রকাশনা',
    externalHref: 'https://nbr.gov.bd/',
  },
] as const;


export interface Home2HeaderBarProps {
  variant: 'desktop' | 'mobile';
  brand: React.ReactNode;
  c: Copy;
  signedIn: boolean;
  onLogin: () => void;
  onToggleLang?: () => void;
  showDashboardAction?: boolean;
  showNotificationsAction?: boolean;
  showProfileAction?: boolean;
  symmetricCenter?: boolean;
  leadingAction?: React.ReactNode;
  notificationBadgeStyle?: 'inline' | 'corner';
  onNotifications?: () => void;
  onProfile?: () => void;
  unreadNotificationCount?: number;
  notificationsActive?: boolean;
  profileActive?: boolean;
  className?: string;
  inert?: boolean;
}

/**
 * Single unified top navigation bar shared across Home, public supporting pages,
 * and logged-in taxpayer mobile/tablet views:
 * - Left: 2 official logos (Government/NBR + Sohojkor), or leading bordered menu action + centered logos on signed-in mobile
 * - Right (Home2 desktop): Dashboard + Notification + Profile when signed in, or Log in when signed out
 * - Right (Home2 mobile): Log in when signed out, or Dashboard when signed in
 * - Right (workspace mobile): Bordered Notification icon with corner count badge
 */
export function Home2HeaderBar({
  variant,
  brand,
  c,
  signedIn,
  onLogin,
  onToggleLang,
  showDashboardAction = false,
  showNotificationsAction = true,
  showProfileAction = true,
  symmetricCenter = false,
  leadingAction,
  notificationBadgeStyle = 'inline',
  onNotifications,
  onProfile,
  unreadNotificationCount = 0,
  notificationsActive = false,
  profileActive = false,
  className = '',
  inert = false,
}: Home2HeaderBarProps) {
  const bn = c.langSwitch === 'English';
  const notificationsLabel = bn ? 'বিজ্ঞপ্তি' : 'Notifications';
  const profileLabel = bn ? 'প্রোফাইল' : 'Profile';
  const dashboardLabel = bn ? 'ড্যাশবোর্ড' : 'Dashboard';

  const iconBtnBase =
    'inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border text-[#0f1d34] transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2C5EAD]';
  const iconBtnIdle = 'border-[#dfe5ee] bg-white hover:bg-[#f4f6fa]';
  const iconBtnActive = 'border-[#2C5EAD]/30 bg-[#eaf2ff] text-[#1e4484]';
  const cornerBadgeMode = notificationBadgeStyle === 'corner' && variant === 'mobile';
  const showLanguageToggle = Boolean(onToggleLang) && !(variant === 'mobile' && leadingAction);

  const languageButton = showLanguageToggle ? (
    <button
      type="button"
      onClick={onToggleLang}
      data-testid="unified-nav-language"
      aria-label={c.langSwitchLabel}
      title={c.langSwitchLabel}
      className={
        variant === 'mobile'
          ? 'home2-press inline-flex min-h-[44px] items-center justify-center gap-1 rounded-[13px] border border-[#DCE4F0] bg-white px-2.5 text-[14px] font-semibold whitespace-nowrap text-[#1c3d70] shadow-[0_1px_3px_rgba(15,29,52,0.05)] transition hover:border-[#CBD7E8] hover:bg-[#f4f7fc] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2C5EAD] max-[360px]:min-h-[40px] max-[360px]:px-2'
          : 'home2-press inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg bg-white px-3 text-[14px] font-semibold whitespace-nowrap text-[#1c3d70] ring-1 ring-[#dfe5ee] transition hover:bg-[#f4f7fc] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2C5EAD]'
      }
    >
      {variant === 'desktop' && <Globe className="size-4 shrink-0 text-[#4d5b72]" aria-hidden="true" />}
      <span>{c.langSwitch}</span>
    </button>
  ) : null;

  const rightActions = signedIn ? (
    <div className={`${leadingAction ? '' : 'ml-auto '}flex shrink-0 items-center gap-2 max-[350px]:gap-1.5`}>
      {languageButton}
      {showDashboardAction && (
        <button
          type="button"
          onClick={onLogin}
          data-testid="home2-dashboard-link"
          className={
            variant === 'mobile'
              ? 'home2-press public-mobile-header__cta inline-flex min-h-[44px] items-center justify-center gap-1 rounded-[13px] border border-[#DCE4F0] bg-white px-3 text-[14px] font-semibold whitespace-nowrap text-[#1c3d70] shadow-[0_1px_3px_rgba(15,29,52,0.05)] transition hover:border-[#CBD7E8] hover:bg-[#f4f7fc] max-[360px]:min-h-[40px] max-[360px]:px-2.5'
              : 'home2-press flex min-h-11 items-center gap-1.5 rounded-lg bg-white px-4 text-[14px] font-semibold whitespace-nowrap text-[#1c3d70] ring-1 ring-[#cad8ef] transition hover:bg-[#f4f7fc]'
          }
        >
          {dashboardLabel}
        </button>
      )}
      {showNotificationsAction && (
        <button
          type="button"
          onClick={onNotifications ?? onLogin}
          aria-label={notificationsLabel}
          title={notificationsLabel}
          aria-current={notificationsActive ? 'page' : undefined}
          data-testid="unified-nav-notifications"
          className={
            cornerBadgeMode
              ? `taxpayer-mobile-nav__header-btn taxpayer-mobile-nav__notif-btn relative ${notificationsActive ? 'taxpayer-mobile-nav__header-btn--active' : ''}`.trim()
              : `${iconBtnBase} ${notificationsActive ? iconBtnActive : iconBtnIdle} ${unreadNotificationCount > 0 ? 'w-auto gap-1 px-2.5' : 'w-11'}`
          }
        >
          <Bell
            size={PUBLIC_MOBILE_ICON_SIZE}
            strokeWidth={PUBLIC_MOBILE_ICON_STROKE}
            className="size-5 shrink-0"
            aria-hidden="true"
          />
          {unreadNotificationCount > 0 && (
            <span
              className={
                cornerBadgeMode
                  ? 'taxpayer-mobile-nav__badge pointer-events-none absolute top-0.5 right-0.5 inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-full bg-[#2C5EAD] px-1 text-[14px] font-bold leading-none text-white'
                  : 'text-sm font-semibold leading-none'
              }
              aria-label={bn ? 'অপঠিত বিজ্ঞপ্তি' : 'Unread notifications'}
            >
              {unreadNotificationCount > 99 ? '99+' : unreadNotificationCount}
            </span>
          )}
        </button>
      )}
      {showProfileAction && (
        <button
          type="button"
          onClick={onProfile ?? onLogin}
          aria-label={profileLabel}
          title={profileLabel}
          aria-current={profileActive ? 'page' : undefined}
          data-testid="unified-nav-profile"
          className={`${iconBtnBase} w-11 ${profileActive ? iconBtnActive : iconBtnIdle}`}
        >
          <UserRound className="size-5 shrink-0" aria-hidden="true" />
        </button>
      )}
    </div>
  ) : (
    <div className="ml-auto flex shrink-0 items-center gap-2 max-[350px]:gap-1.5">
      {languageButton}
      <button
        type="button"
        onClick={onLogin}
        data-testid="home2-login-link"
        className={
          variant === 'mobile'
            ? 'home2-press public-mobile-header__cta inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-[13px] border border-[#DCE4F0] bg-white px-3.5 text-[14px] font-semibold whitespace-nowrap text-[#1c3d70] shadow-[0_1px_3px_rgba(15,29,52,0.05)] transition hover:border-[#CBD7E8] hover:bg-[#f4f7fc] max-[360px]:min-h-[40px] max-[360px]:px-2.5'
            : 'home2-press flex min-h-11 items-center gap-1.5 rounded-lg bg-white pr-3.5 pl-4 text-[14px] font-semibold text-[#1c3d70] ring-1 ring-[#cad8ef] transition hover:bg-[#f4f7fc]'
        }
      >
        {c.login}
        <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
      </button>
    </div>
  );

  if (variant === 'mobile') {
    const leadingGridClass = symmetricCenter
      ? 'taxpayer-mobile-header__inner mx-auto grid min-h-[64px] w-full max-w-[920px] grid-cols-[minmax(44px,1fr)_auto_minmax(44px,1fr)] items-center gap-2 px-3 py-2 sm:px-5 max-[380px]:grid-cols-[auto_minmax(0,1fr)_auto] max-[350px]:px-2'
      : 'taxpayer-mobile-header__inner mx-auto grid min-h-[64px] w-full max-w-[920px] grid-cols-[44px_minmax(0,1fr)_44px] items-center gap-2 px-3 py-2 sm:px-5 max-[350px]:px-2';

    return (
      <header
        role="banner"
        inert={inert}
        data-taxpay-own-inert={inert ? 'true' : 'false'}
        data-home2-view="chrome"
        data-testid="unified-top-nav"
        className={`home2-v2-type sticky top-0 z-30 border-b border-[#dfe5ee] bg-white text-[#0f1d34] transition-transform duration-200 ${className}`.trim()}
      >
        {leadingAction ? (
          <div className={leadingGridClass}>
            <div className="flex items-center justify-start">{leadingAction}</div>
            <div className="flex min-w-0 items-center justify-center">{brand}</div>
            <div className="flex items-center justify-end">{rightActions}</div>
          </div>
        ) : (
          <div className="mx-auto flex min-h-[64px] w-full max-w-[920px] items-center justify-between gap-2 px-3 py-2 sm:px-6 max-[350px]:gap-[5px] max-[350px]:px-2">
            {brand}
            {rightActions}
          </div>
        )}
      </header>
    );
  }

  return (
    <header
      role="banner"
      inert={inert}
      data-taxpay-own-inert={inert ? 'true' : 'false'}
      data-home2-view="chrome"
      data-testid="unified-top-nav"
      className={`home2-v2-type sticky top-0 z-30 border-b border-[#dfe5ee] bg-white text-[#0f1d34] ${className}`.trim()}
    >
      <div className="mx-auto grid h-16 w-full max-w-[1240px] grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-6 xl:px-8">
        {brand}
        <div className="flex items-center gap-2 justify-self-end">{rightActions}</div>
      </div>
    </header>
  );
}

export interface Home2DesktopFooterBarProps {
  logo: React.ReactNode;
  c: Copy;
  onAction: (action: Home2Action) => void;
}

const FOOTER_LINK_ICONS: Record<PublicFooterLinkAction, LucideIcon> = {
  status: SearchCheck,
  receipts: FileText,
  security: ShieldCheck,
  report: ShieldAlert,
  nbr: ArrowUpRight,
};

/**
 * Shared desktop public footer bar driven by PUBLIC_FOOTER_LINKS so Home2 and
 * supporting public pages stay aligned to one refined institutional footer.
 * Renders on a crisp white surface so official brand marks sit seamlessly without
 * rectangular cutout boxes, with zero language switcher clutter.
 */
export function Home2DesktopFooterBar({ logo, c, onAction }: Home2DesktopFooterBarProps) {
  const bn = c.langSwitch === 'English';
  return (
    <footer role="contentinfo" data-home2-view="chrome" className="home2-v2-type border-t border-[#dfe5ee] bg-white">
      <div className="mx-auto w-full max-w-[1240px] py-4 pr-32 pl-6 min-[1460px]:px-8">
        <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-2 border-b border-[#edf1f7] pb-3.5">
          <div className="flex shrink-0 items-center gap-3">
            <img
              src={nbrArtwork}
              alt="Government of Bangladesh emblem"
              width={793}
              height={157}
              className="block size-[30px] shrink-0 object-cover object-left"
            />
            <span className="h-6 w-px shrink-0 bg-[#dfe5ee]" aria-hidden="true" />
            {logo}
          </div>
          <nav aria-label="Footer" className="flex flex-wrap items-center gap-x-0.5 gap-y-1">
            {PUBLIC_FOOTER_LINKS.map((item) =>
              item.externalHref ? (
                <a
                  key={item.action}
                  href={item.externalHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 py-1.5 text-[14px] font-medium whitespace-nowrap text-[#3e4b62] transition hover:bg-[#f4f7fc] hover:text-[#0f1d34]"
                >
                  {bn ? item.labelBn : item.labelEn}
                  <ArrowUpRight className="size-3.5 shrink-0 text-[#5d697e]" aria-hidden="true" />
                </a>
              ) : (
                <button
                  key={item.action}
                  type="button"
                  onClick={() => onAction(item.action)}
                  className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 py-1.5 text-[14px] font-medium whitespace-nowrap text-[#3e4b62] transition hover:bg-[#f4f7fc] hover:text-[#0f1d34]"
                >
                  {bn ? item.labelBn : item.labelEn}
                </button>
              ),
            )}
          </nav>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 pt-3">
          <p className="text-[14px] leading-snug text-[#4d5b72]">{c.footer.tagline}</p>
          <p className="text-[14px] leading-snug text-[#5d697e]">{c.footer.copyright}</p>
        </div>
      </div>
    </footer>
  );
}

export type PublicBottomNavKey = 'home' | 'guide' | 'report' | null;

/**
 * Scroll-compaction hook for Home2 and public supporting mobile views (< 960px).
 * Matches the logged-in mobile navigation scroll behavior and automatically
 * pauses compaction while text inputs or navigation drawers are active.
 */
export function usePublicMobileNavCompact({ disabled = false }: { disabled?: boolean } = {}) {
  const [compact, setCompact] = useState(false);
  const scrollStateRef = useRef(createInitialMobileNavScrollState(0));
  const disabledRef = useRef(disabled);
  const inputFocusedRef = useRef(false);

  useEffect(() => {
    disabledRef.current = disabled;
    if (disabled) {
      scrollStateRef.current = createInitialMobileNavScrollState(typeof window !== 'undefined' ? window.scrollY : 0);
      setCompact(false);
    }
  }, [disabled]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    scrollStateRef.current = createInitialMobileNavScrollState(window.scrollY);
    const isInput = (target: EventTarget | null) =>
      target instanceof HTMLElement && Boolean(target.closest('input, textarea, select, [contenteditable="true"]'));

    const onScroll = () => {
      const next = stepMobileNavScrollState(scrollStateRef.current, {
        scrollY: window.scrollY,
        isDesktop: window.matchMedia('(min-width: 960px)').matches,
        disabled: disabledRef.current || inputFocusedRef.current,
      });
      const prevCompact = scrollStateRef.current.compact;
      scrollStateRef.current = next;
      if (next.compact !== prevCompact) {
        setCompact(next.compact);
      }
    };

    const onResize = () => {
      if (window.innerWidth >= 960) {
        scrollStateRef.current = createInitialMobileNavScrollState(window.scrollY);
        setCompact(false);
      }
    };

    const onFocusIn = (event: FocusEvent) => {
      const focused = isInput(event.target);
      inputFocusedRef.current = focused;
      if (focused) {
        scrollStateRef.current = createInitialMobileNavScrollState(window.scrollY);
        setCompact(false);
      }
    };

    const onFocusOut = () => {
      window.requestAnimationFrame(() => {
        inputFocusedRef.current = isInput(document.activeElement);
      });
    };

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
  }, []);

  const resetCompact = () => {
    scrollStateRef.current = createInitialMobileNavScrollState(0);
    setCompact(false);
  };

  return { compact, resetCompact };
}

/**
 * Bordered top-left mobile menu trigger shown on logged-in Home/public mobile headers.
 */
export function PublicMobileMenuButton({
  bn,
  expanded,
  onClick,
}: {
  bn: boolean;
  expanded: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={bn ? 'মেনু খুলুন' : 'Open menu'}
      aria-haspopup="dialog"
      aria-expanded={expanded}
      data-mobile-dock-more="true"
      className="public-mobile-header__icon-btn"
    >
      <Menu size={PUBLIC_MOBILE_ICON_SIZE} strokeWidth={PUBLIC_MOBILE_ICON_STROKE} aria-hidden="true" />
    </button>
  );
}

/**
 * Unified floating public mobile bottom navigation shared by Home2 mobile views
 * and public supporting routes: matches the approved logged-in floating pill
 * design (Home | Guide | Report inside a white floating pill + separate blue
 * '+ Pay tax' primary CTA).
 */
export function PublicMobileBottomNav({
  c,
  activeKey,
  ariaLabel,
  onAction,
}: {
  c: Copy;
  activeKey: PublicBottomNavKey;
  ariaLabel?: string;
  onAction: (action: Home2Action) => void;
}) {
  const bn = c.langSwitch === 'English';
  const tabs: readonly { key: Exclude<PublicBottomNavKey, null>; icon: LucideIcon; label: string; action: Home2Action }[] = [
    { key: 'home', icon: Home, label: c.nav.home, action: 'home' },
    { key: 'guide', icon: CircleHelp, label: c.nav.guideShort, action: 'guide' },
    { key: 'report', icon: ShieldAlert, label: c.nav.report, action: 'report' },
  ];

  return (
    <nav
      aria-label={ariaLabel ?? (bn ? 'মোবাইল প্রধান নেভিগেশন' : 'Mobile primary navigation')}
      data-home2-view="chrome"
      data-testid="public-unified-bottom-nav"
      className="home2-v2-type public-mobile-dock"
    >
      <div className="public-mobile-dock__pill">
        {tabs.map((tab, index) => {
          const active = activeKey === tab.key;
          const Icon = tab.icon;
          return (
            <React.Fragment key={tab.key}>
              {index > 0 && <span aria-hidden="true" className="public-mobile-dock__divider" />}
              <button
                type="button"
                onClick={() => onAction(tab.action)}
                aria-current={active ? 'page' : undefined}
                className={`public-mobile-dock__tab${active ? ' public-mobile-dock__tab--active' : ''}`}
              >
                <Icon size={PUBLIC_MOBILE_ICON_SIZE} strokeWidth={PUBLIC_MOBILE_ICON_STROKE} aria-hidden="true" />
                <span className="public-mobile-dock__label">{tab.label}</span>
              </button>
            </React.Fragment>
          );
        })}
      </div>
      <button
        type="button"
        onClick={() => onAction('pay')}
        aria-label={bn ? 'কর পরিশোধ করুন' : 'Pay tax'}
        className="public-mobile-dock__pay"
        data-mobile-dock-pay="true"
      >
        <Plus size={PUBLIC_MOBILE_ICON_SIZE} strokeWidth={2.15} aria-hidden="true" />
        <span>{bn ? 'কর পরিশোধ' : 'Pay tax'}</span>
      </button>
    </nav>
  );
}

/**
 * Scroll-down floating corner bordered icon navigation for Home2 and public mobile views:
 * - Logged out: Top-right Login, Bottom-left Home, Bottom-right '+' (no top-left icon)
 * - Logged in: Top-left Menu, Top-right Dashboard, Bottom-left Home, Bottom-right '+'
 */
export function PublicMobileCompactNav({
  c,
  signedIn,
  activeKey,
  menuOpen = false,
  onOpenMenu,
  onAction,
  onResetCompact,
}: {
  c: Copy;
  signedIn: boolean;
  activeKey: PublicBottomNavKey;
  menuOpen?: boolean;
  onOpenMenu?: () => void;
  onAction: (action: Home2Action) => void;
  onResetCompact?: () => void;
}) {
  const bn = c.langSwitch === 'English';

  const handleHome = () => {
    onResetCompact?.();
    if (resolvePublicCompactHomeAction(activeKey) === 'scroll-top') {
      const prefersReduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: prefersReduced ? 'auto' : 'smooth' });
    } else {
      onAction('home');
    }
  };

  return (
    <nav
      aria-label={bn ? 'সংক্ষিপ্ত নেভিগেশন' : 'Compact navigation'}
      data-home2-view="chrome"
      data-testid="public-mobile-compact-nav"
      className="home2-v2-type public-mobile-corners"
    >
      {signedIn && onOpenMenu && (
        <button
          type="button"
          onClick={onOpenMenu}
          aria-label={bn ? 'মেনু খুলুন' : 'Open menu'}
          aria-haspopup="dialog"
          aria-expanded={menuOpen}
          data-mobile-dock-more="true"
          className="public-mobile-corner public-mobile-corner--top-left"
        >
          <Menu size={PUBLIC_MOBILE_ICON_SIZE} strokeWidth={PUBLIC_MOBILE_ICON_STROKE} aria-hidden="true" />
        </button>
      )}
      <button
        type="button"
        onClick={() => onAction('login')}
        aria-label={signedIn ? (bn ? 'ড্যাশবোর্ড' : 'Dashboard') : c.login}
        data-testid={signedIn ? 'home2-dashboard-link' : 'home2-compact-login'}
        className="public-mobile-corner public-mobile-corner--top-right public-mobile-corner--accent"
      >
        {signedIn ? (
          <LayoutDashboard size={PUBLIC_MOBILE_ICON_SIZE} strokeWidth={PUBLIC_MOBILE_ICON_STROKE} aria-hidden="true" />
        ) : (
          <LogIn size={PUBLIC_MOBILE_ICON_SIZE} strokeWidth={PUBLIC_MOBILE_ICON_STROKE} aria-hidden="true" />
        )}
      </button>
      <button
        type="button"
        onClick={handleHome}
        aria-label={c.nav.home}
        aria-current={activeKey === 'home' ? 'page' : undefined}
        className="public-mobile-corner public-mobile-corner--bottom-left public-mobile-corner--accent"
      >
        <Home size={PUBLIC_MOBILE_ICON_SIZE} strokeWidth={PUBLIC_MOBILE_ICON_STROKE} aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={() => onAction('pay')}
        aria-label={bn ? 'কর পরিশোধ করুন' : 'Pay tax'}
        data-mobile-dock-pay="true"
        className="public-mobile-corner public-mobile-corner--bottom-right public-mobile-corner--pay"
      >
        <Plus size={PUBLIC_MOBILE_ICON_SIZE} strokeWidth={2.15} aria-hidden="true" />
      </button>
    </nav>
  );
}

/**
 * Unified mobile/tablet public footer shared by Home2 and every public supporting
 * page. Combines quick links and the official NBR + Sohojkor colophon inside one
 * crisp pure-white card so logos blend seamlessly with zero language-switch clutter.
 */
export function PublicMobileFooter({
  c,
  onAction,
  embedded = false,
}: {
  c: Copy;
  onAction: (action: Home2Action) => void;
  embedded?: boolean;
}) {
  const bn = c.langSwitch === 'English';
  const links = PUBLIC_FOOTER_LINKS;
  return (
    <footer
      role="contentinfo"
      data-home2-view="chrome"
      className={
        embedded
          ? 'home2-v2-type w-full space-y-3 pt-1 pb-2'
          : 'home2-v2-type mx-auto w-full max-w-[920px] space-y-3 px-4 pt-3 pb-[calc(120px+env(safe-area-inset-bottom))] sm:px-6'
      }
    >
      <div className="overflow-hidden rounded-[20px] bg-white ring-1 ring-[#dfe5ee]">
        <nav
          aria-label="Footer"
          className="grid grid-cols-1 divide-y divide-[#edf1f7]"
        >
          {links.map((item) => {
            const Icon = FOOTER_LINK_ICONS[item.action];
            const label = bn ? item.labelBn : item.labelEn;
            const linkClass =
              'group flex min-h-12 w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-[#f7f9fc] active:bg-[#eff4fb]';
            const inner = (
              <>
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[#f4f7fc] text-[#1c3d70] transition group-hover:bg-[#e6edf8]">
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1 text-[14px] font-semibold text-[#0f1d34]">{label}</span>
                {item.externalHref ? (
                  <ArrowUpRight className="size-4 shrink-0 text-[#5d697e] transition group-hover:text-[#1c3d70]" aria-hidden="true" />
                ) : (
                  <ChevronRight className="size-4 shrink-0 text-[#5d697e] transition group-hover:translate-x-0.5 group-hover:text-[#1c3d70]" aria-hidden="true" />
                )}
              </>
            );
            return item.externalHref ? (
              <a
                key={item.action}
                href={item.externalHref}
                target="_blank"
                rel="noopener noreferrer"
                className={linkClass}
              >
                {inner}
              </a>
            ) : (
              <button
                key={item.action}
                type="button"
                onClick={() => onAction(item.action)}
                className={linkClass}
              >
                {inner}
              </button>
            );
          })}
        </nav>
      </div>

      <div
        data-testid="public-footer-brand-box"
        className="flex items-center justify-between gap-3 rounded-[20px] bg-white px-4 py-3.5 ring-1 ring-[#dfe5ee] sm:gap-4 sm:px-5"
      >
        <div className="flex shrink-0 items-center gap-2.5 sm:gap-3">
          <img
            src={nbrArtwork}
            alt="Government of Bangladesh emblem"
            width={793}
            height={157}
            className="block size-[26px] shrink-0 object-cover object-left sm:size-[30px]"
          />
          <span className="h-5 w-px shrink-0 bg-[#dfe5ee] sm:h-6" aria-hidden="true" />
          <Logo size="sm" />
        </div>
        <p className="min-w-0 text-right text-[14px] leading-snug text-[#4d5b72] sm:whitespace-nowrap">
          {c.footer.tagline}
          <span className="mx-1.5 text-[#c4cfdf] sm:mx-2" aria-hidden="true">·</span>
          <span className="text-[#5d697e]">{c.footer.copyright}</span>
        </p>
      </div>
    </footer>
  );
}

/**
 * Unified public page container shared by User guide, Report a problem,
 * Payment terms (Glossary), and Payment-head reference.
 */
export function PublicPageShell({
  as = 'div',
  narrow = false,
  className = '',
  children,
  ...rest
}: React.HTMLAttributes<HTMLElement> & {
  as?: 'div' | 'section';
  narrow?: boolean;
}) {
  const Tag = as;
  return (
    <Tag
      data-public-page-shell="true"
      className={[
        'home2-v2-type mx-auto flex w-full flex-col gap-4 sm:gap-5',
        narrow ? 'max-w-[820px]' : 'max-w-[1240px]',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    >
      {children}
    </Tag>
  );
}

/**
 * Unified public page header card providing consistent eyebrow, H1 typography,
 * subtitle, metadata, and optional actions across every public supporting page.
 */
export function PublicPageHeader({
  eyebrow,
  title,
  titleId,
  description,
  meta,
  actions,
  children,
  className = '',
}: {
  eyebrow?: string;
  title: string;
  titleId?: string;
  description?: string;
  meta?: React.ReactNode;
  actions?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <header
      data-public-page-header="true"
      className={['rounded-[20px] bg-white p-4 ring-1 ring-[#dfe5ee] sm:p-5', className].filter(Boolean).join(' ')}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
        <div className="min-w-0 flex-1 space-y-1.5">
          {eyebrow && (
            <p className="text-[14px] font-semibold text-[#1c3d70]">
              {eyebrow}
            </p>
          )}
          <h1
            id={titleId}
            className="text-[24px] leading-tight font-bold tracking-[-0.02em] text-[#0f1d34] sm:text-[30px]"
          >
            {title}
          </h1>
          {description && (
            <p className="max-w-[68ch] text-[14px] leading-relaxed text-[#4d5b72] sm:text-[15px]">
              {description}
            </p>
          )}
          {meta}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children && <div className="mt-5 border-t border-[#e8edf5] pt-5">{children}</div>}
    </header>
  );
}
