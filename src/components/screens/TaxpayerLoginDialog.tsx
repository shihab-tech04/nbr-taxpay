import '../../styles/taxpay-service-choice.css';
import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Eye, EyeOff, LockKeyhole, X } from 'lucide-react';
import { TaxPayModal } from '../ui/TaxPayModal';
import { UiButton, UiInput } from '../ui/Controls';
import { useTaxState } from '../../services/taxState';
import { useAccountIdentity } from '../../services/accountIdentity';
import { taxpayerBrandName } from '../../config/brand';
import { getDemoUser, DEMO_USER_IDS, DEMO_USERS, type DemoUserId } from '../../data/demoUsers';
import { resolveDemoUserIdFromTin, sampleTinForUserNumber } from '../../data/sampleTinSuggestions';

type DemoLoginStep = 'credentials'|'otp'|'success';
const MAX_LOGIN_TIN_LENGTH = 12;
const demoOtpKey=(profileId:string)=>`korbritto.demo-login-otp.v1:${profileId}`;
function demoOtpAlreadyEntered(profileId:string):boolean {
  try{return window.localStorage.getItem(demoOtpKey(profileId))==='complete';}
  catch{return false;}
}
function rememberDemoOtp(profileId:string):void {
  try{window.localStorage.setItem(demoOtpKey(profileId),'complete');}
  catch{/* A private browser may ask for the demo code again on its next visit. */}
}
function demoTinForAccount(id: DemoUserId): string {
  const num = Number(id.replace('user', ''));
  return sampleTinForUserNumber(num) ?? '';
}

/** TaxPay-only preview account entry. This does not authenticate API calls. */
/** One footer action for both standalone and in-journey sign-in modals. */
export function TaxpayerLoginFooter({ formId, disabled, language, paymentEntryLabel = false }: {
  formId: string;
  disabled: boolean;
  language: 'en' | 'bn';
  /** Re-label the existing sign-in submit action only for the unified payment entry. */
  paymentEntryLabel?: boolean;
}) {
  const [step,setStep]=useState<DemoLoginStep>('credentials');
  useEffect(()=>{
    const form=document.getElementById(formId);
    if(!form)return;
    const sync=()=>{
      const value=form.getAttribute('data-demo-login-step');
      if(value==='credentials'||value==='otp'||value==='success')setStep(value);
    };
    sync();
    const observer=new MutationObserver(sync);
    observer.observe(form,{attributes:true,attributeFilter:['data-demo-login-step']});
    return()=>observer.disconnect();
  },[formId]);
  const label=step==='otp'
    ?(language==='bn'?'কোড যাচাই করুন':'Verify code')
    :step==='success'
      ?(language==='bn'?'লগইন হচ্ছে…':'Logging in…')
      :paymentEntryLabel
        ?(language==='bn'?'কর পরিশোধ করতে লগইন করুন':'Login')
        :(language==='bn'?'লগইন':'Login');
  return <div className="tax-service-choice__actions taxpayer-login-actions">
    <UiButton data-testid="taxpayer-login-submit" className="tax-service-choice__continue" type="submit" form={formId} disabled={disabled}>
      {label} <ArrowRight size={18} aria-hidden="true" />
    </UiButton>
  </div>;
}

