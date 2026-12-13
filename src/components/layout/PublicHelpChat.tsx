import React, { useEffect, useRef, useState } from 'react';
import { MessageCircle, X, Send, BookOpen } from 'lucide-react';
import type { GuideEntry } from '../../data/publicGuideContent';
import {useTaxState} from '../../services/taxState';
import { taxpayerBrandName } from '../../config/brand';
import { UiButton, UiInput } from '../ui/Controls';

type Message = {from:'user'|'assistant';value:string};
type HelpProps={externalOpenRequest?:number;externalTrigger?:React.RefObject<HTMLElement|null>;hideLauncher?:boolean};
export function PublicHelpChat({externalOpenRequest=0,externalTrigger,hideLauncher=false}:HelpProps={}){
 const {language}=useTaxState();
 const bn=language==='bn';
 const [open,setOpen]=useState(false);
 useEffect(()=>{if(externalOpenRequest>0)setOpen(true);},[externalOpenRequest]);
 const [mobile,setMobile]=useState(false);
 const [input,setInput]=useState('');
 const [messages,setMessages]=useState<Message[]>([]);
 const [selectedTopic,setSelectedTopic]=useState<string|null>(null);
 // Guide answers are only fetched when the visitor opens Help. Its launcher
 // and focusable control remain available immediately on every public route.
 const [guideContent,setGuideContent]=useState<GuideEntry[]>([]);
 const [guideLoadError,setGuideLoadError]=useState(false);
 const [guideRetryCount,setGuideRetryCount]=useState(0);
 const GUIDE_CONTENT=guideContent;
 const selectedGuide=GUIDE_CONTENT.find(g=>g.id===selectedTopic);
 useEffect(()=>{
  if(!open||guideContent.length)return;
  let active=true;
  setGuideLoadError(false);
  void import('../../data/publicGuideContent')
   .then(m=>{if(active)setGuideContent(m.GUIDE_CONTENT);})
   .catch(()=>{if(active)setGuideLoadError(true);});
  return()=>{active=false;};
 },[open,guideContent.length,guideRetryCount]);
 const last=useRef<HTMLDivElement>(null);
 const launchRef=useRef<HTMLButtonElement>(null);
 const panelRef=useRef<HTMLElement>(null);
 const wasOpen=useRef(false);
 useEffect(()=>{
  const query=window.matchMedia('(max-width: 900px)');
  const update=()=>setMobile(query.matches);
  update();
  query.addEventListener('change',update);
  return ()=>query.removeEventListener('change',update);
 },[]);
 useEffect(()=>{
  if(!open||!mobile)return;
  const previousOverflow=document.body.style.overflow;
  document.body.style.overflow='hidden';
  panelRef.current?.focus();
  const trap=(event:KeyboardEvent)=>{
   if(event.key!=='Tab'||!panelRef.current)return;
   const candidates=Array.from(panelRef.current.querySelectorAll<HTMLElement>(
    'button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])'
   )).filter(el=>el.getClientRects().length>0);
   if(!candidates.length){event.preventDefault();return;}
   const first=candidates[0], last=candidates[candidates.length-1];
   if(event.shiftKey&&(document.activeElement===first||document.activeElement===panelRef.current)){
    event.preventDefault();last.focus();
   }else if(!event.shiftKey&&(document.activeElement===last||document.activeElement===panelRef.current)){
    event.preventDefault();first.focus();
   }
  };
  document.addEventListener('keydown',trap);
  return ()=>{document.body.style.overflow=previousOverflow;document.removeEventListener('keydown',trap);};
 },[open,mobile]);
 const closePanel=()=>setOpen(false);
 useEffect(()=>{
  if(!open&&wasOpen.current){if(hideLauncher)externalTrigger?.current?.focus();else launchRef.current?.focus();}
  wasOpen.current=open;
 },[open,hideLauncher,externalTrigger]);
 useEffect(()=>{
  if(!open)return;
  const onKeyDown=(event:KeyboardEvent)=>{
   if(event.key==='Escape'){event.preventDefault();closePanel();}
  };
  document.addEventListener('keydown',onKeyDown);
  return ()=>document.removeEventListener('keydown',onKeyDown);
 },[open]);
 useEffect(()=>{ last.current?.scrollIntoView({block:'nearest'}); },[messages,open]);
 const respond=(text:string)=>{
  const query=text.trim();
  if(!query)return;
  const normalize=(value:string)=>value.toLocaleLowerCase()
   .replace(/[?!।.,]+/g,' ').replace(/\s+/g,' ').trim();
  const normalized=normalize(query);
  // A one-letter or unrelated message is not permission to return an
  // arbitrary tax/legal FAQ. Match maintained full questions or specific text.
  const matches=(keywords:string[])=>keywords.some(keyword=>{
   const term=normalize(keyword);
   return term===normalized || (normalized.length>=5 && (
     term.includes(normalized) || (term.length>=8 && normalized.includes(term))));
  });
  const faqAnswers=GUIDE_CONTENT.flatMap(group=>group.faqs.map(faq=>({keywords:faq.q,answer:faq.a[bn?1:0]})));
  const matchedFaq=faqAnswers.find(row=>matches(row.keywords));
  // Answer a known guide instruction with its current device-specific steps,
  // rather than pretending its first FAQ addresses a different question.
  const stepAnswers=GUIDE_CONTENT.flatMap(group=>group.steps.map(step=>({
   keywords:step.title,answer:step[mobile?'mobile':'web'][bn?1:0]
  })));
  const matchedStep=stepAnswers.find(row=>matches(row.keywords));
  const matchedTopic=GUIDE_CONTENT.find(group=>matches([group.en,group.bn]));
  const answer=matchedFaq?.answer || matchedStep?.answer || matchedTopic?.description[bn?1:0] ||
   (bn?'পেমেন্ট, রসিদ বা ভ্রমণ কর সম্পর্কে প্রশ্ন করুন। বিস্তারিত User guide-এ দেখুন।':'Ask about payment, receipts or travel tax. See the user guide for more.');
  setMessages(prev=>[...prev,{from:'user',value:query},{from:'assistant',value:answer}]);
  setInput('');
 };
 return <aside data-home2-hidden={hideLauncher||undefined} className="public-help-widget" aria-label={bn?'সহজকর সহায়তা':'Sohojkor help'}>
  {open&&<div className="public-help-backdrop" aria-hidden="true" onClick={closePanel}/>} 
  {open&&<section ref={panelRef} tabIndex={-1} id="public-help-panel" className="public-help-panel" role="dialog" aria-modal={mobile} aria-labelledby="public-help-title">
   <header><div><h2 id="public-help-title">{taxpayerBrandName(language)} {bn?'সহায়তা':'help'}</h2><p>{bn?'নির্দেশনাভিত্তিক উত্তর':'Guide-based answers'}</p></div>
     <UiButton variant="quiet" onClick={closePanel} aria-label={bn?'চ্যাট বন্ধ করুন':'Close chat'}><X size={18}/></UiButton></header>
   <div className="public-help-messages" role="log" aria-live="polite">
    <p className="public-help-opening">{bn?'কী জানতে চান? নিচের কোনো বিষয় বেছে নিন।':'How can we help? Choose a topic or type a question.'}</p>
    {messages.map((m,i)=><p className={'public-help-message public-help-message--'+m.from} key={i}>{m.value}</p>)}
    {selectedGuide&&<p className="public-help-message public-help-message--assistant" data-testid="guide-topic-answer">{selectedGuide.faqs[0]?.a[bn?1:0]||selectedGuide.description[bn?1:0]}</p>}
    <div ref={last}/>
   </div>
   <div className="public-help-topics">
    {!GUIDE_CONTENT.length && <p role="status">{guideLoadError
      ? (bn?'বিষয়গুলো লোড করা যায়নি। ব্যবহার নির্দেশিকা খুলুন।':'Topics unavailable. Open the user guide.')
      : (bn?'সহায়তার বিষয় লোড হচ্ছে…':'Loading help topics…')}</p>}
    {!GUIDE_CONTENT.length && guideLoadError && (
      <UiButton variant="outline" onClick={()=>setGuideRetryCount(c=>c+1)}>
        {bn?'আবার চেষ্টা করুন':'Retry'}
      </UiButton>
    )}
    {GUIDE_CONTENT.slice(0,3).map(g=><UiButton variant="outline" key={g.id} onClick={()=>{setSelectedTopic(g.id);setInput('');}}>{bn?g.bn:g.en}</UiButton>)}
   </div>
   <form onSubmit={e=>{e.preventDefault();respond(input);}}><label className="sr-only" htmlFor="taxpay-help-message">{bn?'আপনার প্রশ্ন':'Your question'}</label>
    <UiInput id="taxpay-help-message" value={input} onChange={e=>setInput(e.target.value)} placeholder={bn?'প্রশ্ন লিখুন':'Ask a question'} maxLength={250}/>
    <UiButton type="submit" disabled={!input.trim()||(!GUIDE_CONTENT.length&&!guideLoadError)} aria-label={bn?'পাঠান':'Send'}><Send size={17}/></UiButton>
   </form>
   <a className="public-help-more" href={import.meta.env.BASE_URL+'?action=user_guide&lang='+language+
     (selectedTopic ? '&category='+encodeURIComponent(selectedTopic) : '')}><BookOpen size={15}/>{bn?'ব্যবহার নির্দেশিকা':'Open user guide'}</a>
   <p className="public-help-limit">{bn?'স্বয়ংক্রিয় আইন বা কর হিসাব নয়।':'Not tax advice or a calculation service.'}</p>
  </section>}
  {!hideLauncher&&<UiButton ref={launchRef} className="public-help-launch" aria-label={open?(bn?'সহায়তা বন্ধ করুন':'Close help'):(bn?'চ্যাট সহায়তা':'Chat support')}
    aria-controls="public-help-panel" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{open?<><X className="public-help-launch__close" size={23}/><MessageCircle className="public-help-launch__chat" size={23}/></>:<MessageCircle size={23}/>}<span>{bn?'সহায়তা':'Help'}</span></UiButton>}
 </aside>;
}
