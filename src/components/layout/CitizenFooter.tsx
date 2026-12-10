import React from 'react';
import {ArrowUpRight, ChevronDown} from 'lucide-react';
import { SiteLogo } from './SiteLogo';
import {useTaxState} from '../../services/taxState';
import {useAccountIdentity} from '../../services/accountIdentity';
import { canonicalHomeUrl } from '../../services/routeContract';

/** Citizen-only footer. The existing Officer Footer remains unchanged. */
export function CitizenFooter(){
  const {language,navigate,currentRoute,previewAccount}=useTaxState();
  const {user}=useAccountIdentity();
  const bn=language==='bn';
  const signedIn=Boolean(user || previewAccount);
  const home='home-2';
  const homeHref=canonicalHomeUrl(import.meta.env.BASE_URL, language);
  const goHome=(event:React.MouseEvent<HTMLAnchorElement>)=>{
    if(event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
    event.preventDefault();navigate(home);
  };
  const isPublic=['home-2','user_guide','guidance','incident','verify','payment_details','glossary'].includes(currentRoute);
  const publicFooterLinks = () => <>
    <button onClick={()=>navigate('verify')} type="button">{bn?'পেমেন্টের অবস্থা ও তথ্য':'Payment status & details'}</button>
    <button onClick={()=>navigate('user_guide',{category:'records'})} type="button">{bn?'পেমেন্ট রেকর্ড ও সংশোধন':'Payment records & corrections'}</button>
    {!signedIn && <button onClick={()=>navigate('user_guide',{category:'security'})} type="button">{bn?'নিরাপত্তা ও সহায়তা':'Security & support'}</button>}
    <button onClick={()=>navigate('incident')} type="button">{bn?'রিপোর্ট':'Report'}</button>
    <a href="https://nbr.gov.bd/" target="_blank" rel="noopener noreferrer">{bn?'এনবিআর প্রকাশনা':'NBR publications'}<ArrowUpRight size={14} aria-hidden="true"/></a>
  </>;
  if(isPublic) return <footer className="public-footer no-print" aria-label={bn?'সহজকর ফুটার':'Sohojkor footer'}>
    <div className="public-footer__inner">
      <div className="public-footer__identity">
        <a href={homeHref} onClick={goHome} className="block min-w-0"><SiteLogo className="public-footer__wordmark" alt="সহজকর — আমার করেই গড়ব স্বদেশ"/></a>
        <p>{bn?'আয়কর পরিশোধের তথ্য':'Income tax payment information'}</p>
      </div>
      <nav className="public-footer__navs" aria-label={bn?'ফুটার নেভিগেশন':'Footer navigation'}>
        {publicFooterLinks()}
      </nav>
      <div className="public-footer__mobile-actions">
        <details className="public-footer__mobile-more">
          <summary>{bn?'আরও':'More'} <ChevronDown size={16} aria-hidden="true"/></summary>
          <nav className="public-footer__mobile-menu" aria-label={bn?'ফুটারের আরও লিংক':'More footer links'}>
            {publicFooterLinks()}
          </nav>
        </details>
      </div>
      <div className="public-footer__bottom">
        <p>{bn?'© ২০২৬ সহজকর':'© 2026 Sohojkor'}</p>
      </div>
    </div>
  </footer>;
  const links=[
    {route:home,en:'Home',bn:'মূল পাতা'},
    {route:'verify',en:'Payment status & receipt lookup',bn:'পেমেন্টের অবস্থা ও রসিদ'},
    {route:'user_guide',en:'Help',bn:'সহায়তা'},
    {route:'incident',en:'Report a security concern',bn:'নিরাপত্তা সমস্যা জানান'},
  ];
  return <footer className={`citizen-footer no-print ${currentRoute==='home-2'?'citizen-footer--public':''}`} aria-label={bn?'সহজকর সহায়তা ও তথ্য':'Sohojkor support and information'}>
    <div className="citizen-footer__inner">
      <div className="citizen-footer__intro">
        <div><a href={homeHref} onClick={goHome} className="block min-w-0"><SiteLogo className="citizen-footer__wordmark" alt="সহজকর — আমার করেই গড়ব স্বদেশ"/></a><p>{currentRoute==='home-2' ? (bn?'আয়কর পরিশোধের তথ্য':'Income tax payment information') : (bn?'কর পরিশোধ ওয়ার্কস্পেস':'Tax payment workspace')}</p></div>
      </div>
      <nav className="citizen-footer__links" aria-label={bn?'সহায়তা লিংক':'Support links'}>
        {links.filter(item=>!signedIn || item.route!=='user_guide').map(item=><button key={item.route} type="button" onClick={()=>navigate(item.route)}>
          {bn?item.bn:item.en}
        </button>)}
      </nav>
    </div>
  </footer>;
}
