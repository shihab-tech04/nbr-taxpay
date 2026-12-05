import type { ReactNode } from 'react'
import { useTaxState } from '../../../services/taxState'
import { canonicalHomeUrl } from '../../../services/routeContract'
import { SiteLogo } from '../../layout/SiteLogo'
import nbrArtwork from '../../../assets/nbr-original-ws01.png'

export function Home2BrandLink({children,className,testId}:{children:ReactNode;className:string;testId?:string}) {
  const {language,navigate}=useTaxState()
  return <a data-testid={testId} className={className} href={canonicalHomeUrl(import.meta.env.BASE_URL, language)} aria-label={language==='bn'?'সহজকর মূল পাতা':'Sohojkor home'} onClick={event=>{
    if(event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
    event.preventDefault();navigate('home-2');
  }}>{children}</a>
}

// Original user-supplied NBR Illustrator artwork, rendered without redrawing.
// Source SHA-256: 248e2cdefa3250c09494a4605d3a679aa1744f2fb2d87b9919aba1a069a753ff.
// Only the Sohojkor wordmark is managed by the existing branding CMS.
export function HeaderBrand() {
  return <Home2BrandLink testId="home2-header-brand" className="flex min-w-0 max-w-full shrink-0 items-center gap-2 min-[960px]:gap-3">
    <img data-testid="home2-nbr-logo" src={nbrArtwork} alt="National Board of Revenue, Bangladesh — জাতীয় রাজস্ব বোর্ড, বাংলাদেশ" width={793} height={157} className="block h-auto w-[150px] shrink-0 object-contain min-[960px]:w-[202px]" />
    <span data-testid="home2-brand-divider" aria-hidden="true" className="h-8 w-px shrink-0 bg-[#dfe5ee] min-[960px]:h-10" />
    <SiteLogo data-testid="home2-sohojkor-logo" alt="সহজকর — আমার করেই গড়ব স্বদেশ" className="block h-9 w-[78px] shrink-0 object-contain object-left min-[960px]:h-12 min-[960px]:w-[128px]" />
  </Home2BrandLink>
}

// Mobile-only emblem crop from the original government artwork; desktop remains unchanged.
export function MobileHeaderBrand() {
  return <Home2BrandLink testId="home2-header-brand" className="flex min-w-0 max-w-full shrink-0 items-center gap-2 max-[350px]:gap-[5px]">
    <img data-testid="home2-nbr-logo" src={nbrArtwork} alt="Government of Bangladesh emblem" width={793} height={157} className="block size-[34px] shrink-0 object-cover object-left max-[350px]:size-[29px]" />
    <span data-testid="home2-brand-divider" aria-hidden="true" className="h-[29px] w-px shrink-0 bg-[#dfe5ee]" />
    <SiteLogo data-testid="home2-sohojkor-logo" alt="সহজকর — আমার করেই গড়ব স্বদেশ" className="block h-9 w-[90px] shrink-0 object-contain object-left max-[350px]:w-[79px]" />
  </Home2BrandLink>
}
