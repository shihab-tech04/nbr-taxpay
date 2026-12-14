import type { ChallanReceipt } from '../types/tax';
import { buildPaymentCertificateModel, canViewPaymentCertificate,isValidLocalSampleCertificateModel,type PaymentCertificateModel } from './paymentCertificateModel';

// 186 x 273 mm printable area within a portrait A4 page, 12 mm margins.
const WIDTH=703;
const HEIGHT=1031;
const selector='[data-testid="payment-certificate-document"]';
const must=<T extends Element>(root:ParentNode,query:string):T=>{
  const node=root.querySelector<T>(query);
  if(!node)throw Error('Payment certificate is not ready');
  return node;
};

/**
 * Use the actual reconciled certificate DOM, never a second financial model.
 * Every capture page keeps the formal header, reference, table headings,
 * verification and disclosure. Only the final page contains the table total.
 * Rows move as atomic elements. Oversized content fails explicitly.
 */
export async function withCertificatePages<T>(paper:HTMLElement, consume:(pages:HTMLElement[])=>Promise<T>):Promise<T>{
  await document.fonts.ready;
  const source=must<HTMLElement>(paper,selector);
  const stackSelector='.payment-certificate-document__group-stack';
  const groupSelector='.payment-certificate-document__group-card';
  const grandSelector='.payment-certificate-document__grand-total';
  const groups=Array.from(must<HTMLElement>(source,stackSelector).querySelectorAll<HTMLElement>(groupSelector));
  const rowCount=groups.reduce((n,group)=>n+must<HTMLTableSectionElement>(group,'tbody').rows.length,0);
  if(!rowCount)throw Error('Payment certificate has no allocations');
  const host=document.createElement('div');
  host.className='taxpay-citizen-shell universal-certificate-capture';
  host.lang=paper.lang||'en';
  host.setAttribute('aria-hidden','true');host.inert=true;
  Object.assign(host.style,{position:'absolute',left:'0',top:'0',width:WIDTH+'px',zIndex:'-2147483647',pointerEvents:'none'});
  document.body.append(host);
  const pages:HTMLElement[]=[];
  try{
    const page=async(first:boolean)=>{
      const clone=paper.cloneNode(true) as HTMLElement;
      clone.classList.remove('print-card');
      Object.assign(clone.style,{width:WIDTH+'px',maxWidth:WIDTH+'px',minWidth:WIDTH+'px',boxSizing:'border-box',margin:'0',height:'auto',overflow:'visible'});
      clone.querySelectorAll('.no-print,.payment-certificate-document__mobile-lines').forEach(node=>node.remove());
      const content=must<HTMLElement>(clone,selector);
      if(!first){
        content.querySelector('.payment-certificate-document__paid-by-card')?.closest('section')?.remove();
        content.querySelector('[data-testid="receipt-payment-remarks"]')?.remove();
      }
      const stack=must<HTMLElement>(content,stackSelector);
      stack.replaceChildren();
      const number=document.createElement('p');
      number.className='payment-certificate-document__page-number';
      number.textContent=host.lang==='bn'?'পৃষ্ঠা ০০ / ০০':'Page 00 / 00';
      content.append(number);
      host.append(clone);
      // The same header, certificate identity, verification and disclosures are
      // repeated. Reserve room for the real grand total until the page closes.
      await Promise.all(Array.from(clone.querySelectorAll('img')).map(img=>img.decode()));
      pages.push(clone);
      return {clone,stack};
    };
    let current=await page(true);
    const nextPage=async()=>{
      must<HTMLElement>(current.clone,grandSelector).remove();
      current=await page(false);
    };
    for(const original of groups){
      const sourceRows=Array.from(must<HTMLTableSectionElement>(original,'tbody').rows);
      if(!sourceRows.length)throw Error('Certificate group has no allocations');
      const identityCells=Array.from(sourceRows[0].cells).filter(cell=>cell.rowSpan>1||
        cell.classList.contains('payment-certificate-document__cell-taxpayer')||
        cell.classList.contains('payment-certificate-document__cell-jurisdiction'));
      const subtotal=must<HTMLElement>(original,'.payment-certificate-document__group-subtotal');
      const fragment=()=>{
        const group=original.cloneNode(true) as HTMLElement;
        const body=must<HTMLTableSectionElement>(group,'tbody');
        body.replaceChildren();
        must<HTMLElement>(group,'.payment-certificate-document__group-subtotal').remove();
        current.stack.append(group);
        return {group,body};
      };
      let part=fragment();
      const resizeIdentity=()=>{
        const count=part.body.rows.length;
        const first=part.body.rows[0];
        if(first)Array.from(first.cells).filter(c=>c.classList.contains('payment-certificate-document__cell-taxpayer')||
          c.classList.contains('payment-certificate-document__cell-jurisdiction')).forEach(c=>c.rowSpan=count);
      };
      const append=(index:number)=>{
        const copy=sourceRows[index].cloneNode(true) as HTMLTableRowElement;
        if(!part.body.rows.length&&index!==0){
          // A taxpayer's rowspan cannot span physical pages. Repeat its identity
          // and jurisdiction on the first line of every continuation fragment.
          for(const cell of [...identityCells].reverse())copy.prepend(cell.cloneNode(true));
        }
        part.body.append(copy);
        resizeIdentity();
        const final=index===sourceRows.length-1;
        const sub=final?subtotal.cloneNode(true) as HTMLElement:null;
        if(sub)part.group.append(sub);
        return {copy,sub};
      };
      for(let index=0;index<sourceRows.length;index++){
        let added=append(index);
        if(current.clone.getBoundingClientRect().height>HEIGHT){
          added.copy.remove();added.sub?.remove();resizeIdentity();
          if(!part.body.rows.length)part.group.remove();
          if(!current.stack.querySelector('tbody tr'))throw Error('Certificate metadata and allocation exceed A4 height');
          await nextPage();
          part=fragment();
          added=append(index);
          if(current.clone.getBoundingClientRect().height>HEIGHT)throw Error('Certificate allocation exceeds A4 height');
        }
      }
    }
    // Every actual allocation is captured once; financial totals are never
    // calculated from, or multiplied by, continuation-page presentation.
    if(pages.reduce((n,p)=>n+p.querySelectorAll('tbody tr').length,0)!==rowCount)
      throw Error('Certificate pagination lost an allocation');
    const fmt=new Intl.NumberFormat(host.lang==='bn'?'bn-BD':'en-GB',{useGrouping:false});
    pages.forEach((element,index)=>{
      must<HTMLElement>(element,'.payment-certificate-document__page-number').textContent=
        (host.lang==='bn'?'পৃষ্ঠা ':'Page ')+fmt.format(index+1)+' / '+fmt.format(pages.length);
    });
    return await consume(pages);
  }finally{host.remove();}
}

