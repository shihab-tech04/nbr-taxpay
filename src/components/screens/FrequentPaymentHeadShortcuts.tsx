import {useId,useRef,useState} from 'react';
import {ChevronRight,History} from 'lucide-react';
import {formatSourceHeadSection} from '../../data/v11SourceHeads';
import type {Language} from '../../types/tax';

type Head = {id:number;code:string;description:string;lastUsedAt:string};

type FrequentTooltipSource = 'hover'|'focus';

export function resolveFrequentTooltipHeadId(focused:number|null,hovered:number|null,source:FrequentTooltipSource){
  return source==='hover'?(hovered??focused):(focused??hovered);
}

export function formatFrequentHeadLastUsed(lastUsedAt: string, language: Language): string | null {
  if (typeof lastUsedAt !== 'string' || !lastUsedAt.trim()) return null;
  const timestamp = Date.parse(lastUsedAt);
  if (!Number.isFinite(timestamp)) return null;
  return new Intl.DateTimeFormat(language === 'bn' ? 'bn-BD' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'Asia/Dhaka',
  }).format(new Date(timestamp));
}

/** Display-only owner-history shortcuts. Existing onOpen retains original editor focus and never selects a head. */
export function FrequentPaymentHeadShortcuts({language,heads,onOpen}:{language:Language;heads:readonly Head[];onOpen:(id:number)=>void}){
  const bn=language==='bn';
  const tooltipId=useId();
  const listRef=useRef<HTMLDivElement>(null);
  const [hovered,setHovered]=useState<number|null>(null);
  const [focused,setFocused]=useState<number|null>(null);
  const [tooltipSource,setTooltipSource]=useState<FrequentTooltipSource>('focus');
  const activeId=resolveFrequentTooltipHeadId(focused,hovered,tooltipSource);
  const active=heads.find(head=>head.id===activeId);
  const moveFocus=(current:HTMLButtonElement,step:number|'home'|'end')=>{
    const buttons=Array.from(listRef.current?.querySelectorAll<HTMLButtonElement>('button')??[]);
    const index=buttons.indexOf(current);
    if(index<0||!buttons.length)return;
    const nextIndex=step==='home'?0:step==='end'?buttons.length-1:Math.max(0,Math.min(buttons.length-1,index+step));
    buttons[nextIndex]?.focus();
  };
  return <section className="other-tax-category-shortcut-section" data-testid="frequent-category-section">
    <h3 className="other-tax-frequent-heading"><History size={16} aria-hidden="true"/>{bn?'বেশি ব্যবহৃত':'Frequently used'}</h3>
    <div ref={listRef} className="other-tax-category-shortcuts" data-testid="frequent-tax-categories" role="group" aria-label={bn?'বেশি ব্যবহৃত করের খাত':'Frequently used tax payment heads'}>
      {heads.map(head=>{
        const formattedCode=formatSourceHeadSection(head.code,'source-section');
        const secMatch=/^sec\.\s+(.+)$/i.exec(formattedCode);
        const formattedLastUsed=formatFrequentHeadLastUsed(head.lastUsedAt,language);
        return <button type="button" key={head.id} data-frequent-head-id={head.id}
          title={head.description}
          aria-describedby={active?.id===head.id?tooltipId:undefined}
          onMouseEnter={()=>{setHovered(head.id);setTooltipSource('hover')}} onMouseLeave={()=>{setHovered(null);setTooltipSource('focus')}}
          onFocus={event=>{setFocused(head.id);setTooltipSource('focus');event.currentTarget.scrollIntoView({block:'nearest',inline:'nearest'});}}
          onBlur={()=>setFocused(null)}
          onKeyDown={event=>{
            if(event.key==='Escape'){event.stopPropagation();setFocused(null);setHovered(null);setTooltipSource('focus');return;}
            if(event.key==='ArrowRight'){event.preventDefault();moveFocus(event.currentTarget,1);}
            else if(event.key==='ArrowLeft'){event.preventDefault();moveFocus(event.currentTarget,-1);}
            else if(event.key==='Home'){event.preventDefault();moveFocus(event.currentTarget,'home');}
            else if(event.key==='End'){event.preventDefault();moveFocus(event.currentTarget,'end');}
          }}
          onClick={()=>onOpen(head.id)}>
          <span className="other-tax-frequent-head__code">{secMatch?<><small>Sec.</small><span>{secMatch[1]}</span></>:<span>{formattedCode}</span>}</span>
          <span className="other-tax-frequent-head__copy"><span>{head.description}</span>{formattedLastUsed&&<small>{bn?'শেষ: ':'Last: '}{formattedLastUsed}</small>}</span>
          <ChevronRight size={15} aria-hidden="true"/>
        </button>;
      })}
    </div>
    {active&&<span className="other-tax-frequent-tooltip" id={tooltipId} role="tooltip">{active.description}</span>}
  </section>;
}
