import { SiteLogo } from '../../layout/SiteLogo'

/** The published wordmark remains owned by the existing branding CMS. */
export function HeaderBrand() {
  return <div data-testid="home2-header-brand" className="flex min-w-0 items-center">
    <SiteLogo alt="সহজকর — আমার করেই গড়ব স্বদেশ" className="block h-10 w-auto max-w-full object-contain object-left sm:h-12" />
  </div>
}
