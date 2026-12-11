import React from 'react';
import { ArrowRight, ArrowUpRight, Bell, CalendarCheck, ChevronRight, CircleHelp, FilePen, House, MessageCircle, ShieldAlert, ShieldCheck, UserRound, Wallet, type LucideIcon } from 'lucide-react';
import nbrArtwork from '../../assets/nbr-original-ws01.png';
import { SiteLogo } from './SiteLogo';
import type { Copy } from '../screens/home2/i18n';
import { Home2HelpMenu, Logo, type Home2Action } from '../screens/home2/shared';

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
    hideWhenSignedInOnSupporting: true,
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

export interface PublicBrandLockupProps {
  variant: 'home2-desktop' | 'home2-mobile' | 'public-header';
}

/**
 * Single reusable official NBR + Sohojkor brand lockup shared across Home2 and
 * public supporting headers (User guide, Report, Glossary, Verify).
 * Preserves original Illustrator NBR artwork and CMS-managed SiteLogo.
 */
export function PublicBrandLockup({ variant }: PublicBrandLockupProps) {
  if (variant === 'home2-mobile') {
    return (
      <>
        <img
          data-testid="home2-nbr-logo"
          src={nbrArtwork}
          alt="Government of Bangladesh emblem"
          width={793}
          height={157}
          className="block size-[34px] shrink-0 object-cover object-left max-[350px]:size-[29px]"
        />
        <span
          data-testid="home2-brand-divider"
          aria-hidden="true"
          className="h-[29px] w-px shrink-0 bg-[#dfe5ee]"
        />
        <SiteLogo
          data-testid="home2-sohojkor-logo"
          alt="সহজকর — আমার করেই গড়ব স্বদেশ"
          className="block h-9 w-[90px] shrink-0 object-contain object-left max-[350px]:w-[79px]"
        />
      </>
    );
  }

  if (variant === 'public-header') {
    return (
      <>
        <img
          src={nbrArtwork}
          alt="National Board of Revenue, Bangladesh — জাতীয় রাজস্ব বোর্ড, বাংলাদেশ"
          width={793}
          height={157}
          className="public-home-nbr-logo"
        />
        <span className="public-home-brand__divider" aria-hidden="true" />
        <span className="public-home-brand__copy">
          <SiteLogo className="public-home-wordmark" alt="সহজকর — আমার করেই গড়ব স্বদেশ" />
        </span>
      </>
    );
  }

  return (
    <>
      <img
        data-testid="home2-nbr-logo"
        src={nbrArtwork}
        alt="National Board of Revenue, Bangladesh — জাতীয় রাজস্ব বোর্ড, বাংলাদেশ"
        width={793}
        height={157}
        className="block h-auto w-[150px] shrink-0 object-contain min-[960px]:w-[202px]"
      />
      <span
        data-testid="home2-brand-divider"
        aria-hidden="true"
        className="h-8 w-px shrink-0 bg-[#dfe5ee] min-[960px]:h-10"
      />
      <SiteLogo
        data-testid="home2-sohojkor-logo"
        alt="সহজকর — আমার করেই গড়ব স্বদেশ"
        className="block h-9 w-[78px] shrink-0 object-contain object-left min-[960px]:h-12 min-[960px]:w-[128px]"
      />
    </>
  );
}

