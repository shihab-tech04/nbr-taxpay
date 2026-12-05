import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Bell, Globe2, LayoutDashboard, LogOut, Settings2, UserRound } from 'lucide-react';
import nbrArtwork from '../../assets/nbr-original-ws01.png';
import { useTaxState } from '../../services/taxState';
import { signOutApplicationAccount, useAccountIdentity } from '../../services/accountIdentity';
import { SiteLogo } from './SiteLogo';

const ACCOUNT_ACCESS_ROUTE = 'taxpayer_login';

export function PublicHomeHeader() {
  const {language,setLanguage,currentRoute,navigate,previewAccount,logoutPreviewAccount,setUserRole} = useTaxState();
  const {user,loading:checkingAccount} = useAccountIdentity();
  const signedIn = Boolean(user || previewAccount);
  const logoHomeRoute = 'home-2';
  const [profileOpen,setProfileOpen] = useState(false);
  const [signingOut,setSigningOut] = useState(false);
  const [signOutError,setSignOutError] = useState('');
  const profileRef = useRef<HTMLDivElement>(null);
  const profileButtonRef = useRef<HTMLButtonElement>(null);
  const bn = language==='bn';
  useEffect(()=>{setProfileOpen(false);},[currentRoute]);
  useEffect(()=>{
    if(!profileOpen) return;
    const onPointerDown=(event:PointerEvent)=>{
      if(event.target instanceof Node && !profileRef.current?.contains(event.target)) setProfileOpen(false);
    };
    const onKeyDown=(event:KeyboardEvent)=>{
      if(event.key==='Escape') {
        event.preventDefault();setProfileOpen(false);profileButtonRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown',onPointerDown);
    document.addEventListener('keydown',onKeyDown);
    return ()=>{document.removeEventListener('pointerdown',onPointerDown);document.removeEventListener('keydown',onKeyDown);};
  },[profileOpen]);
  const go=(route:string)=>{setProfileOpen(false);navigate(route);};
  const signOut=async()=>{
    setSignOutError('');
    if(previewAccount && !user) {
      setSigningOut(true);
      try { await logoutPreviewAccount(); setProfileOpen(false); }
      catch { setSignOutError(bn?'আপনার ভাষা বা তালিকা সংরক্ষিত হয়নি। আবার লগআউট করুন।'
        :'Your language or list changes could not be saved. Retry logging out.'); }
      finally { setSigningOut(false); }
      return;
    }
    if(!user) return;
    setSigningOut(true);
    try {
      const result=await signOutApplicationAccount();
      if(!result.ok) throw new Error(result.error);
      setUserRole('GUEST');
      window.location.assign(`${import.meta.env.BASE_URL}?action=home-2${bn ? '&lang=bn' : ''}`);
    } catch {
      setSignOutError(bn?'লগআউট ব্যর্থ। আবার চেষ্টা করুন।':'Logout failed. Please retry.');
    } finally {setSigningOut(false);}
  };
  const loginLink=
    <a href={`?action=${ACCOUNT_ACCESS_ROUTE}${bn?'&lang=bn':''}`} className="public-home-login-link public-home-login-link--desktop"
      onClick={event=>{
        if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey) return;
        event.preventDefault();
        go(ACCOUNT_ACCESS_ROUTE);
      }}>{bn?'লগইন':'Login'} <ArrowRight size={17} aria-hidden="true"/></a>;
  return <header className="public-home-header">
    <a className="public-home-skip-link" href="#main-content">{bn?'মূল কনটেন্টে যান':'Skip to main content'} <ArrowRight size={16} aria-hidden="true"/></a>
    <div className="public-home-header__inner">
      <a href={import.meta.env.BASE_URL + '?action=home-2'+(bn?'&lang=bn':'')}
        aria-label={bn?'সহজকর মূল পাতা':'Sohojkor home'}
        className="public-home-brand" onClick={event=>{
        if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey) return;
        event.preventDefault();go(logoHomeRoute);
      }}>
        <img src={nbrArtwork} alt="National Board of Revenue, Bangladesh — জাতীয় রাজস্ব বোর্ড, বাংলাদেশ" width={793} height={157} className="public-home-nbr-logo" />
        <span className="public-home-brand__divider" aria-hidden="true" />
        <span className="public-home-brand__copy">
          <SiteLogo className="public-home-wordmark" alt="সহজকর — আমার করেই গড়ব স্বদেশ"/>
        </span>
      </a>
      <nav className="public-home-nav" aria-label={bn ? 'প্রধান নেভিগেশন' : 'Primary navigation'}>
        <a href={import.meta.env.BASE_URL + '?action=home-2' + (bn ? '&lang=bn' : '')}
          aria-current={currentRoute === 'home-2' ? 'page' : undefined}
          onClick={event => {
            if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            go(logoHomeRoute);
          }}>
          {bn ? 'মূল পাতা' : 'Home'}
        </a>
        <a href={import.meta.env.BASE_URL + '?action=user_guide' + (bn ? '&lang=bn' : '')}
          aria-current={currentRoute === 'user_guide' || currentRoute === 'guidance' ? 'page' : undefined}
          onClick={event => {
            if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            go('user_guide');
          }}>
          {bn ? 'ব্যবহার নির্দেশিকা' : 'User guide'}
        </a>
      </nav>
      <div className="public-home-header__tools">
        <button type="button" className="public-home-language" onClick={()=>setLanguage(bn?'en':'bn')} aria-label={bn?'Switch to English':'বাংলা'}>
          <Globe2 size={17} aria-hidden="true"/>{bn?'EN':'বাংলা'}
        </button>
        {signedIn ? <>
          <button type="button" className="public-home-icon-button" onClick={()=>go('account_notifications')}
            aria-label={bn?'বিজ্ঞপ্তি':'Notifications'} title={bn?'বিজ্ঞপ্তি':'Notifications'}>
            <Bell size={20} aria-hidden="true"/>
          </button>
          <div ref={profileRef} className="public-home-account">
            <button ref={profileButtonRef} type="button" className="public-home-avatar-trigger"
              aria-label={bn?'প্রোফাইল মেনু':'Profile menu'} aria-haspopup="true" aria-controls="public-home-profile-menu"
              aria-expanded={profileOpen} onClick={()=>{setProfileOpen(open=>!open);}}>
              <UserRound size={21} aria-hidden="true"/>
            </button>
            {profileOpen && <nav id="public-home-profile-menu" className="public-home-profile-menu" aria-label={bn?'প্রোফাইল মেনু':'Profile menu'}>
              <button type="button" onClick={()=>go('taxpayer_home')}><LayoutDashboard size={18} aria-hidden="true"/>{bn?'ড্যাশবোর্ড':'Dashboard'}</button>
              <button type="button" onClick={()=>go('account_profile')}><UserRound size={18} aria-hidden="true"/>{bn?'প্রোফাইল':'Profile'}</button>
              <button type="button" onClick={()=>go('account_settings')}><Settings2 size={18} aria-hidden="true"/>{bn?'সেটিংস':'Settings'}</button>
              <div className="public-home-profile-menu__divider" aria-hidden="true"/>
              <button type="button" disabled={signingOut} onClick={signOut}><LogOut size={18} aria-hidden="true"/>{bn?'লগআউট':'Logout'}</button>
              {signOutError && <p role="alert">{signOutError}</p>}
            </nav>}
          </div>
        </> : !checkingAccount ? loginLink : null}
      </div>
    </div>
  </header>;
}
