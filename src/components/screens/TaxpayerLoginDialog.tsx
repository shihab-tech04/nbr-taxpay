import '../../styles/taxpay-service-choice.css';
import '../../styles/taxpayer-tin-lookup.css';
import '../../styles/taxpayer-login-dialog.css';
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, Eye, EyeOff, LockKeyhole, X } from 'lucide-react';
import { TaxPayModal } from '../ui/TaxPayModal';
import { UiButton, UiInput } from '../ui/Controls';
import { SegmentedTinInput } from '../ui/SegmentedTinInput';
import { useTaxState } from '../../services/taxState';
import { useAccountIdentity } from '../../services/accountIdentity';
import { taxpayerBrandName } from '../../config/brand';
import { getDemoUser, DEMO_USER_IDS, DEMO_USERS, type DemoUserId } from '../../data/demoUsers';
import { resolveDemoUserIdFromTin, sampleTinForUserNumber } from '../../data/sampleTinSuggestions';

type DemoLoginStep = 'credentials'|'otp'|'success';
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
function resolveDemoAccountId(input: string): DemoUserId | null {
  const trimmed = input.trim();
  // Accept only registered fictional aliases or an exact TIN. The shared lookup strips non-digits.
  const alias = getDemoUser(trimmed.toLowerCase());
  if (alias) return alias.id;
  if (!/^\d{12}$/.test(trimmed)) return null;
  const byTin = resolveDemoUserIdFromTin(trimmed);
  return byTin ? (getDemoUser(byTin)?.id ?? null) : null;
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
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [otpCode,setOtpCode]=useState('');
  const [step,setStep]=useState<DemoLoginStep>('credentials');
  const [showPassword, setShowPassword] = useState(false);
  const [showRecovery, setShowRecovery] = useState(false);
  const [error, setError] = useState<'invalid'|'invalid_otp'|'already_signed_in'|'unavailable'|null>(null);
  const [suggestionsOpen,setSuggestionsOpen]=useState(false);
  const [highlighted,setHighlighted]=useState(0);
  const [signingIn,setSigningIn]=useState(false);
  const [dropdownLayout, setDropdownLayout] = useState<{ top: number; left: number; width: number; maxHeight: number; inDialog: boolean } | null>(null);
  // Static fictional sample TINs only (DEMO_USER_IDS). Never exposes real Supabase Auth
  // identities, real taxpayer directory entries, private credentials, or recovery secrets.
  const showSampleTinSuggestions = true;
  const showPreviewRecoveryHint = !import.meta.env.PROD || import.meta.env.VITE_SUPABASE_DISABLED === 'true';
  const suggestions = showSampleTinSuggestions ? DEMO_USER_IDS.filter(id => {
    const query = userId.replace(/\D/g, '');
    const tin12 = demoTinForAccount(id);
    return !query || tin12.includes(query);
  }) : [];
  const suppressNextFocusOpen = useRef(false);
  const fieldRef = useRef<HTMLDivElement>(null);
  const tinWrapRef = useRef<HTMLDivElement>(null);
  const choosePreview=(id:DemoUserId)=>{
    // Credentials here identify fictional public QA profiles only; never auto-fill real Auth credentials.
    setUserId(demoTinForAccount(id));
    setPassword(id);
    setError(null);
    setSuggestionsOpen(false);
    setHighlighted(0);
    suppressNextFocusOpen.current = true;
    inputRef.current?.focus();
  };
  const onUserIdKeyDown=(event:React.KeyboardEvent<HTMLInputElement>)=>{
    if(!showSampleTinSuggestions)return;
    if(event.key==='Tab'){
      setSuggestionsOpen(false);
      return;
    }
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
  // Dismiss suggestions on outside click/pointerdown without shifting modal layout.
  useEffect(() => {
    if (!suggestionsOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target && !fieldRef.current?.contains(target) && !suggestionListRef.current?.contains(target)) {
        setSuggestionsOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [suggestionsOpen]);
  // Anchor the fictional TIN list directly below the segmented TIN input inside
  // the dialog shell so it uses position: absolute, never clips outside the modal,
  // and leaves the Recover account row unobstructed.
  useLayoutEffect(() => {
    if (!suggestionsOpen || !showSampleTinSuggestions) return;
    const anchorEl = tinWrapRef.current;
    if (!anchorEl) return;
    const modal = anchorEl.closest<HTMLElement>('.taxpay-modal');
    const body = anchorEl.closest<HTMLElement>('.taxpay-modal__body');
    const measure = () => {
      const anchor = anchorEl.getBoundingClientRect();
      const recoveryRow = anchorEl
        .closest('form')
        ?.querySelector<HTMLElement>('.taxpayer-login-recovery-row')
        ?.getBoundingClientRect();
      const viewportBottom = (window.visualViewport?.offsetTop ?? 0)
        + (window.visualViewport?.height ?? window.innerHeight);
      if (modal) {
        const modalRect = modal.getBoundingClientRect();
        const roomInsideModal = Math.max(72, modalRect.bottom - anchor.bottom - 14);
        const roomBeforeRecovery = recoveryRow
          ? Math.max(72, recoveryRow.top - anchor.bottom - 10)
          : roomInsideModal;
        const desired = Math.min(204, Math.round(window.innerHeight * 0.32));
        const next = {
          top: Math.round(anchor.bottom - modalRect.top + 6),
          left: Math.round(anchor.left - modalRect.left),
          width: Math.round(anchor.width),
          maxHeight: Math.round(Math.min(desired, roomInsideModal, roomBeforeRecovery)),
          inDialog: true,
        };
        setDropdownLayout(previous => previous && Object.keys(next).every(key =>
          previous[key as keyof typeof next] === next[key as keyof typeof next]) ? previous : next);
        return;
      }
      const roomBelow = Math.max(88, viewportBottom - anchor.bottom - 18);
      const roomBeforeRecovery = recoveryRow
        ? Math.max(72, recoveryRow.top - anchor.bottom - 10)
        : roomBelow;
      const desired = Math.min(204, Math.round(window.innerHeight * 0.32));
      const next = {
        top: Math.round(anchor.bottom + 6),
        left: Math.round(anchor.left),
        width: Math.round(anchor.width),
        maxHeight: Math.round(Math.min(desired, roomBelow, roomBeforeRecovery)),
        inDialog: false,
      };
      setDropdownLayout(previous => previous && Object.keys(next).every(key =>
        previous[key as keyof typeof next] === next[key as keyof typeof next]) ? previous : next);
    };
    measure();
    body?.addEventListener('scroll', measure, { passive: true });
    window.addEventListener('resize', measure);
    window.visualViewport?.addEventListener('resize', measure);
    window.visualViewport?.addEventListener('scroll', measure);
    return () => {
      body?.removeEventListener('scroll', measure);
      window.removeEventListener('resize', measure);
      window.visualViewport?.removeEventListener('resize', measure);
      window.visualViewport?.removeEventListener('scroll', measure);
    };
  }, [suggestionsOpen, showSampleTinSuggestions, userId]);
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
  }, [suggestionsOpen, highlighted, userId, dropdownLayout]);
  const bn = language === 'bn';
  const close = () => onClose ? onClose() : navigate('home-2');
  const credentialsReady = Boolean(/^\d{12}$/.test(userId.trim()) && password.trim());
  const canSubmit=step==='credentials'?credentialsReady:step==='otp'?credentialsReady&&/^\d{6}$/.test(otpCode):false;
  useEffect(() => { onValidityChange?.(canSubmit); }, [canSubmit, onValidityChange]);

  // The shared TaxPayModal owns Escape, focus containment, overlay and focus restoration.
  // Embedded login still focuses the first field when entered from the payment stepper.
  useEffect(() => {
    inputRef.current?.focus();
  }, []);
  useEffect(() => { if(step==='otp')otpRef.current?.focus(); }, [step]);
  useEffect(()=>()=>{if(transitionTimer.current!==null)window.clearTimeout(transitionTimer.current);},[]);

  const finishDemoSignIn=async(usedOtp:boolean)=>{
    const resolvedId = resolveDemoAccountId(userId);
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
    const resolvedId = resolveDemoAccountId(userId);
    const selected=resolvedId ? getDemoUser(resolvedId) : null;
    if(!selected||password!==selected.id){setError('invalid');inputRef.current?.focus();return;}
    if(!demoOtpAlreadyEntered(selected.id)){
      setStep('otp');setOtpCode('');setError(null);return;
    }
    await finishDemoSignIn(false);
  };

  const returnToCredentials=()=>{setStep('credentials');setOtpCode('');setError(null);};

  const title = bn ? `আপনার ${taxpayerBrandName(language)} অ্যাকাউন্টে লগইন করুন` : 'Log in to your Sohojkor account';
  const suggestionsPortal = showSampleTinSuggestions && suggestionsOpen && dropdownLayout && createPortal(
    <ul
      ref={suggestionListRef}
      id="taxpayer-login-account-options"
      className="taxpayer-login-suggestions taxpayer-login-suggestions--portal"
      role="listbox"
      aria-label={bn ? 'পরীক্ষামূলক অ্যাকাউন্ট' : 'Test accounts'}
      style={{
        position: dropdownLayout.inDialog ? 'absolute' : 'fixed',
        top: dropdownLayout.top,
        left: dropdownLayout.left,
        width: dropdownLayout.width,
        maxHeight: dropdownLayout.maxHeight,
        zIndex: 9999,
      }}
    >
      {suggestions.map((id, index) => (
        <li
          id={`taxpayer-login-account-${id}`}
          key={id}
          role="option"
          aria-selected={index === highlighted}
          className={index === highlighted ? 'taxpayer-login-suggestion--active' : undefined}
          onPointerDown={event => { event.preventDefault(); choosePreview(id); }}
          onClick={() => choosePreview(id)}
        >
          <span className="font-mono-plex tabular-nums">{demoTinForAccount(id)}</span>
          <span>{bn ? DEMO_USERS[id].nameBn : DEMO_USERS[id].nameEn}</span>
        </li>
      ))}
      {!suggestions.length && (
        <li role="presentation" className="taxpayer-login-suggestions__empty">
          {bn ? 'কোনো পরীক্ষামূলক অ্যাকাউন্ট পাওয়া যায়নি' : 'No test accounts found'}
        </li>
      )}
    </ul>,
    fieldRef.current?.closest('.taxpay-modal') ?? document.body,
  );
  const content = <section className="taxpayer-login-dialog taxpayer-login-dialog--embedded">
      <form id={embedded ? 'taxpay-embedded-login-form' : 'taxpay-standalone-login-form'}
        data-demo-login-step={step} onSubmit={submit} noValidate>
        {step==='credentials'&&<>
        <div ref={fieldRef} className="taxpayer-login-field taxpayer-login-field--tin">
          <div className="taxpayer-tin-lookup__field-heading">
            <label htmlFor="taxpayer-login-user-id">{bn ? 'টিআইএন' : 'TIN'}</label>
            {userId.length > 0 && (
              <button
                type="button"
                className="taxpayer-tin-lookup__clear"
                aria-label={bn ? 'টিআইএন মুছুন' : 'Clear TIN'}
                title={bn ? 'টিআইএন মুছুন' : 'Clear TIN'}
                onClick={() => {
                  setUserId('');
                  setPassword('');
                  setError(null);
                  setHighlighted(0);
                  setSuggestionsOpen(false);
                  suppressNextFocusOpen.current = true;
                  inputRef.current?.focus();
                }}
              >
                <X size={17} aria-hidden="true" />
              </button>
            )}
          </div>
          <div ref={tinWrapRef} className="taxpayer-login-tin-entry">
            <SegmentedTinInput
              inputRef={inputRef}
              id="taxpayer-login-user-id"
              segmentsTestId="taxpayer-login-tin-digits"
              maxLength={12}
              directDigitEdit
              value={userId}
              placeholder={bn ? '১২ সংখ্যার টিআইএন' : '12-digit TIN'}
              role={showSampleTinSuggestions ? 'combobox' : undefined}
              ariaAutocomplete={showSampleTinSuggestions ? 'list' : undefined}
              ariaHaspopup={showSampleTinSuggestions ? 'listbox' : undefined}
              ariaExpanded={showSampleTinSuggestions ? suggestionsOpen : undefined}
              ariaControls={showSampleTinSuggestions ? 'taxpayer-login-account-options' : undefined}
              ariaActiveDescendant={showSampleTinSuggestions && suggestionsOpen && suggestions.length ? `taxpayer-login-account-${suggestions[Math.min(highlighted, suggestions.length - 1)]}` : undefined}
              ariaInvalid={Boolean(error) || undefined}
              ariaDescribedBy={error ? 'taxpayer-login-error' : undefined}
              onFocus={() => {
                if (!showSampleTinSuggestions) return;
                if (blurTimerRef.current !== null) window.clearTimeout(blurTimerRef.current);
                blurTimerRef.current = null;
                if (suppressNextFocusOpen.current) {
                  suppressNextFocusOpen.current = false;
                  return;
                }
                setHighlighted(0);
                setSuggestionsOpen(true);
              }}
              onClick={() => {
                if (!showSampleTinSuggestions) return;
                if (blurTimerRef.current !== null) window.clearTimeout(blurTimerRef.current);
                blurTimerRef.current = null;
                setHighlighted(0);
                setSuggestionsOpen(true);
              }}
              onBlur={(event) => {
                if (!showSampleTinSuggestions) return;
                const next = event.relatedTarget as Node | null;
                if (next && (fieldRef.current?.contains(next) || suggestionListRef.current?.contains(next))) return;
                if (blurTimerRef.current !== null) window.clearTimeout(blurTimerRef.current);
                blurTimerRef.current = window.setTimeout(() => {
                  blurTimerRef.current = null;
                  setSuggestionsOpen(false);
                }, 120);
              }}
              onKeyDown={onUserIdKeyDown}
              onPasteDigits={(digits) => {
                if (digits.length === 12) {
                  setPassword('');
                  setError(null);
                  setSuggestionsOpen(false);
                }
              }}
              onChange={next => {
                setUserId(next);
                setPassword('');
                setHighlighted(0);
                if (showSampleTinSuggestions) setSuggestionsOpen(next.length < 12 || !resolveDemoAccountId(next));
                setError(null);
              }}
            />
          </div>
          {suggestionsPortal}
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
          {showPreviewRecoveryHint
            ? (bn ? 'যেকোনো পরীক্ষামূলক টিআইএন (user1–user30) নির্বাচন করুন; পাসওয়ার্ড হলো অ্যাকাউন্টের ডেমো আইডি।' : 'Choose any sample TIN (user1–user30); its password is its demo ID.')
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

