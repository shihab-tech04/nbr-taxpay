import nbrArtwork from '../../assets/nbr-original-ws01.png';
import { SiteLogo } from './SiteLogo';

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
