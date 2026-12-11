import React from 'react';
import { ArrowRight, ArrowUpRight, Globe } from 'lucide-react';
import nbrArtwork from '../../assets/nbr-original-ws01.png';
import { SiteLogo } from './SiteLogo';
import type { Copy } from '../screens/home2/i18n';
import type { Home2Action } from '../screens/home2/shared';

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
  onToggleLang: () => void;
  onLogin: () => void;
}

/**
 * Shared public Home2 header bar (desktop & mobile/tablet) ensuring empty
 * center, official brand on the left, and language + Log in/Dashboard on right.
 */
export function Home2HeaderBar({
  variant,
  brand,
  c,
  signedIn,
  onToggleLang,
  onLogin,
}: Home2HeaderBarProps) {
  const accountLabel = signedIn
    ? c.langSwitch === 'English'
      ? 'ড্যাশবোর্ড'
      : 'Dashboard'
    : c.login;

  if (variant === 'mobile') {
    return (
      <header
        role="banner"
        className="home2-v2-type sticky top-0 z-30 border-b border-[#dfe5ee] bg-white/95 backdrop-blur-xl"
      >
        <div
          className="mx-auto flex w-full max-w-[920px] items-center justify-between gap-2 px-3 py-2.5 sm:px-6 max-[350px]:gap-[5px] max-[350px]:px-2"
          style={signedIn ? { flexWrap: 'wrap' } : undefined}
        >
          {brand}
          <div className="ml-auto flex shrink-0 items-center gap-1.5 max-[350px]:gap-1">
            <button
              type="button"
              onClick={onToggleLang}
              aria-label={c.langSwitchLabel}
              className="flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-[14px] font-semibold whitespace-nowrap text-[#0f1d34] transition hover:bg-[#f4f6fa] max-[360px]:min-h-9 max-[360px]:px-1 max-[360px]:text-[13px] max-[350px]:px-0"
            >
              <Globe className="size-4 shrink-0 text-[#5d697e]" aria-hidden="true" />
              {c.langSwitch}
            </button>
            <button
              type="button"
              onClick={onLogin}
              className="home2-press flex min-h-10 items-center gap-1 rounded-lg bg-white px-3 text-[14px] font-semibold whitespace-nowrap text-[#1c3d70] ring-1 ring-[#cad8ef] transition hover:bg-[#f4f7fc] max-[360px]:min-h-9 max-[360px]:px-2 max-[360px]:text-[13px] max-[350px]:px-[7px]"
            >
              {accountLabel}
              <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>
    );
  }

  return (
    <header
      role="banner"
      className="home2-v2-type sticky top-0 z-30 border-b border-[#dfe5ee] bg-white/95 backdrop-blur-xl"
    >
      <div className="mx-auto grid h-16 w-full max-w-[1240px] grid-cols-[minmax(0,1fr)_auto] items-center gap-4 px-6 xl:px-8">
        {brand}
        <div className="flex items-center gap-2 justify-self-end">
          <button
            type="button"
            onClick={onToggleLang}
            aria-label={c.langSwitchLabel}
            className="flex min-h-11 items-center gap-2 rounded-lg px-3 text-[14px] font-semibold text-[#0f1d34] transition hover:bg-[#f4f6fa]"
          >
            <Globe className="size-4 text-[#5d697e]" aria-hidden="true" />
            {c.langSwitch}
          </button>
          <button
            type="button"
            onClick={onLogin}
            className="home2-press flex min-h-11 items-center gap-1.5 rounded-lg bg-white pr-3.5 pl-4 text-[14px] font-semibold text-[#1c3d70] ring-1 ring-[#cad8ef] transition hover:bg-[#f4f7fc]"
          >
            {accountLabel}
            <ArrowRight className="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
}

export interface Home2DesktopFooterBarProps {
  logo: React.ReactNode;
  c: Copy;
  onAction: (action: Home2Action) => void;
}

/**
 * Shared desktop public footer bar driven by PUBLIC_FOOTER_LINKS so Home2 and
 * supporting public pages stay aligned to one link & copy metadata owner.
 */
export function Home2DesktopFooterBar({ logo, c, onAction }: Home2DesktopFooterBarProps) {
  const bn = c.langSwitch === 'English';
  return (
    <footer role="contentinfo" className="home2-v2-type border-t border-[#dfe5ee] bg-white">
      <div className="mx-auto flex w-full max-w-[1240px] flex-wrap items-center justify-between gap-x-2 gap-y-2 py-3 pr-16 pl-4 xl:flex-nowrap xl:pr-20 xl:pl-6">
        <div className="flex shrink-0 items-center gap-2">
          {logo}
          <span className="h-6 w-px bg-[#dfe5ee]" aria-hidden="true" />
          <p className="max-w-[110px] text-[14px] leading-tight text-[#4d5b72]">{c.footer.tagline}</p>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap items-center gap-x-0.5 xl:flex-nowrap">
          {PUBLIC_FOOTER_LINKS.map((item) => (
            <button
              key={item.action}
              type="button"
              onClick={() => onAction(item.action)}
              className="flex min-h-10 items-center gap-0.5 rounded-md px-1 py-1.5 text-[14px] font-medium whitespace-nowrap text-[#3e4b62] transition hover:bg-[#f4f6fa] hover:text-[#0f1d34]"
            >
              {bn ? item.labelBn : item.labelEn}
              {item.externalHref && <ArrowUpRight className="size-3.5 shrink-0" aria-hidden="true" />}
            </button>
          ))}
        </nav>
        <div className="shrink-0 text-[14px] whitespace-nowrap text-[#4d5b72]">
          <p>{c.footer.copyright}</p>
        </div>
      </div>
    </footer>
  );
}
