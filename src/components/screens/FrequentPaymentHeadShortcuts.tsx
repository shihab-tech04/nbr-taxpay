import {useId,useLayoutEffect,useRef,useState} from 'react';
import {ChevronLeft,ChevronRight,History} from 'lucide-react';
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

// A single approved display budget; never mutate catalogue names or split Bengali clusters.
export const FREQUENT_HEAD_LABEL_LIMIT = 22;
const CARD_WIDTH = 240;
const CARD_GAP = 8;

export function frequentHeadDisplayLabel(value:string,language:Language):string {
  const parts=Array.from(new Intl.Segmenter(language==='bn'?'bn-BD':'en-GB',{granularity:'grapheme'}).segment(value),part=>part.segment);
  return parts.length>FREQUENT_HEAD_LABEL_LIMIT
    ?parts.slice(0,FREQUENT_HEAD_LABEL_LIMIT-1).join('')+'…':value;
}

/** Display-only owner-history shortcuts. Existing onOpen retains original editor focus and never selects a head. */
export function FrequentPaymentHeadShortcuts({language,heads,onOpen}:{language:Language;heads:readonly Head[];onOpen:(id:number)=>void}){
  const bn=language==='bn';
  const tooltipId=useId();
  const trackId=useId();
  const viewportRef=useRef<HTMLDivElement>(null);
  const listRef=useRef<HTMLDivElement>(null);
  // Layout-driven hover changes during track animation must not undo Escape.
  const tooltipDismissed=useRef(false);
  const [viewportWidth,setViewportWidth]=useState(0);
  const [requestedOffset,setRequestedOffset]=useState(0);
  const [hovered,setHovered]=useState<number|null>(null);
  const [focused,setFocused]=useState<number|null>(null);
  const [tooltipSource,setTooltipSource]=useState<FrequentTooltipSource>('focus');
  useLayoutEffect(()=>{
    const viewport=viewportRef.current;
    if(!viewport)return;
    const measure=()=>setViewportWidth(viewport.clientWidth);
    measure();
    const observer=new ResizeObserver(measure);
    observer.observe(viewport);
    return ()=>observer.disconnect();
  },[]);
  const cardWidth=Math.min(CARD_WIDTH,viewportWidth||CARD_WIDTH);
  const stride=cardWidth+CARD_GAP;
  const contentWidth=Math.max(0,heads.length*stride-CARD_GAP);
  const maxOffset=viewportWidth?Math.max(0,contentWidth-viewportWidth):0;
  const clamp=(value:number)=>Math.max(0,Math.min(maxOffset,value));
  const offset=clamp(requestedOffset);
  useLayoutEffect(()=>{setRequestedOffset(value=>Math.max(0,Math.min(maxOffset,value)));},[maxOffset]);
  const canPrevious=offset>0;
  const canNext=offset<maxOffset;
  const activeId=resolveFrequentTooltipHeadId(focused,hovered,tooltipSource);
  const active=heads.find(head=>head.id===activeId);
  const getButtons=()=>Array.from(listRef.current?.querySelectorAll<HTMLButtonElement>('button[data-frequent-head-id]')??[]);
  const reveal=(index:number)=>{
    if(index<0||!viewportWidth)return;
    const left=index*stride;
    const right=left+cardWidth;
    setRequestedOffset(value=>{
      const current=clamp(value);
      return clamp(left<current?left:right>current+viewportWidth?right-viewportWidth:current);
    });
  };
  const focusCard=(index:number)=>{
    const button=getButtons()[index];
    if(!button)return;
    reveal(index);
    button.focus({preventScroll:true});
  };
  const moveFocus=(current:HTMLButtonElement,step:number|'home'|'end')=>{
    const buttons=getButtons();
    const index=buttons.indexOf(current);
    if(index<0||!buttons.length)return;
    const nextIndex=step==='home'?0:step==='end'?buttons.length-1:Math.max(0,Math.min(buttons.length-1,index+step));
    focusCard(nextIndex);
  };
  const moveTrack=(direction:-1|1)=>{
    const next=clamp(offset+direction*stride);
    setHovered(null);
    setFocused(null);
    // If the activated control disappears at the edge, return focus to a visible card.
    if(direction<0&&next===0)focusCard(0);
    if(direction>0&&next===maxOffset)focusCard(heads.length-1);
    setRequestedOffset(next);
  };
  return <section className="other-tax-category-shortcut-section" data-testid="frequent-category-section">
    <h3 className="other-tax-frequent-heading"><History size={16} aria-hidden="true"/>{bn?'বেশি ব্যবহৃত':'Frequently used'}</h3>
    <div className="other-tax-frequent-carousel" data-testid="frequent-head-carousel">
      <div ref={viewportRef} className="other-tax-frequent-viewport" data-testid="frequent-head-viewport">
        <div ref={listRef} id={trackId} className="other-tax-category-shortcuts" data-testid="frequent-tax-categories"
          data-offset={offset} style={{transform:`translateX(-${offset}px)`}}
          role="group" aria-label={bn?'বেশি ব্যবহৃত করের খাত':'Frequently used tax payment heads'}>
          {heads.map((head,index)=>{
            const formattedCode=formatSourceHeadSection(head.code,'source-section');
            const secMatch=/^sec\.\s+(.+)$/i.exec(formattedCode);
            const formattedLastUsed=formatFrequentHeadLastUsed(head.lastUsedAt,language);
            const left=index*stride;
            const visible=!viewportWidth||(left>=offset&&left+cardWidth<=offset+viewportWidth);
            return <button type="button" key={head.id} data-frequent-head-id={head.id}
              style={{width:cardWidth,maxWidth:cardWidth,flexBasis:cardWidth}}
              tabIndex={visible?0:-1}
              title={head.description}
              aria-label={head.description+(formattedLastUsed?(bn?' · শেষ: ':' · Last: ')+formattedLastUsed:'')}
              aria-describedby={active?.id===head.id?tooltipId:undefined}
              onMouseEnter={()=>{if(!tooltipDismissed.current){setHovered(head.id);setTooltipSource('hover')}}}
              onMouseMove={event=>{if(tooltipDismissed.current&&(event.movementX!==0||event.movementY!==0)){tooltipDismissed.current=false;setHovered(head.id);setTooltipSource('hover');}}}
              onMouseLeave={()=>{setHovered(null);setTooltipSource('focus')}}
              onFocus={()=>{tooltipDismissed.current=false;setFocused(head.id);setTooltipSource('focus');reveal(index);}}
              onBlur={()=>setFocused(null)}
              onKeyDown={event=>{
                if(event.key==='Escape'){event.stopPropagation();tooltipDismissed.current=true;setFocused(null);setHovered(null);setTooltipSource('focus');return;}
                if(event.key==='ArrowRight'){event.preventDefault();moveFocus(event.currentTarget,1);}
                else if(event.key==='ArrowLeft'){event.preventDefault();moveFocus(event.currentTarget,-1);}
                else if(event.key==='Home'){event.preventDefault();moveFocus(event.currentTarget,'home');}
                else if(event.key==='End'){event.preventDefault();moveFocus(event.currentTarget,'end');}
              }}
              onClick={()=>onOpen(head.id)}>
              <span className="other-tax-frequent-head__code">{secMatch?<><small>Sec.</small><span>{secMatch[1]}</span></>:<span>{formattedCode}</span>}</span>
              <span className="other-tax-frequent-head__copy"><span data-testid="frequent-head-label">{frequentHeadDisplayLabel(head.description,language)}</span>{formattedLastUsed&&<small>{bn?'শেষ: ':'Last: '}{formattedLastUsed}</small>}</span>
            </button>;
          })}
        </div>
      </div>
      {canPrevious&&<div className="other-tax-frequent-edge other-tax-frequent-edge--previous">
        <button type="button" className="other-tax-frequent-arrow" data-testid="frequent-head-previous" aria-controls={trackId}
          aria-label={bn?'আগের করের খাত':'Previous tax heads'} onClick={()=>moveTrack(-1)}><ChevronLeft size={20} aria-hidden="true"/></button>
      </div>}
      {canNext&&<div className="other-tax-frequent-edge other-tax-frequent-edge--next">
        <button type="button" className="other-tax-frequent-arrow" data-testid="frequent-head-next" aria-controls={trackId}
          aria-label={bn?'পরের করের খাত':'Next tax heads'} onClick={()=>moveTrack(1)}><ChevronRight size={20} aria-hidden="true"/></button>
      </div>}
    </div>
    {active&&<span className="other-tax-frequent-tooltip" id={tooltipId} role="tooltip">{active.description}</span>}
  </section>;
}
