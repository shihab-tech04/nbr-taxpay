import {Suspense, useRef, useState} from 'react';
import {useTaxState} from '../../services/taxState';
import {useAccountIdentity} from '../../services/accountIdentity';
import {useShellCorrectionUnreadCount} from '../../services/useShellCorrectionUnreadCount';
import {lazyWithRetry} from '../../utils/lazyWithRetry';
import {copy} from './home2/i18n';
import {useMediaQuery, type Home2Action} from './home2/shared';
import {DesktopView} from './home2/views/DesktopView';
import {MobileView} from './home2/views/MobileView';
import './home2.css';

const PublicHelpChat = lazyWithRetry(() => import('../layout/PublicHelpChat').then(m => ({default: m.PublicHelpChat})));

type Props = {onSearch: (reference:string)=>void; onOtherTax:()=>void; sliderPaused:boolean};
export function Home2Layout({onSearch,onOtherTax,sliderPaused}:Props){
  const {language,setLanguage,navigate,openAllTaxPayments,previewAccount}=useTaxState();
  const {user}=useAccountIdentity();
  const correctionNotices=useShellCorrectionUnreadCount(previewAccount?.id??null);
  const signedIn=Boolean(user||previewAccount);
  const desktop=useMediaQuery('(min-width: 960px)');
  const [helpRequest,setHelpRequest]=useState(0);
  const helpTrigger=useRef<HTMLElement|null>(null);
  const onAction=(action:Home2Action)=>{
    switch(action){
      case 'home': navigate('home-2'); break;
      case 'pay': openAllTaxPayments(); break;
      case 'other': onOtherTax(); break;
      case 'login': navigate(signedIn?'taxpayer_home':'taxpayer_login'); break;
      case 'notifications': navigate('account_notifications'); break;
      case 'profile': navigate('account_profile'); break;
      case 'guide': navigate('user_guide'); break;
      case 'report': navigate('incident'); break;
      case 'help': helpTrigger.current=document.activeElement instanceof HTMLElement?document.activeElement:null;setHelpRequest(n=>n+1);break;
      case 'certificates': navigate(signedIn?'certificates':'verify');break;
      case 'history': case 'again': navigate('history');break;
      case 'drafts': navigate('taxpayer_home');break;
      case 'corrections': navigate('corrections');break;
      case 'status': navigate('verify');break;
      case 'receipts': navigate('user_guide',{category:'records'});break;
      case 'security': navigate('user_guide',{category:'security'});break;
      case 'nbr': break;
    }
  };
  const View=desktop?DesktopView:MobileView;
  return <div data-testid="home2-root" data-design="uploaded-mobile-bento" data-viewport={desktop?'desktop':'mobile'} className="home2-import-root" lang={language}>
    <a className="home2-skip-link" href="#main-content" onClick={event=>{const main=document.getElementById('main-content');if(!main)return;event.preventDefault();main.focus();}}>{language==='bn'?'মূল কনটেন্টে যান':'Skip to main content'}</a>
    <div data-home2-view><View c={copy[language]} onAction={onAction} onSearch={onSearch} onToggleLang={()=>setLanguage(language==='bn'?'en':'bn')} signedIn={signedIn} unreadNotificationCount={correctionNotices.unreadCount ?? 0} sliderPaused={sliderPaused}/></div>
    {helpRequest > 0 && <Suspense fallback={null}><PublicHelpChat externalOpenRequest={helpRequest} externalTrigger={helpTrigger} hideLauncher/></Suspense>}
  </div>;
}