export interface Home2HeaderBarProps {
  variant: 'desktop' | 'mobile';
  brand: React.ReactNode;
  c: Copy;
  signedIn: boolean;
  onLogin: () => void;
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
 * - Left: 2 official logos (Government/NBR + Sohojkor)
 * - Right (signed in): Notification icon + Profile icon
 * - Right (signed out): Log in action
 * - No language switching in the top bar (available in sidebar, More drawer, and public footer)
 */
export function Home2HeaderBar({
  variant,
  brand,
  c,
  signedIn,
  onLogin,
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

  const iconBtnBase =
    'inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border text-[#0f1d34] transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2C5EAD]';
  const iconBtnIdle = 'border-[#dfe5ee] bg-white hover:bg-[#f4f6fa]';
  const iconBtnActive = 'border-[#2C5EAD]/30 bg-[#eaf2ff] text-[#1e4484]';

  const rightActions = signedIn ? (
    <div className="ml-auto flex shrink-0 items-center gap-2">
      <button
        type="button"
        onClick={onNotifications ?? onLogin}
        aria-label={notificationsLabel}
        title={notificationsLabel}
        aria-current={notificationsActive ? 'page' : undefined}
        data-testid="unified-nav-notifications"
        className={`${iconBtnBase} ${notificationsActive ? iconBtnActive : iconBtnIdle} ${unreadNotificationCount > 0 ? 'w-auto gap-1 px-2.5' : 'w-11'}`}
      >
        <Bell className="size-5 shrink-0" aria-hidden="true" />
        {unreadNotificationCount > 0 && (
          <span
            className="text-sm font-semibold leading-none"
            aria-label={bn ? 'অপঠিত বিজ্ঞপ্তি' : 'Unread notifications'}
          >
            {unreadNotificationCount}
          </span>
        )}
      </button>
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
    </div>
  ) : (
    <div className="ml-auto flex shrink-0 items-center gap-2">
      <button
        type="button"
        onClick={onLogin}
        className={
          variant === 'mobile'
            ? 'home2-press flex min-h-10 items-center gap-1 rounded-lg bg-white px-3 text-[14px] font-semibold whitespace-nowrap text-[#1c3d70] ring-1 ring-[#cad8ef] transition hover:bg-[#f4f7fc] max-[360px]:min-h-9 max-[360px]:px-2 max-[360px]:text-[13px]'
            : 'home2-press flex min-h-11 items-center gap-1.5 rounded-lg bg-white pr-3.5 pl-4 text-[14px] font-semibold text-[#1c3d70] ring-1 ring-[#cad8ef] transition hover:bg-[#f4f7fc]'
        }
      >
        {c.login}
        <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
      </button>
    </div>
  );

  if (variant === 'mobile') {
    return (
      <header
        role="banner"
        inert={inert}
        data-home2-view="chrome"
        data-testid="unified-top-nav"
        className={`home2-v2-type sticky top-0 z-30 border-b border-[#dfe5ee] bg-white/95 text-[#0f1d34] backdrop-blur-xl ${className}`.trim()}
      >
        <div className="mx-auto flex min-h-[60px] w-full max-w-[920px] items-center justify-between gap-2 px-3 py-2 sm:px-6 max-[350px]:gap-[5px] max-[350px]:px-2">
          {brand}
          {rightActions}
        </div>
      </header>
    );
  }

  return (
    <header
      role="banner"
      inert={inert}
      data-home2-view="chrome"
      data-testid="unified-top-nav"
      className={`home2-v2-type sticky top-0 z-30 border-b border-[#dfe5ee] bg-white/95 text-[#0f1d34] backdrop-blur-xl ${className}`.trim()}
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
  status: CalendarCheck,
  receipts: FilePen,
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
            {PUBLIC_FOOTER_LINKS.map((item) => (
              <button
                key={item.action}
                type="button"
                onClick={() => onAction(item.action)}
                className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 py-1.5 text-[14px] font-medium whitespace-nowrap text-[#3e4b62] transition hover:bg-[#f4f7fc] hover:text-[#0f1d34]"
              >
                {bn ? item.labelBn : item.labelEn}
                {item.externalHref && <ArrowUpRight className="size-3.5 shrink-0 text-[#5d697e]" aria-hidden="true" />}
              </button>
            ))}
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

function PublicBottomNavItem({
  icon: Icon,
  label,
  active,
  onClick,
  wide = false,
}: {
  icon: LucideIcon;
  label: string;
  active?: boolean;
  onClick: () => void;
  wide?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={
        'flex flex-col items-center gap-1 rounded-lg text-center text-[11px] font-semibold transition ' +
        (wide
          ? 'min-w-0 max-w-[96px] px-1.5 py-1 max-[359px]:max-w-[80px] max-[359px]:px-1 max-[359px]:py-0.5 max-[359px]:gap-0.5 max-[359px]:leading-[12px] '
          : 'min-w-14 px-1.5 py-1 ') +
        (active ? 'text-[#1c3d70]' : 'text-[#5d697e]')
      }
    >
      <span className={'grid h-7 w-11 place-items-center rounded-full ' + (active ? 'bg-[#e6edf8]' : '')}>
        <Icon className="size-[19px]" strokeWidth={active ? 2.2 : 1.8} />
      </span>
      {label}
    </button>
  );
}

/**
 * Single 5-slot mobile/tablet bottom navigation bar shared by Home2 and every
 * public supporting route (User guide, Report a problem, Payment terms,
 * Head catalogue). Eliminates split public mobile docks.
 */
export function PublicMobileBottomNav({
  c,
  activeKey,
  onAction,
}: {
  c: Copy;
  activeKey: PublicBottomNavKey;
  onAction: (action: Home2Action) => void;
}) {
  const open = (action: Home2Action) => () => onAction(action);
  return (
    <nav
      aria-label={c.nav.home}
      data-home2-view="chrome"
      data-testid="public-unified-bottom-nav"
      className="home2-v2-type fixed inset-x-0 bottom-0 z-30 border-t border-[#dfe5ee] bg-white/95 px-2 pb-[max(8px,env(safe-area-inset-bottom))] backdrop-blur-xl"
    >
      <div className="mx-auto flex min-h-[58px] w-full max-w-[640px] items-center justify-around">
        <PublicBottomNavItem icon={House} label={c.nav.home} active={activeKey === 'home'} onClick={open('home')} />
        <PublicBottomNavItem icon={Wallet} label={c.payTax} onClick={open('pay')} wide />
        <PublicBottomNavItem icon={CircleHelp} label={c.nav.guideShort} active={activeKey === 'guide'} onClick={open('guide')} />
        <PublicBottomNavItem icon={ShieldAlert} label={c.nav.report} active={activeKey === 'report'} onClick={open('report')} />
        <Home2HelpMenu
          c={c}
          onAction={onAction}
          triggerClass="flex min-w-14 flex-col items-center gap-1 rounded-lg px-1.5 py-1 text-[11px] font-semibold text-[#5d697e]"
        >
          <span className="grid h-7 w-11 place-items-center rounded-full">
            <MessageCircle className="size-[19px]" strokeWidth={1.8} aria-hidden />
          </span>
          {c.nav.help}
        </Home2HelpMenu>
      </div>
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
  const links = PUBLIC_FOOTER_LINKS.filter((item) => item.action !== 'report');
  return (
    <footer
      role="contentinfo"
      data-home2-view="chrome"
      className={
        embedded
          ? 'home2-v2-type w-full space-y-3 pt-1 pb-2'
          : 'home2-v2-type mx-auto w-full max-w-[920px] space-y-3 px-4 pt-3 pb-28 sm:px-6'
      }
    >
      <div className="overflow-hidden rounded-[20px] bg-white ring-1 ring-[#dfe5ee]">
        <nav
          aria-label="Footer"
          className="grid grid-cols-1 divide-y divide-[#edf1f7] sm:grid-cols-2 sm:divide-y-0"
        >
          {links.map((item, i) => {
            const Icon = FOOTER_LINK_ICONS[item.action];
            const label = bn ? item.labelBn : item.labelEn;
            return (
              <button
                key={item.action}
                type="button"
                onClick={() => onAction(item.action)}
                className={
                  'group flex min-h-12 w-full items-center gap-3 px-4 py-3 text-left transition hover:bg-[#f7f9fc] active:bg-[#eff4fb] ' +
                  (i >= 2 ? 'sm:border-t sm:border-[#edf1f7] ' : '') +
                  (i % 2 === 1 ? 'sm:border-l sm:border-[#edf1f7]' : '')
                }
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[#f4f7fc] text-[#1c3d70] transition group-hover:bg-[#e6edf8]">
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1 text-[14px] font-semibold text-[#0f1d34]">{label}</span>
                {item.externalHref ? (
                  <ArrowUpRight className="size-4 shrink-0 text-[#5d697e] transition group-hover:text-[#1c3d70]" aria-hidden="true" />
                ) : (
                  <ChevronRight className="size-4 shrink-0 text-[#5d697e] transition group-hover:translate-x-0.5 group-hover:text-[#1c3d70]" aria-hidden="true" />
                )}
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
        'home2-v2-type mx-auto w-full space-y-5',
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
      className={['rounded-[20px] bg-white p-5 ring-1 ring-[#dfe5ee] sm:p-6', className].filter(Boolean).join(' ')}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
        <div className="min-w-0 flex-1 space-y-1.5">
          {eyebrow && (
            <p className="text-[12px] font-semibold tracking-[0.04em] text-[#1c3d70] uppercase">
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
