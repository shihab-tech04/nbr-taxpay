import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Info } from 'lucide-react';
import type { Language } from '../../types/tax';
import { getSimulationHeadInformation, getPaymentHeadLawReference } from '../../data/paymentHeadLawReferences';
import { getRecordedLedgerLawReference } from '../../data/ledgerLawReferences';
import { formatSourceHeadSection } from '../../data/v11SourceHeads';

type Props = {language:Language;className?:string} & (
  {headId:number;sourceCode:string;headName:string;ledgerSection?:never;information?:never} |
  {ledgerSection:string;headId?:never;sourceCode?:never;headName?:never;information?:never} |
  {information:{label:string;title:string;content:ReactNode};headId?:never;sourceCode?:never;headName?:never;ledgerSection?:never}
);

// Only one law information surface may own focus/escape at a time.
let activeLawInfo:{id:string;close:()=>void;trigger:HTMLButtonElement|null}|null=null;
// Escape can uncover another hovered control without any user pointer movement.
let hoverDismissed=false;
const resumeHover=()=>{hoverDismissed=false;};

/** Shared, read-only legal reference. Keep the info control outside selection labels.
 * Portal positioning avoids clipping by the modal's independently scrolling rails.
 */
export function PaymentHeadLawInfo(props: Props) {
  const {language,className=''}=props;
  const isLedger=typeof props.ledgerSection==='string';
  const headId=props.headId;
  const information=props.information;
  const label=information?information.label:isLedger?props.ledgerSection:formatSourceHeadSection(props.sourceCode,'source-section')+' — '+props.headName;
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const tooltip = useRef<HTMLSpanElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const touchClose = useRef(false);
  const [open, setOpen] = useState(false);
  const bn = language === 'bn';
  const simulation = isLedger || information ? null : getSimulationHeadInformation(props.headId!,props.sourceCode!,language);
  const reference = information ? null : isLedger?getRecordedLedgerLawReference(props.ledgerSection!,language):getPaymentHeadLawReference(props.headId!,props.sourceCode!,language);
  const clearClose = () => {
    if (timer.current !== undefined) window.clearTimeout(timer.current);
    timer.current = undefined;
  };
  const close = () => { clearClose(); if(activeLawInfo?.id===id)activeLawInfo=null; setOpen(false); };
  const show = () => { clearClose(); if(activeLawInfo?.id!==id)activeLawInfo?.close(); activeLawInfo={id,close,trigger:trigger.current}; setOpen(true); };
  const showFromHover = () => {
    if (hoverDismissed || (activeLawInfo?.id!==id && activeLawInfo?.trigger===document.activeElement)) return;
    show();
  };
  const scheduleClose = () => {
    clearClose();
    timer.current = window.setTimeout(() => {
      if (document.activeElement !== trigger.current) close();
    }, 160);
  };

  useEffect(() => () => {
    if (timer.current !== undefined) window.clearTimeout(timer.current);
    if(activeLawInfo?.id===id)activeLawInfo=null;
  }, [id]);
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const anchor = trigger.current;
      const panel = tooltip.current;
      if (!anchor || !panel) return;
      const a = anchor.getBoundingClientRect();
      if (a.bottom <= 0 || a.top >= window.innerHeight || a.right <= 0 || a.left >= window.innerWidth) {
        close();
        return;
      }
      const gap = 8;
      const margin = 12;
      const width = Math.min(320, window.innerWidth - margin * 2);
      panel.style.width = width + 'px';
      const height = panel.getBoundingClientRect().height;
      const left = Math.max(margin, Math.min(a.left, window.innerWidth - width - margin));
      const preferredTop = a.bottom + gap + height <= window.innerHeight - margin ? a.bottom + gap : a.top - gap - height;
      panel.style.left = left + 'px';
      panel.style.top = Math.max(margin, Math.min(preferredTop, window.innerHeight - height - margin)) + 'px';
      panel.style.visibility = 'visible';
    };
    const outside = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Node && !trigger.current?.contains(target) && !tooltip.current?.contains(target)) close();
    };
    // Closing a tooltip must not close the containing payment modal.
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && activeLawInfo?.id===id) {
        event.preventDefault();
        event.stopImmediatePropagation();
        hoverDismissed=true;
        window.addEventListener('pointermove',resumeHover,{capture:true,once:true});
        close();
      }
    };
    const scroll = (event: Event) => {
      if (event.target instanceof Node && tooltip.current?.contains(event.target)) return;
      // Keyboard focus can scroll the modal after opening the portal. Reposition the
      // focused tooltip rather than immediately dismissing it; an offscreen anchor still closes.
      if(document.activeElement===trigger.current){place();return;}
      close();
    };
    place();
    window.addEventListener('resize', place);
    document.addEventListener('scroll', scroll, true);
    document.addEventListener('pointerdown', outside, true);
    window.addEventListener('keydown', keydown, true);
    return () => {
      window.removeEventListener('resize', place);
      document.removeEventListener('scroll', scroll, true);
      document.removeEventListener('pointerdown', outside, true);
      window.removeEventListener('keydown', keydown, true);
    };
  }, [open]);

  return <>
    <button ref={trigger} type="button"
      className={'inline-flex shrink-0 items-center justify-center rounded-full text-taxpay-primary hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-taxpay-primary '+(isLedger||information?'h-11 w-11 md:h-8 md:w-8 ':'h-8 w-8 ')+className}
      data-testid={information?'gift-exemption-info':isLedger?'ledger-law-info':'payment-head-law-info'} data-law-head-id={headId}
      aria-label={(bn ? 'আইনি তথ্য: ' : 'Law information: ') + label}
      aria-expanded={open} aria-describedby={open ? id : undefined}
      onPointerEnter={event => { if (event.pointerType === 'mouse') showFromHover(); }}
      onPointerMove={event => { if (event.pointerType === 'mouse' && !open) showFromHover(); }}
      onPointerLeave={event => { if (event.pointerType === 'mouse') scheduleClose(); }}
      onPointerDown={event => { touchClose.current = event.pointerType === 'touch' && open; }}
      onFocus={show} onBlur={close}
      onClick={event => {
        event.stopPropagation();
        if (touchClose.current) close(); else show();
        touchClose.current = false;
      }}>
      <Info size={16} aria-hidden="true" />
    </button>
    {open && createPortal(
      <span ref={tooltip} id={id} role="tooltip" data-testid={information?"gift-exemption-tooltip":isLedger?"ledger-law-tooltip":"payment-head-law-tooltip"}
        data-law-status={reference ? 'reference-verified' : simulation?.historicalNotice ? 'historical-only' : 'unverified'}
        data-law-crosswalk="unverified" data-law-source={reference?.sourceUrl ?? simulation?.historicalNotice?.sourceUrl}
        className={"block rounded-lg border border-slate-200 bg-white p-3 text-left font-normal leading-relaxed text-slate-700 shadow-lg "+(information?"text-sm":"text-xs")}
        style={{position:'fixed',zIndex:3000,visibility:'hidden',maxHeight:'calc(100dvh - 24px)',overflowY:'auto',...(information?{fontFamily:bn?"'Noto Sans Bengali', 'Poppins', sans-serif":"var(--font-text)"}:{})}}
        onPointerEnter={clearClose} onPointerLeave={scheduleClose}>
        {information?<><strong className="block text-sm text-taxpay-dark">{information.title}</strong>{information.content}</>:<>
        <strong className="block text-sm text-taxpay-dark">{bn ? 'আইনি তথ্য' : 'Law information'}</strong>
        <span className="mt-1 block">{isLedger?(bn?'উৎসে নথিভুক্ত ধারা: ':'Recorded section: '):(bn ? 'মূল খাতের কোড: ' : 'Source head code: ')}{label}</span>
        {simulation && <>
          <strong className="mt-2 block">{bn?'সিমুলেশন খাতের তথ্য':'Simulation head information'}</strong>
          <strong className="block">{simulation.title}</strong>
          <span className="mt-1 block">{simulation.description}</span>
          {simulation.reviewRequired && <span className="mt-1 block">{bn?'মালিকের পর্যালোচনা প্রয়োজন; খাতের বিদ্যমান নিষেধাজ্ঞা বহাল।':'Owner review required; existing head restriction remains in effect.'}</span>}
        </>}
        {simulation?.historicalNotice && <><strong className="mt-2 block">{simulation.historicalNotice.title}</strong><span className="mt-1 block">{simulation.historicalNotice.description}</span><span className="mt-1 block">{bn?'উৎস: বাংলাদেশ কোড':'Source: Laws of Bangladesh'}</span></>}
        {reference ? <>
          <strong className="mt-2 block">{bn ? 'আয়কর আইন, ২০২৩ — ধারা ' : 'Income Tax Act, 2023 — Section '}{reference.section}</strong>
          <strong className="block">{reference.title}</strong>
          <span className="mt-1 block">{reference.description}</span>
          <span className="mt-2 block">{isLedger?(bn?'উৎস: বাংলাদেশ কোড। নথিভুক্ত ধারার আইনি তথ্য; পেমেন্টের প্রযোজ্যতা বা কর ক্রেডিটের প্রমাণ নয়।':'Source: Laws of Bangladesh. Statutory information for the recorded reference; not proof of payment applicability or tax credit.'):(bn ? 'উৎস: বাংলাদেশ কোড (৩০ নভেম্বর ২০২৬)। এটি সংশ্লিষ্ট আইনের তথ্য, অনুমোদিত এনবিআর খাত-ম্যাপিং নয়। করদাতার ক্ষেত্রে প্রযোজ্যতা পৃথকভাবে যাচাই করুন।' : 'Source: Laws of Bangladesh (30 November 2026). Related statutory provision, not an approved NBR head mapping. Confirm taxpayer applicability separately.')}</span>
        </> : <span className="mt-2 block">{isLedger?(bn?'উৎসে নথিভুক্ত ধারার প্রযোজ্য আইন বা সুনির্দিষ্ট বিধান যাচাই করা হয়নি। এটি কর ক্রেডিটের প্রমাণ নয়।':'The governing law or exact provision of this source-reported section has not been verified. It does not establish tax credit.'):(bn ? 'বর্তমান আইনের সঙ্গে এই খাতের সম্পর্ক যাচাই করা হয়নি। মূল কোডকে বর্তমান আইনের ধারা হিসেবে ব্যবহার করবেন না।' : 'The current statutory mapping for this head has not been verified. Do not treat the source code as a current statutory section.')}</span>}
        </>}
      </span>, document.body)}
  </>;
}
