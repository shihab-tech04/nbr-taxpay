import {useRef,useState} from 'react';
import {useTaxState} from '../../services/taxState';
import {supabase} from '../../services/supabaseClient';
import {PublicPageHeader,PublicPageShell} from '../layout/PublicShellShared';
import {UiButton,UiInput,UiSelect,UiTextarea} from '../ui/Controls';

type ReportAck={reference:string;status:string};

export function PublicReport(){
 const {language}=useTaxState();
 const bn=language==='bn';
 const [category,setCategory]=useState('payment');
 const [details,setDetails]=useState('');
 const [reviewing,setReviewing]=useState(false);
 const [pending,setPending]=useState(false);
 const [error,setError]=useState('');
 const [ack,setAck]=useState<ReportAck|null>(null);
 const [lookupReference,setLookupReference]=useState('');
 const [lookupStatus,setLookupStatus]=useState('');
 const [lookupError,setLookupError]=useState('');
 const [lookupPending,setLookupPending]=useState(false);
 const submissionKey=useRef<string>(crypto.randomUUID());
 const categories=[
   {value:'payment',en:'Payment issue',bn:'পেমেন্টের সমস্যা'},
   {value:'reference',en:'Receipt or reference',bn:'রেফারেন্স বা রসিদ'},
   {value:'security',en:'Security concern',bn:'নিরাপত্তা সমস্যা'},
 ];
 const categoryLabel=categories.find(item=>item.value===category);
 const edit=()=>{setReviewing(false);setError('');};
 const submit=async()=>{
   if(pending||ack)return;
   setError('');
   if(!supabase){
     setError(bn?'এখন রিপোর্ট পাঠানো যাচ্ছে না। পরে আবার চেষ্টা করুন।':'Reporting is temporarily unavailable. Please try again later.');
     return;
   }
   setPending(true);
   try{
     const {data,error:serviceError}=await supabase.functions.invoke('taxpay-public-report',{
       body:{category,details:details.trim(),submissionKey:submissionKey.current}
     });
     if(serviceError||!data||typeof data.reference!=='string'||typeof data.status!=='string')
       throw new Error('Report not accepted');
     setAck(data as ReportAck);
     setLookupReference(data.reference);
   }catch{
     setError(bn?'রিপোর্ট পাঠানো যায়নি। তথ্য ঠিক রেখে আবার চেষ্টা করুন।':'Report not sent. Your details are still here; please retry.');
   }finally{setPending(false);}
 };
 const reset=()=>{setAck(null);setReviewing(false);setCategory('payment');setDetails('');setError('');submissionKey.current=crypto.randomUUID();};
 const lookup=async(event:React.FormEvent<HTMLFormElement>)=>{
   event.preventDefault();setLookupError('');setLookupStatus('');
   const reference=lookupReference.trim().toUpperCase();
   if(!/^KRB-[A-F0-9]{12}$/.test(reference)){
     setLookupError(bn?'সঠিক রিপোর্ট রেফারেন্স লিখুন।':'Enter a valid report reference.');return;
   }
   if(!supabase){setLookupError(bn?'এখন রিপোর্টের অবস্থা জানা যাচ্ছে না।':'Report status is temporarily unavailable.');return;}
   setLookupPending(true);
   try{
     const {data,error:serviceError}=await supabase.functions.invoke('taxpay-public-report',{body:{action:'status',reference}});
     if(serviceError||!data||typeof data.status!=='string')throw new Error('Status not available');
     const names:Record<string,[string,string]>={
       received:['Received','জমা হয়েছে'],in_review:['In review','পর্যালোচনা চলছে'],
       resolved:['Resolved','সমাধান হয়েছে'],closed:['Closed','বন্ধ করা হয়েছে']
     };
     const name=names[data.status];
     if(!name)throw new Error('Unknown status');
     setLookupStatus(bn?name[1]:name[0]);
   }catch{
     setLookupError(bn?'রিপোর্টের অবস্থা জানা যায়নি। রেফারেন্স মিলিয়ে আবার চেষ্টা করুন।':'Could not check this report. Check the reference and retry.');
   }finally{setLookupPending(false);}
 };
 return <PublicPageShell as="section" narrow className={'public-report-page '+(bn?'font-bengali':'')} aria-labelledby="public-report-title">
   <PublicPageHeader
     eyebrow={bn?'সহায়তা ও রিপোর্ট':'Support & reporting'}
     titleId="public-report-title"
     title={bn?'সমস্যা জানান':'Report a problem'}
     description={bn?'পেমেন্ট, রসিদ বা নিরাপত্তা সংক্রান্ত সমস্যার বিবরণ দিন।':'Describe an issue with a payment, receipt or account security.'}
   />
   <div className="public-report-card rounded-[20px] border border-taxpay-border bg-white">
     {ack?<section className="public-report-review" aria-labelledby="public-report-success-title">
       <h2 id="public-report-success-title">{bn?'রিপোর্ট জমা হয়েছে':'Report submitted'}</h2>
       <p role="status">{bn?'আপনার রেফারেন্স নম্বরটি সংরক্ষণ করুন।':'Save this reference for follow-up.'}</p>
       <p><strong className="font-mono-plex">{ack.reference}</strong></p>
       <p>{bn?'রিপোর্ট জমা হওয়া মানে পেমেন্ট যাচাই বা নিষ্পত্তি হওয়া নয়।':'Submitting a report does not verify or settle a payment.'}</p>
       <div className="public-report-actions"><UiButton variant="outline" className="public-report-edit" onClick={reset}>{bn?'নতুন রিপোর্ট':'New report'}</UiButton></div>
     </section>:reviewing?<section className="public-report-review" aria-labelledby="public-report-review-title">
       <h2 id="public-report-review-title">{bn?'আপনার বিবরণ যাচাই করুন':'Review your details'}</h2>
       <dl>
         <div><dt>{bn?'সমস্যার ধরন':'Issue type'}</dt><dd>{bn?categoryLabel?.bn:categoryLabel?.en}</dd></div>
         <div><dt>{bn?'সংক্ষিপ্ত বিবরণ':'Short description'}</dt><dd>{details.trim()}</dd></div>
       </dl>
       <p>{bn?'ব্যাংক পিন, পাসওয়ার্ড বা ওটিপি লিখবেন না।':'Do not share passwords, PINs or one-time codes.'}</p>
       {error&&<p role="alert" className="public-report-error">{error}</p>}
       <div className="public-report-actions">
         <UiButton variant="outline" className="public-report-edit" disabled={pending} onClick={edit}>{bn?'বিবরণ সম্পাদনা করুন':'Edit details'}</UiButton>
         <UiButton variant="primary" className="public-report-submit" disabled={pending} onClick={()=>void submit()}>{pending?(bn?'পাঠানো হচ্ছে…':'Sending…'):(bn?'রিপোর্ট জমা দিন':'Submit report')}</UiButton>
       </div>
     </section>:<form noValidate onSubmit={e=>{
       e.preventDefault();
       if(details.trim().length<10){
         setError(bn?'অনুগ্রহ করে কমপক্ষে ১০টি অক্ষরে সমস্যাটি সংক্ষেপে লিখুন।':'Please enter at least 10 characters describing what happened.');
         document.getElementById('public-report-details')?.focus();
         return;
       }
       setError('');
       setReviewing(true);
     }}>
       <label htmlFor="public-report-type">{bn?'সমস্যার ধরন':'Issue type'}</label>
       <UiSelect id="public-report-type" value={category} onChange={e=>{setCategory(e.target.value);submissionKey.current=crypto.randomUUID();}}>
         {categories.map(item=><option key={item.value} value={item.value}>{bn?item.bn:item.en}</option>)}
       </UiSelect>
       <label htmlFor="public-report-details">{bn?'সংক্ষিপ্ত বিবরণ':'Short description'}</label>
       <UiTextarea id="public-report-details" rows={4} minLength={10} maxLength={500} required
         aria-invalid={Boolean(error)}
         aria-describedby={error?'public-report-form-error':undefined}
         value={details} onChange={e=>{setDetails(e.target.value);if(error)setError('');submissionKey.current=crypto.randomUUID();}} placeholder={bn?'সমস্যাটি সংক্ষেপে লিখুন':'Describe what happened'}/>
       {error&&<p id="public-report-form-error" role="alert" className="public-report-error">{error}</p>}
       <div className="public-report-actions">
         <UiButton className="public-report-submit" type="submit">{bn?'বিবরণ যাচাই করুন':'Review details'}</UiButton>
       </div>
     </form>}
   </div>
   <section className="public-report-card public-report-tracking rounded-[20px] border border-taxpay-border bg-white" aria-labelledby="public-report-track-title">
     <form onSubmit={e=>void lookup(e)}>
       <h2 id="public-report-track-title">{bn?'রিপোর্টের অবস্থা দেখুন':'Track a report'}</h2>
       <label htmlFor="public-report-reference">{bn?'রিপোর্ট রেফারেন্স':'Report reference'}</label>
       <UiInput id="public-report-reference" type="text" autoComplete="off" maxLength={16}
         placeholder="KRB-XXXXXXXXXXXX" value={lookupReference}
         onChange={e=>{setLookupReference(e.target.value.toUpperCase().slice(0,16));setLookupStatus('');setLookupError('');}}/>
       {lookupError&&<p role="alert" className="public-report-error">{lookupError}</p>}
       {lookupStatus&&<p role="status">{bn?'বর্তমান অবস্থা:':'Current status:'} <strong>{lookupStatus}</strong></p>}
       <div className="public-report-actions"><UiButton type="submit" className="public-report-submit"
         disabled={lookupPending||!lookupReference.trim()}>{lookupPending?(bn?'খোঁজা হচ্ছে…':'Checking…'):(bn?'অবস্থা দেখুন':'Check status')}</UiButton></div>
     </form>
   </section>
 </PublicPageShell>;
}
