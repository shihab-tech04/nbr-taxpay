import { SiteLogo } from '../../layout/SiteLogo'
import nbrArtwork from '../../../assets/nbr-original-ws01.png'

// Original user-supplied NBR Illustrator artwork, rendered without redrawing.
// Source SHA-256: 248e2cdefa3250c09494a4605d3a679aa1744f2fb2d87b9919aba1a069a753ff.
// Only the Sohojkor wordmark is managed by the existing branding CMS.
export function HeaderBrand() {
  return <div data-testid="home2-header-brand" className="flex min-w-0 max-w-full shrink-0 items-center gap-2 min-[960px]:gap-3">
    <img data-testid="home2-nbr-logo" src={nbrArtwork} alt="National Board of Revenue, Bangladesh — জাতীয় রাজস্ব বোর্ড, বাংলাদেশ" width={793} height={157} className="block h-auto w-[150px] shrink-0 object-contain min-[960px]:w-[202px]" />
    <span data-testid="home2-brand-divider" aria-hidden="true" className="h-8 w-px shrink-0 bg-[#dfe5ee] min-[960px]:h-10" />
    <SiteLogo data-testid="home2-sohojkor-logo" alt="সহজকর — আমার করেই গড়ব স্বদেশ" className="block h-9 w-[78px] shrink-0 object-contain object-left min-[960px]:h-12 min-[960px]:w-[128px]" />
  </div>
}
