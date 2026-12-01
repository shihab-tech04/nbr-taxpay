import {useId,useState} from 'react';
import {ChevronRight,History} from 'lucide-react';
import type {Language} from '../../types/tax';

type Head = {id:number;code:string;description:string;lastUsedAt:string};

type FrequentTooltipSource = 'hover'|'focus';

export function resolveFrequentTooltipHeadId(focused:number|null,hovered:number|null,source:FrequentTooltipSource){
  return source==='hover'?(hovered??focused):(focused??hovered);
}

/** Display-only owner-history shortcuts. Existing onOpen retains original editor focus and never selects a head. */
export function FrequentPaymentHeadShortcuts({language,heads,onOpen}:{language:Language;heads:readonly Head[];onOpen:(id:number)=>void}){
  const bn=language==='bn';
  const tooltipId=useId();
  const [hovered,setHovered]=useState<number|null>(null);
  const [focused,setFocused]=useState<number|null>(null);
  const [tooltipSource,setTooltipSource]=useState<FrequentTooltipSource>('focus');
  const activeId=resolveFrequentTooltipHeadId(focused,hovered,tooltipSource);
  const active=heads.find(head=>head.id===activeId);
  const formatDate=new Intl.DateTimeFormat(bn?'bn-BD':'en-GB',{day:'numeric',month:'short',timeZone:'Asia/Dhaka'});
  return <section className="other-tax-category-shortcut-section" data-testid="frequent-category-section">
    <h3 className="other-tax-frequent-heading"><History size={16} aria-hidden="true"/>{bn?'বেশি ব্যবহৃত':'Frequently used'}</h3>
    <div className="other-tax-category-shortcuts" data-testid="frequent-tax-categories" role="group" aria-label={bn?'বেশি ব্যবহৃত করের খাত':'Frequently used tax payment heads'}>
      {heads.map(head=><button type="button" key={head.id} data-frequent-head-id={head.id}
        aria-describedby={active?.id===head.id?tooltipId:undefined}
        onMouseEnter={()=>{setHovered(head.id);setTooltipSource('hover')}} onMouseLeave={()=>{setHovered(null);setTooltipSource('focus')}}
        onFocus={()=>{setFocused(head.id);setTooltipSource('focus')}} onBlur={()=>setFocused(null)}
        onKeyDown={event=>{if(event.key==='Escape'){event.stopPropagation();setFocused(null);setHovered(null);setTooltipSource('focus');}}}
        onClick={()=>onOpen(head.id)}>
        <span className="other-tax-frequent-head__code"><small>Sec.</small><span>{head.code||'—'}</span></span>
        <span className="other-tax-frequent-head__copy"><span>{head.description}</span><small>{bn?'শেষ: ':'Last: '}{formatDate.format(new Date(head.lastUsedAt))}</small></span>
        <ChevronRight size={15} aria-hidden="true"/>
      </button>)}
    </div>
    {active&&<span className="other-tax-frequent-tooltip" id={tooltipId} role="tooltip">{active.description}</span>}
  </section>;
}