async function renderPages(receipt:ChallanReceipt,paper:HTMLElement,modelOverride?:PaymentCertificateModel){
  if(modelOverride?!isValidLocalSampleCertificateModel(modelOverride):!canViewPaymentCertificate(receipt))
    throw Error('Payment certificate is unavailable');
  const {default:render}=await import('html2canvas-pro');
  return withCertificatePages(paper,async pages=>{
    const canvases:HTMLCanvasElement[]=[];
    for(const page of pages){
      const canvas=await render(page,{backgroundColor:'#fff',logging:false,scale:2,useCORS:true});
      if(!canvas.width||!canvas.height)throw Error('Payment certificate could not be rendered');
      canvases.push(canvas);
    }
    return canvases;
  });
}

export async function downloadUniversalCertificate(receipt:ChallanReceipt,paper:HTMLElement,modelOverride?:PaymentCertificateModel){
  const [{jsPDF},canvases]=await Promise.all([import('jspdf'),renderPages(receipt,paper,modelOverride)]);
  const model=modelOverride??buildPaymentCertificateModel(receipt);
  if(!model)throw Error('Payment certificate is unavailable');
  const id=model.paymentTransactionId;
  const pdf=new jsPDF({format:'a4',unit:'mm',compress:true});
  for(const [index,canvas] of canvases.entries()){
    if(index)pdf.addPage();
    pdf.addImage(canvas,'PNG',12,12,186,186*canvas.height/canvas.width);
  }
  pdf.setProperties({title:'Sohojkor Payment Certificate '+id});
  pdf.save((model.localPreview?'Sample-payment-certificate-':'Payment-certificate-')+id+'.pdf');
}

/** Print exactly the same pages as Download, never the surrounding app. */
export async function printUniversalCertificate(receipt:ChallanReceipt,paper:HTMLElement,modelOverride?:PaymentCertificateModel){
  const canvases=await renderPages(receipt,paper,modelOverride);
  const frame=document.createElement('iframe');
  frame.title='Payment certificate print';
  frame.style.cssText='position:fixed;width:0;height:0;border:0;left:0;top:0';
  const images=canvases.map(canvas=>'<img alt="" src="'+canvas.toDataURL('image/png')+'">').join('');
  frame.srcdoc='<!doctype html><html><head><meta charset="utf-8"><title>Sohojkor Payment Certificate</title>'+
    '<style>@page{size:A4 portrait;margin:12mm}body{margin:0}img{display:block;width:186mm;height:auto;break-after:page;break-inside:avoid}img:last-child{break-after:auto}</style></head><body>'+images+'</body></html>';
  try{
    await new Promise<void>((resolve,reject)=>{
      frame.onload=()=>resolve();frame.onerror=()=>reject(Error('Print preview unavailable'));document.body.append(frame);
    });
    const target=frame.contentWindow;
    if(!target||!frame.contentDocument)throw Error('Print preview unavailable');
    await Promise.all(Array.from(frame.contentDocument.images).map(img=>img.decode()));
    target.addEventListener('afterprint',()=>frame.remove(),{once:true});
    target.focus();target.print();
  }catch(error){frame.remove();throw error;}
}
