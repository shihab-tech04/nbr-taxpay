import type { ReactNode } from 'react'
import { useTaxState } from '../../../services/taxState'
import { canonicalHomeUrl } from '../../../services/routeContract'
import { PublicBrandLockup } from '../../layout/PublicShellShared'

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
    <PublicBrandLockup variant="home2-desktop" />
  </Home2BrandLink>
}

// Mobile-only emblem crop from the original government artwork; desktop remains unchanged.
export function MobileHeaderBrand() {
  return <Home2BrandLink testId="home2-header-brand" className="flex min-w-0 max-w-full shrink-0 items-center gap-2 max-[350px]:gap-[5px]">
    <PublicBrandLockup variant="home2-mobile" />
  </Home2BrandLink>
}