export function TaxpayerLoginDialog({ onClose, onSuccess, preservePaymentJourney = false, embedded = false, onValidityChange, onSignInPendingChange }: {
  onClose?: () => void;
  onSuccess?: () => void;
  preservePaymentJourney?: boolean;
  /** Reuse the parent payment modal's title, close control, overlay and footer. */
  embedded?: boolean;
  onValidityChange?: (valid: boolean) => void;
  /** Keep the parent entry mounted from validated submit through its continuation. */
  onSignInPendingChange?: (pending: boolean) => void;
  /** Kept for existing callers; the approved login has no email prompt. */
  emailReturnTo?: string;
  verifiedOnly?: boolean;
} = {}) {
  const { language, loginPreviewAccount, navigate } = useTaxState();
  const [tinInput, setTinInput] = useState('');
  const [password, setPassword] = useState('');
  const [otpCode,setOtpCode]=useState('');
  const [step,setStep]=useState<DemoLoginStep>('credentials');
  const [showPassword, setShowPassword] = useState(false);
  const [showRecovery, setShowRecovery] = useState(false);
  const [error, setError] = useState<'invalid'|'invalid_otp'|'already_signed_in'|'unavailable'|null>(null);
  const [suggestionsOpen,setSuggestionsOpen]=useState(false);
  const [highlighted,setHighlighted]=useState(0);
  const [signingIn,setSigningIn]=useState(false);
  const [activeDigit, setActiveDigit] = useState<number | null>(null);
  const pointerDigitRef = useRef<number | null>(null);
  // Gate preview account directory & recovery hints out of production DOM when
  // Supabase is enabled (ID 79), while keeping local/preview QA flows intact.
  const showPreviewAccountDirectory = !import.meta.env.PROD || import.meta.env.VITE_SUPABASE_DISABLED === 'true';
  const suggestions=showPreviewAccountDirectory ? DEMO_USER_IDS.filter(id=>{
    const query=tinInput.trim().toLowerCase();
    const tin12=demoTinForAccount(id);
    return !query || tin12.includes(query) || id.includes(query) || DEMO_USERS[id].nameEn.toLowerCase().includes(query) ||
      DEMO_USERS[id].nameBn.includes(query);
  }) : [];
  const choosePreview=(id:DemoUserId)=>{
    // Credentials here identify fictional public QA profiles only; never auto-fill real Auth credentials.
    const nextTin = demoTinForAccount(id);
    setTinInput(nextTin);
    setPassword(id);
    setError(null);
    setSuggestionsOpen(false);
    setHighlighted(0);
    setActiveDigit(MAX_LOGIN_TIN_LENGTH - 1);
    inputRef.current?.focus();
  };
  const onTinKeyDown=(event:React.KeyboardEvent<HTMLInputElement>)=>{
    if(!showPreviewAccountDirectory)return;
    if(event.key==='Escape'&&suggestionsOpen){
      // The parent modal also listens for Escape at document level. Dismiss the
      // account list first without ending the entire sign-in journey.
      event.preventDefault();event.stopPropagation();setSuggestionsOpen(false);return;
    }
    if(event.key==='ArrowDown'||event.key==='ArrowUp'){
      event.preventDefault();
      setSuggestionsOpen(true);
      if(!suggestions.length)return;
      setHighlighted(current=>event.key==='ArrowDown'?(current+1)%suggestions.length:(current-1+suggestions.length)%suggestions.length);
      return;
    }
    if(event.key==='Enter'&&suggestionsOpen&&suggestions.length){
      event.preventDefault();
      choosePreview(suggestions[Math.min(highlighted,suggestions.length-1)]);
    }
  };
  const { user: verifiedApplicationUser } = useAccountIdentity();
  const inputRef = useRef<HTMLInputElement>(null);
  const otpRef=useRef<HTMLInputElement>(null);
  const transitionTimer=useRef<number|null>(null);
  const suggestionListRef = useRef<HTMLUListElement>(null);
  const blurTimerRef = useRef<number | null>(null);
  useEffect(() => () => {
    if (blurTimerRef.current !== null) window.clearTimeout(blurTimerRef.current);
  }, []);
  // Keep the active QA option visible without scrolling the parent modal.
  useEffect(() => {
    if (!suggestionsOpen) return;
    const list = suggestionListRef.current;
    const option = list?.querySelectorAll<HTMLElement>('[role="option"]')[highlighted];
    if (!list || !option) return;
    const viewport = list.getBoundingClientRect();
    const active = option.getBoundingClientRect();
    if (active.top < viewport.top) list.scrollTop -= viewport.top - active.top;
    else if (active.bottom > viewport.bottom) list.scrollTop += active.bottom - viewport.bottom;
  }, [suggestionsOpen, highlighted, tinInput]);
  const bn = language === 'bn';
  const close = () => onClose ? onClose() : navigate('home-2');
  const credentialsReady = Boolean(tinInput.length === MAX_LOGIN_TIN_LENGTH && password.trim());
  const canSubmit=step==='credentials'?credentialsReady:step==='otp'?credentialsReady&&/^\d{6}$/.test(otpCode):false;
  useEffect(() => { onValidityChange?.(canSubmit); }, [canSubmit, onValidityChange]);

  // The shared TaxPayModal owns Escape, focus containment, overlay and focus restoration.
  // Embedded login still focuses the first field when entered from the payment stepper.
  useEffect(() => { inputRef.current?.focus(); }, []);
  useEffect(() => { if(step==='otp')otpRef.current?.focus(); }, [step]);
  useEffect(()=>()=>{if(transitionTimer.current!==null)window.clearTimeout(transitionTimer.current);},[]);

  const finishDemoSignIn=async(usedOtp:boolean)=>{
    const resolvedId = resolveDemoUserIdFromTin(tinInput);
    if (!resolvedId) {
      setStep('credentials');
      setError('invalid');
      inputRef.current?.focus();
      return;
    }
    setSigningIn(true);setError(null);
    onSignInPendingChange?.(true);
    let signedIn = false;
    try{
      // This creates only the existing fictional preview capability. It never
      // calls Supabase Auth or authenticates a production taxpayer account.
      const success=await loginPreviewAccount(resolvedId,password,{preserveRoute:true});
      if(!success){setStep('credentials');setError('invalid');inputRef.current?.focus();return;}
      if(usedOtp){
        rememberDemoOtp(resolvedId);
        // Preview-only first-login welcome is displayed after the sign-in
        // confirmation and before the recipient notice queue, once per visit.
        try{window.sessionStorage.setItem('sohojkor.preview-first-login-welcome.v1',resolvedId);}
        catch{/* The sign-in remains usable if storage is unavailable. */}
      }
      signedIn = true;
      setStep('success');
      transitionTimer.current=window.setTimeout(()=>{
        if(onSuccess)onSuccess();
        else if(!preservePaymentJourney)navigate('taxpayer_home');
        onSignInPendingChange?.(false);
      },750);
    }catch{setError('unavailable');}
    finally{setSigningIn(false);if(!signedIn)onSignInPendingChange?.(false);}
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canSubmit||signingIn||step==='success') return;
    if (verifiedApplicationUser) {
      setError('already_signed_in');
      return;
    }
    if(step==='otp'){
      if(otpCode!=='111111'){setError('invalid_otp');otpRef.current?.focus();return;}
      await finishDemoSignIn(true);
      return;
    }
    const resolvedId = resolveDemoUserIdFromTin(tinInput);
    const selected=resolvedId ? getDemoUser(resolvedId) : null;
    if(!selected||password!==selected.id){setError('invalid');inputRef.current?.focus();return;}
    if(!demoOtpAlreadyEntered(selected.id)){
      setStep('otp');setOtpCode('');setError(null);return;
    }
    await finishDemoSignIn(false);
  };

  const returnToCredentials=()=>{setStep('credentials');setOtpCode('');setError(null);};

  const title = bn ? `আপনার ${taxpayerBrandName(language)} অ্যাকাউন্টে লগইন করুন` : 'Login to your sohojkor account';
  const content = <section className="taxpayer-login-dialog taxpayer-login-dialog--embedded">
      <form id={embedded ? 'taxpay-embedded-login-form' : 'taxpay-standalone-login-form'}
        data-demo-login-step={step} onSubmit={submit} noValidate>
        {step==='credentials'&&<>
        <div className="taxpayer-login-field taxpayer-tin-lookup">
          <div className="taxpayer-tin-lookup__field">
            <div className="taxpayer-tin-lookup__field-heading">
              <label htmlFor="taxpayer-login-user-id">{bn ? 'টিআইএন' : 'TIN'}</label>
              {Boolean(tinInput) && (
                <button
                  type="button"
                  className="taxpayer-tin-lookup__clear"
                  aria-label={bn ? 'টিআইএন মুছুন' : 'Clear TIN'}
                  title={bn ? 'টিআইএন মুছুন' : 'Clear TIN'}
                  onClick={() => {
                    setTinInput('');
                    setPassword('');
                    setError(null);
                    setActiveDigit(0);
                    if (showPreviewAccountDirectory) {
                      setHighlighted(0);
                      setSuggestionsOpen(true);
                    }
                    inputRef.current?.focus();
                  }}
                >
                  <X size={17} aria-hidden="true" />
                </button>
              )}
            </div>
            <div
              className="taxpayer-tin-lookup__tin-entry taxpayer-tin-lookup__tin-entry--segmented taxpayer-tin-lookup__tin-entry--direct-edit"
              data-testid="taxpayer-login-tin-digits"
              style={{ '--taxpay-tin-digit-count': MAX_LOGIN_TIN_LENGTH } as React.CSSProperties}
              onPointerDown={event => {
                if (event.button !== 0) return;
                const input = inputRef.current;
                if (!input) return;
                event.preventDefault();
                const cells = Array.from(event.currentTarget.querySelectorAll(':scope > span'));
                const hit = cells.findIndex(cell => {
                  const rect = cell.getBoundingClientRect();
                  return event.clientX >= rect.left && event.clientX <= rect.right &&
                    event.clientY >= rect.top && event.clientY <= rect.bottom;
                });
                const index = Math.min(hit < 0 ? MAX_LOGIN_TIN_LENGTH - 1 : hit, tinInput.length);
                pointerDigitRef.current = index;
                input.focus();
                input.setSelectionRange(index, index < tinInput.length ? index + 1 : index);
                setActiveDigit(Math.min(index, MAX_LOGIN_TIN_LENGTH - 1));
                if (showPreviewAccountDirectory) {
                  if (blurTimerRef.current !== null) window.clearTimeout(blurTimerRef.current);
                  blurTimerRef.current = null;
                  setHighlighted(0);
                  setSuggestionsOpen(true);
                }
              }}
              onPointerUp={() => {
                const index = pointerDigitRef.current;
                pointerDigitRef.current = null;
                if (index === null) return;
                const input = inputRef.current;
                if (!input) return;
                input.setSelectionRange(index, index < tinInput.length ? index + 1 : index);
                setActiveDigit(Math.min(index, MAX_LOGIN_TIN_LENGTH - 1));
              }}
              onPointerCancel={() => { pointerDigitRef.current = null; }}
            >
              {Array.from({ length: MAX_LOGIN_TIN_LENGTH }, (_, index) => (
                <span
                  key={index}
                  className={[
                    index < tinInput.length ? 'is-filled' : '',
                    activeDigit === index ? 'is-active' : '',
                  ].filter(Boolean).join(' ')}
                  aria-hidden="true"
                >
                  {tinInput[index] ?? ''}
                </span>
              ))}
              <input
                ref={inputRef}
                id="taxpayer-login-user-id"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                maxLength={MAX_LOGIN_TIN_LENGTH}
                role={showPreviewAccountDirectory ? 'combobox' : undefined}
                aria-autocomplete={showPreviewAccountDirectory ? 'list' : undefined}
                aria-haspopup={showPreviewAccountDirectory ? 'listbox' : undefined}
                aria-expanded={showPreviewAccountDirectory ? suggestionsOpen : undefined}
                aria-controls={showPreviewAccountDirectory ? 'taxpayer-login-account-options' : undefined}
                aria-activedescendant={showPreviewAccountDirectory&&suggestionsOpen&&suggestions.length ? `taxpayer-login-account-${suggestions[Math.min(highlighted,suggestions.length-1)]}`:undefined}
                placeholder={bn ? '১২ সংখ্যার টিআইএন লিখুন' : '12-digit TIN'}
                aria-invalid={Boolean(error) || undefined}
                aria-describedby={error?'taxpayer-login-error':undefined}
                value={tinInput}
                onFocus={()=>{
                  setActiveDigit(Math.min(inputRef.current?.selectionStart ?? tinInput.length, MAX_LOGIN_TIN_LENGTH - 1));
                  if(!showPreviewAccountDirectory)return;
                  if (blurTimerRef.current !== null) window.clearTimeout(blurTimerRef.current);
                  blurTimerRef.current = null;
                  setHighlighted(0);setSuggestionsOpen(true);
                }}
                onClick={()=>{
                  setActiveDigit(Math.min(inputRef.current?.selectionStart ?? tinInput.length, MAX_LOGIN_TIN_LENGTH - 1));
                  if(showPreviewAccountDirectory){setHighlighted(0);setSuggestionsOpen(true);}
                }}
                onBlur={()=>{
                  setActiveDigit(null);
                  if(!showPreviewAccountDirectory)return;
                  // Dismissing the in-flow list synchronously on pointer-down
                  // moves the Recover button before pointer-up, losing its click.
                  // Defer only focus-out dismissal; Escape and item picks close now.
                  if (blurTimerRef.current !== null) window.clearTimeout(blurTimerRef.current);
                  blurTimerRef.current = window.setTimeout(()=>{
                    blurTimerRef.current = null;setSuggestionsOpen(false);
                  },100);
                }}
                onKeyUp={event => {
                  setActiveDigit(Math.min(event.currentTarget.selectionStart ?? tinInput.length, MAX_LOGIN_TIN_LENGTH - 1));
                }}
                onPaste={event => {
                  const pasted = event.clipboardData.getData('text').replace(/\D/g, '').slice(0, MAX_LOGIN_TIN_LENGTH);
                  if (pasted) {
                    event.preventDefault();
                    setTinInput(pasted);
                    setPassword('');
                    setError(null);
                    setActiveDigit(Math.min(pasted.length, MAX_LOGIN_TIN_LENGTH - 1));
                    setSuggestionsOpen(false);
                  }
                }}
                onKeyDown={onTinKeyDown}
                onChange={event => {
                  const next = event.target.value.replace(/\D/g, '').slice(0, MAX_LOGIN_TIN_LENGTH);
                  setTinInput(next);
                  setPassword('');
                  setHighlighted(0);
                  setActiveDigit(Math.min(event.target.selectionStart ?? next.length, MAX_LOGIN_TIN_LENGTH - 1));
                  if(showPreviewAccountDirectory)setSuggestionsOpen(next.length < MAX_LOGIN_TIN_LENGTH);
                  setError(null);
                }}
              />
            </div>
          </div>
          {showPreviewAccountDirectory && suggestionsOpen && <ul ref={suggestionListRef} id="taxpayer-login-account-options" className="taxpayer-login-suggestions" role="listbox" aria-label={bn?'পরীক্ষামূলক অ্যাকাউন্ট':'Test accounts'}>
              {suggestions.map((id,index)=><li id={`taxpayer-login-account-${id}`} key={id} role="option" aria-selected={index===highlighted}
                className={index===highlighted?'taxpayer-login-suggestion--active':undefined}
                onPointerDown={event=>{event.preventDefault();choosePreview(id);}}
                onClick={()=>choosePreview(id)}>
                <span className="font-mono-plex tabular-nums">{demoTinForAccount(id)}</span>
                <span>{bn?DEMO_USERS[id].nameBn:DEMO_USERS[id].nameEn}</span>
              </li>)}
              {!suggestions.length&&<li role="presentation" className="taxpayer-login-suggestions__empty">{bn?'কোনো পরীক্ষামূলক অ্যাকাউন্ট পাওয়া যায়নি':'No test accounts found'}</li>}
            </ul>}
        </div>
        <div className="taxpayer-login-field">
          <label htmlFor="taxpayer-login-password">{bn ? 'পাসওয়ার্ড' : 'Password'}</label>
          <div className="taxpayer-login-input-wrap taxpayer-login-password-wrap">
            <LockKeyhole size={18} aria-hidden="true" />
            <UiInput id="taxpayer-login-password" type={showPassword ? 'text' : 'password'} autoComplete="off"
              placeholder={bn ? 'আপনার পাসওয়ার্ড লিখুন' : 'Enter your password'}
              aria-invalid={Boolean(error)} aria-describedby={error?'taxpayer-login-error':undefined}
              value={password} onChange={event => { setPassword(event.target.value); setError(null); }} />
            <UiButton variant="quiet" className="taxpayer-login-password-toggle !min-h-0 !p-1"
              onClick={() => setShowPassword(visible => !visible)}
              aria-label={showPassword ? (bn ? 'পাসওয়ার্ড আড়াল করুন' : 'Hide password') : (bn ? 'পাসওয়ার্ড দেখুন' : 'Show password')}
              aria-pressed={showPassword}>
              {showPassword ? <EyeOff size={18} aria-hidden="true"/> : <Eye size={18} aria-hidden="true"/>}
            </UiButton>
          </div>
        </div>
        <div className="taxpayer-login-recovery-row">
          <p>{bn ? 'আপনার তথ্য ভুলে গেছেন?' : 'Forgot your details?'}</p>
          <UiButton type="button" variant="quiet" className="!min-h-9 !px-2 text-sm" aria-expanded={showRecovery} aria-controls="taxpayer-login-recovery"
            onClick={() => setShowRecovery(open => !open)}>{bn ? 'অ্যাকাউন্ট পুনরুদ্ধার' : 'Recover account'}</UiButton>
        </div>
        {showRecovery && <p id="taxpayer-login-recovery" className="taxpayer-login-recovery" role="status">
          {showPreviewAccountDirectory
            ? (bn ? 'তালিকা থেকে যেকোনো পরীক্ষামূলক টিআইএন নির্বাচন করুন; পাসওয়ার্ড হলো সংশ্লিষ্ট ডেমো আইডি (user1–user30)।' : 'Select any demo TIN from the list; the password is its demo ID (user1–user30).')
            : (bn ? 'আপনার লগইন তথ্য পুনরুদ্ধারের জন্য সংশ্লিষ্ট কর অফিস বা অ্যাকাউন্ট প্রশাসকের সাথে যোগাযোগ করুন।' : 'Contact your tax office or account administrator to recover your login details.')}
        </p>}
        </>}
        {step==='otp'&&<div className="space-y-4">
          <p className="text-sm leading-6 text-taxpay-muted">
            {bn?'প্রথম ডেমো লগইনের জন্য কোড লিখুন। ডেমো কোড: 111111':'Enter the code for this first demo login. Demo code: 111111'}
          </p>
          <div className="taxpayer-login-field">
            <label htmlFor="taxpayer-login-demo-otp">{bn?'ডেমো একবারের কোড':'Demo one-time code'}</label>
            <div className="taxpayer-login-input-wrap">
              <LockKeyhole size={18} aria-hidden="true" />
              <UiInput ref={otpRef} id="taxpayer-login-demo-otp" data-testid="demo-otp-input" type="text"
                inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}"
                aria-invalid={error==='invalid_otp'} aria-describedby={error==='invalid_otp'||error==='unavailable'?'taxpayer-login-error':undefined} value={otpCode}
                onChange={event=>{setOtpCode(event.target.value.replace(/\D/g,'').slice(0,6));setError(null);}} />
            </div>
          </div>
          {embedded&&<UiButton type="button" variant="quiet" className="taxpayer-login-recovery-row !px-2 text-sm"
            onClick={returnToCredentials}>{bn?'ফিরে যান':'Back to login'}</UiButton>}
        </div>}
        {step==='success'&&<p className="text-sm font-semibold text-taxpay-success" role="status" aria-live="polite">
          {bn?'লগইন সফল হয়েছে। আপনার অ্যাকাউন্ট খোলা হচ্ছে…':'Login successful. Opening your account…'}
        </p>}
        {error && <p id="taxpayer-login-error" className="taxpayer-login-error" role="alert">
          {error === 'already_signed_in'
            ? (bn ? 'আগে বর্তমান অ্যাকাউন্ট থেকে লগআউট করুন।' : 'Log out of the current account before switching users.')
            : error === 'unavailable'
              ? (bn ? 'আপনার প্রোফাইল লোড করা যায়নি। আবার চেষ্টা করুন।' : 'Could not load your saved profile. Please retry.')
              : error==='invalid_otp'
                ?(bn?'ডেমো কোড সঠিক নয়। 111111 লিখুন।':'Incorrect demo code. Enter 111111.')
                :(bn ? 'টিআইএন বা পাসওয়ার্ড সঠিক নয়।' : 'Incorrect TIN or password.')}
        </p>}
      </form>
    </section>;
  if (embedded) return content;
  return <TaxPayModal
    title={title}
    onClose={close}
    onBack={step==='otp'?returnToCredentials:close}
    backLabel={step==='otp'?(bn?'লগইন-এ ফিরুন':'Back to login'):(bn ? 'ফিরুন' : 'Back')}
    closeIconLabel={bn ? 'বন্ধ করুন' : 'Close modal'}
    className="taxpayer-login-modal"
    service="login"
    initialFocusSelector="#taxpayer-login-user-id"
    footer={<TaxpayerLoginFooter formId="taxpay-standalone-login-form" disabled={!canSubmit||signingIn||step==='success'} language={language} />}
  >
    {content}
  </TaxPayModal>;
}

